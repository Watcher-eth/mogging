// Kept identical in web and mobile; contract parity is tested by the rollout checks.
export const analyticsEventNames = [
  'app_opened', 'app_first_open', 'session_started', 'screen_viewed', 'screen_exited',
  'page_viewed', 'page_exited', 'landing_viewed', 'landing_section_viewed', 'landing_cta_clicked', 'destination_selected', 'app_store_redirected',
  'account_auth_started', 'account_authenticated', 'account_auth_failed', 'account_auth_cancelled', 'account_post_login_failed', 'identity_linked',
  'guest_session_ready', 'guest_purchase_recovered', 'guest_account_saved', 'guest_save_prompt_viewed', 'guest_recovery_bound', 'guest_recovery_binding_failed',
  'guest_save_prompt_dismissed', 'guest_save_signin_started', 'guest_account_save_failed', 'guest_recovery_started', 'guest_recovery_completed', 'guest_recovery_failed', 'reports_sync_completed', 'reports_sync_failed',
  'attribution_link_received', 'attribution_resolved', 'attribution_diagnostic',
  'onboarding_started', 'onboarding_step_viewed', 'onboarding_step_completed', 'onboarding_step_back',
  'onboarding_interaction', 'onboarding_step_exited', 'onboarding_step_skipped', 'onboarding_completed', 'permission_prompted', 'permission_result',
  'photo_source_selected', 'photo_selected', 'face_capture_started', 'face_capture_result', 'photo_preparation_started', 'photo_preparation_stage', 'photo_picker_result', 'photo_preparation_completed', 'photo_validation_failed', 'consent_result',
  'paywall_offer_unlocked', 'paywall_offer_unavailable', 'paywall_offer_dismissed', 'referral_reward_notification_sent',
  'paywall_viewed', 'paywall_dismissed', 'paywall_products_loaded', 'paywall_plan_viewed', 'plan_selected',
  'checkout_started', 'checkout_completed', 'handoff_created', 'handoff_opened', 'handoff_consumed',
  'purchase_started', 'purchase_completed', 'purchase_failed', 'purchase_cancelled', 'purchase_activation_failed',
  'purchase_stage_changed', 'purchase_pending', 'purchase_activated', 'purchase_account_required',
  'purchase_app_state', 'purchase_recovered', 'purchase_reconciled', 'purchase_cancel_feedback',
  'restore_started', 'restore_failed', 'purchase_restored', 'activation_code_redeemed',
  'evaluation_started', 'evaluation_completed', 'evaluation_failed',
  'evaluation_request_started', 'evaluation_request_completed', 'evaluation_request_failed',
  'screenshot_taken', 'report_viewed', 'category_viewed', 'protocol_viewed', 'protocol_task_completed',
  'repeat_evaluation_started', 'share_started', 'share_completed', 'share_failed',
  'referral_invite_opened', 'referral_invite_created', 'referral_invite_redeemed', 'push_opened', 'retention_reminder_eligible', 'retention_reminder_sent',
  'course_viewed', 'course_lesson_viewed', 'course_lesson_exited', 'course_lesson_completed', 'course_completed',
  'progress_viewed', 'progress_exited', 'progress_area_viewed', 'progress_action_selected', 'settings_opened',
] as const
export type AnalyticsEventName = typeof analyticsEventNames[number]
export type AnalyticsProperties = Record<string, string | number | boolean | null>

// Allowlist protects both ingestion and transport. No URLs, tokens, free-form errors, images,
// demographics, coordinates, user input, or report scores leave the product.
const paywallExperimentKeys = [
  'paywall_experiment_id', 'paywall_experiment_unit', 'paywall_experiment_arm', 'paywall_experiment_surface',
  'paywall_experiment_kind', 'paywall_experiment_focus', 'paywall_experiment_ends_at', 'paywall_experiment_minimum',
]
const propertyKeys = new Set([
  'course_id', 'lesson_id', 'lesson_index', 'lesson_count', 'completed_count', 'revisit', 'history_state', 'profile_type',
  'account_type', 'runtime_environment', 'screen', 'previous_screen', 'flow_version', 'entry_mode', 'browser_family', 'web_surface', 'device_platform', 'step', 'step_index', 'step_count', 'onboarding_version', 'flow_id', 'attempt_id', 'request_id',
  'stage_duration_ms', 'previous_stage_duration_ms', 'previous_stage', 'purchase_tracking_version', 'purchase_kind', 'transaction_id', 'os_version', 'store_environment', 'app_state', 'feedback_reason',
  'action', 'duration_ms', 'surface', 'plan', 'product', 'productId', 'product_id', 'offering',
  ...paywallExperimentKeys,
  'paywall_id', 'paywall_version', 'analysis_variant', 'default_plan', 'product_count', 'products_loaded',
  'http_status', 'native_domain', 'native_code', 'native_underlying_domain', 'native_underlying_code',
  'channel', 'provider', 'auth_stage', 'purchase_stage', 'status', 'reason_code', 'error_code', 'active', 'launch', 'launchState',
  'delivery', 'paidMedia', 'subscriptionActive', 'mode', 'permission', 'result', 'source',
  'destination', 'placement', 'path', 'referrer_host', 'first_referrer_host', 'category', 'task_id', 'tab',
  'report_id', 'evaluation_id', 'success', 'count', 'push_id', 'campaign_id', 'creative_id',
  'billing_interval', 'billing_interval_count', 'payment_method_types', 'creator_discount', 'creator_tracking_link_id', 'creator_first_tracking_link_id', 'creator_click_id',
  'locale', 'timezone', 'country', 'device_platform', 'browser_family', 'web_surface', 'flow_version', 'entry_mode',
  'appsflyer_id', 'experiment_id', 'variant', 'landing_id', 'landing_version', 'price', 'first_payment_price', 'currency', 'retry', 'first_evaluation',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
  'first_utm_source', 'first_utm_medium', 'first_utm_campaign', 'first_utm_content', 'first_utm_term',
  'last_utm_source', 'last_utm_medium', 'last_utm_campaign', 'last_utm_content', 'last_utm_term',
])
export function sanitizeProperties(input: Record<string, unknown>): AnalyticsProperties {
  const output: AnalyticsProperties = {}
  let budget = 2000
  // Correlation and required event fields survive long attribution context.
  const keys = new Set([...paywallExperimentKeys, 'flow_version', 'entry_mode', 'browser_family', 'web_surface', 'device_platform', 'step', 'step_index', 'step_count', 'onboarding_version', 'flow_id', 'landing_id', 'landing_version', 'experiment_id', 'variant', 'analysis_variant', 'action', 'path', 'surface', 'result', 'destination', 'placement', 'purchase_stage', 'product', 'provider', 'http_status', 'screen', 'course_id', 'lesson_id', 'duration_ms', 'permission', 'attempt_id', 'evaluation_id', 'request_id', 'report_id', 'transaction_id', 'reason_code', 'error_code', 'price', 'first_payment_price', 'currency', 'default_plan', 'creator_discount', 'offering', 'status', ...Object.keys(input).slice(0, 80)])
  for (const key of keys) {
    if (!propertyKeys.has(key)) continue
    const value = input[key]
    if (value !== null && typeof value !== 'boolean' && typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) continue
    const cost = (key.length + (typeof value === 'string' ? Math.min(value.length, 160) : 24)) * 3 + 8
    if (cost > budget) continue
    budget -= cost
    if (value === null || typeof value === 'boolean') output[key] = value
    else if (typeof value === 'number' && Number.isFinite(value)) output[key] = value
    else if (typeof value === 'string') output[key] = value.slice(0, 160)
  }
  return output
}

// Retired product surfaces are ignored without discarding valid events in the same batch.
export function isRetiredAnalyticsSurface(value: unknown) {
  return typeof value === 'string' && /(^|\/)(battle|leaderboard)(\/|$)/i.test(value.split(/[?#]/)[0]);
}
