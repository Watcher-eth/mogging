import { type AnalyticsEventName } from '../analytics/contract'
import type { MetricRow } from './analytics'

// One owner assigns every event to its reporting page. Contract coverage is tested.
export const trackingSections = {
  Acquisition: ['app_first_open', 'page_viewed', 'page_exited', 'landing_viewed', 'landing_section_viewed', 'landing_cta_clicked', 'destination_selected', 'app_store_redirected', 'attribution_link_received', 'attribution_resolved', 'attribution_diagnostic'],
  Authentication: ['account_auth_started', 'account_authenticated', 'account_auth_failed', 'account_auth_cancelled', 'account_post_login_failed', 'identity_linked', 'guest_session_ready', 'guest_purchase_recovered', 'guest_account_saved', 'guest_save_prompt_viewed', 'guest_recovery_bound', 'guest_recovery_binding_failed', 'guest_save_prompt_dismissed', 'guest_save_signin_started', 'guest_account_save_failed', 'guest_recovery_started', 'guest_recovery_completed', 'guest_recovery_failed', 'reports_sync_completed', 'reports_sync_failed'],
  Onboarding: ['onboarding_interaction', 'onboarding_started', 'onboarding_step_viewed', 'onboarding_step_completed', 'onboarding_step_back', 'onboarding_step_exited', 'onboarding_step_skipped', 'onboarding_completed', 'permission_prompted', 'permission_result', 'photo_source_selected', 'photo_selected', 'face_capture_started', 'face_capture_result', 'photo_preparation_started', 'photo_preparation_stage', 'photo_picker_result', 'photo_preparation_completed', 'photo_validation_failed', 'consent_result'],
  Purchases: ['paywall_offer_unlocked','paywall_offer_unavailable','paywall_offer_dismissed','paywall_viewed', 'paywall_dismissed', 'paywall_products_loaded', 'paywall_plan_viewed', 'plan_selected', 'checkout_started', 'checkout_completed', 'handoff_created', 'handoff_opened', 'handoff_consumed', 'purchase_started', 'purchase_completed', 'purchase_failed', 'purchase_cancelled', 'purchase_activation_failed', 'purchase_stage_changed', 'purchase_pending', 'purchase_activated', 'purchase_account_required', 'purchase_app_state', 'purchase_recovered', 'purchase_reconciled', 'purchase_cancel_feedback', 'restore_started', 'restore_failed', 'purchase_restored', 'activation_code_redeemed'],
  Scans: ['evaluation_started', 'evaluation_completed', 'evaluation_failed', 'evaluation_request_started', 'evaluation_request_completed', 'evaluation_request_failed'],
  Engagement: ['app_opened', 'session_started', 'screen_viewed', 'screen_exited', 'screenshot_taken', 'report_viewed', 'category_viewed', 'protocol_viewed', 'protocol_task_completed', 'repeat_evaluation_started', 'share_started', 'share_completed', 'share_failed', 'course_viewed', 'course_lesson_viewed', 'course_lesson_exited', 'course_lesson_completed', 'course_completed', 'progress_viewed', 'progress_exited', 'progress_area_viewed', 'progress_action_selected', 'settings_opened'],
  Referrals: ['referral_invite_opened', 'referral_invite_created', 'referral_invite_redeemed', 'referral_reward_notification_sent'],
  Notifications: ['push_opened', 'retention_reminder_eligible', 'retention_reminder_sent'],
} satisfies Record<string, readonly AnalyticsEventName[]>
export type TrackingSection = keyof typeof trackingSections
export const trackingDefinitions = Object.entries(trackingSections).flatMap(([section, events]) => events.map(event => ({ section, event })))

// Scalar dimensions only. Attempt timelines use a separate restricted admin report.
export const trackingDimensions = ['flow_version', 'entry_mode', 'browser_family', 'device_platform', 'country', 'course_id', 'lesson_id', 'lesson_index', 'lesson_count', 'completed_count', 'revisit', 'history_state', 'profile_type', 'account_type', 'runtime_environment', 'count', 'step_index', 'step_count', 'screen', 'previous_screen', 'step', 'action', 'onboarding_version', 'surface', 'plan', 'product', 'productId', 'product_id', 'offering', 'paywall_id', 'paywall_version', 'default_plan', 'product_count', 'products_loaded', 'channel', 'provider', 'auth_stage', 'http_status', 'purchase_stage', 'purchase_tracking_version', 'purchase_kind', 'os_version', 'store_environment', 'app_state', 'feedback_reason', 'status', 'reason_code', 'error_code', 'active', 'launch', 'launchState', 'delivery', 'paidMedia', 'subscriptionActive', 'mode', 'permission', 'result', 'source', 'destination', 'placement', 'path', 'referrer_host', 'category', 'task_id', 'tab', 'success', 'push_id', 'campaign_id', 'creative_id', 'locale', 'timezone', 'experiment_id', 'variant', 'landing_version', 'price', 'currency', 'retry', 'first_evaluation', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'first_utm_source', 'first_utm_medium', 'first_utm_campaign', 'first_utm_content', 'first_utm_term', 'last_utm_source', 'last_utm_medium', 'last_utm_campaign', 'last_utm_content', 'last_utm_term'] as const

export function trackingRows(observations: MetricRow[], section?: TrackingSection): MetricRow[] {
  const byEvent = new Map(observations.map(row => [row.event, row]))
  return trackingDefinitions.filter(row => !section || row.section === section).map(({ event, section }) => {
    const observed = byEvent.get(event)
    return { events: 0, actors: 0, accounts: 0, sessions: 0, attempts: 0, flows: 0, latest_event: null, median_ms: null, p90_ms: null,
      ...observed, event, section, status: Number(observed?.events ?? 0) > 0 ? 'Observed' : 'Awaiting data' }
  })
}
