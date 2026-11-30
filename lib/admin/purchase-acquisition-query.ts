import { sql } from 'drizzle-orm'
import { excludedAcquisitionHost } from '@/lib/analytics/acquisition'
import { revenueUsdAmount } from './revenue-report'

export function purchaseAcquisitionCTEs(end: string) {
  const referrer = sql`coalesce(nullif(a.properties->>'first_referrer_host',''),nullif(a.properties->>'referrer_host',''))`
  const channel = sql`coalesce(nullif(a.properties->>'first_utm_source',''),nullif(a.properties->>'utm_source',''),
    case when ${referrer} !~* ${excludedAcquisitionHost} then ${referrer} end)`
  const storeSource = sql`lower(coalesce(nullif(receipt.properties->>'first_utm_source',''),nullif(receipt.properties->>'last_utm_source','')))`
  return sql`acquisition_paid_receipts as materialized (
    select b.*, ${revenueUsdAmount(sql`b`)} as usd,
      case when b.provider='revenuecat' and b.properties->>'store'='APP_STORE' then 'ios'
        when b.provider='revenuecat' and b.properties->>'store' in ('PLAY_STORE','GOOGLE_PLAY') then 'android'
        when b.provider='stripe' and b.properties->>'surface'='android_direct_paywall' then 'android'
        when b.provider='stripe' then 'web' else 'other' end as purchase_platform
    from b
    where b.amount>0 and b.received_at<${end}::timestamp
      and b.event_name in ('subscription_started','trial_converted','invoice_paid','one_time_purchase')
      and (b.subscription_id is null or not exists (
        select 1 from subscription_events earlier
        where earlier.provider=b.provider and earlier.environment='production'
          and earlier.subscription_id=b.subscription_id and earlier.amount>0
          and earlier.event_name in ('subscription_started','trial_converted','invoice_paid','subscription_renewed')
          and (earlier.occurred_at,earlier.id)<(b.occurred_at,b.id)
      ))
  ), acquisition_paid_evidence as materialized (
    select receipt.id,receipt.usd,receipt.purchase_platform,
      coalesce(account.platform::text, nullif(source.channel,'Store / source unknown'), receipt_source.channel, source.channel, 'Unknown') as channel,
      profile.display_name as creator,
      case when post.id is not null then coalesce(nullif(post.caption,''),nullif(post.title,''),'Linked post') end as post,
      case when post.id is not null then 'Creator post'
        when profile.id is not null then 'Creator account'
        when source.channel is not null and source.channel <> 'Store / source unknown' then source.method
        when receipt_source.channel is not null then 'Store receipt metadata'
        when source.channel = 'Store / source unknown' then 'Store fallback'
        else 'No source recorded' end as evidence,
      case when device.install_id is null or first_open.at is null then 'Unknown'
        when first_open.at >= receipt.occurred_at - interval '24 hours' then 'Within 24 hours'
        else 'Earlier install' end as install_age
    from acquisition_paid_receipts receipt
    left join creator_attribution_events allocation on allocation.event_type='payment'
      and allocation.dedupe_key=case when receipt.provider='revenuecat' then 'creator-payment:revenuecat:' || receipt.provider_event_id
        when receipt.provider='stripe' and receipt.event_name='one_time_purchase' then 'creator-payment:checkout:' || regexp_replace(receipt.provider_event_id,'^checkout:','')
        when receipt.provider='stripe' and receipt.properties->>'invoice_id' is not null then 'creator-payment:invoice:' || (receipt.properties->>'invoice_id')
        else 'creator-payment:billing:' || receipt.id end
    left join creator_tracking_links link on link.id=allocation.tracking_link_id
    left join creator_social_accounts account on account.id=link.social_account_id
    left join creator_profiles profile on profile.id=account.creator_profile_id
    left join creator_attribution_clicks click on click.id=allocation.click_id and click.tracking_link_id=link.id and not click.is_bot
    left join creator_submissions post on post.id=click.submission_id and post.creator_profile_id=profile.id
    left join lateral (
      select ${storeSource} as channel
      where receipt.provider='revenuecat' and ${storeSource} ~ '^[a-z0-9][a-z0-9_. -]{0,79}$'
        and ${storeSource} not in ('organic','direct','direct / unattributed')
    ) receipt_source on profile.id is null
    left join lateral (
      select coalesce(
        case when count(distinct a.mobile_install_id) filter(where a.event_name='purchase_completed' and a.properties->>'transaction_id'=receipt.transaction_id)=1
          then min(a.mobile_install_id) filter(where a.event_name='purchase_completed' and a.properties->>'transaction_id'=receipt.transaction_id) end,
        case when count(distinct a.mobile_install_id) filter(where a.occurred_at<=receipt.occurred_at)=1
          then min(a.mobile_install_id) filter(where a.occurred_at<=receipt.occurred_at) end
      ) as install_id
      from analytics_events a where a.account_id=receipt.account_id and a.platform=receipt.purchase_platform
        and receipt.purchase_platform in ('ios','android') and a.mobile_install_id is not null
        and a.environment='production' and coalesce(a.properties->>'runtime_environment','') not in ('sandbox','test','development')
        and coalesce(a.properties->>'store_environment','')<>'sandbox'
        and a.occurred_at between receipt.occurred_at - interval '30 days' and receipt.occurred_at + interval '10 minutes'
        and (a.occurred_at<=receipt.occurred_at or (a.event_name='purchase_completed' and a.properties->>'transaction_id'=receipt.transaction_id))
    ) device on true
    left join lateral (
      select min(a.occurred_at) as at from analytics_events a
      where a.mobile_install_id=device.install_id and a.platform=receipt.purchase_platform and a.event_name='app_first_open'
        and (a.account_id is null or a.account_id=receipt.account_id)
        and a.environment='production' and coalesce(a.properties->>'runtime_environment','') not in ('sandbox','test','development')
        and coalesce(a.properties->>'store_environment','')<>'sandbox' and a.occurred_at<=receipt.occurred_at
    ) first_open on true
    left join lateral (
      select case when lower(${channel}) in ('organic','direct','direct / unattributed')
          then 'Store / source unknown' else lower(left(${channel},80)) end as channel,
        case when a.account_id=receipt.account_id then 'Account history' else 'Install history' end as method
      from analytics_events a
      where (a.account_id=receipt.account_id or
        (a.mobile_install_id=device.install_id and a.platform=receipt.purchase_platform and a.account_id is null))
        and a.event_name in ('app_first_open','landing_viewed','page_viewed','app_store_redirected','checkout_started','paywall_viewed','purchase_started')
        and a.environment='production' and coalesce(a.properties->>'runtime_environment','') not in ('sandbox','test','development')
        and coalesce(a.properties->>'store_environment','')<>'sandbox'
        and a.occurred_at between receipt.occurred_at - interval '30 days' and receipt.occurred_at
        and ${channel} is not null
      order by (lower(${channel}) in ('organic','direct','direct / unattributed')),a.occurred_at,a.id limit 1
    ) source on profile.id is null
  ), purchase_acquisition as (
    select purchase_platform,channel,creator,post,evidence,install_age,count(*) as purchases,
      round(sum(usd)::numeric,2) as gross_usd,count(*) filter(where usd is null) as missing_usd
    from acquisition_paid_evidence group by 1,2,3,4,5,6 order by purchases desc,1,2,3,4,5,6
  )`
}
