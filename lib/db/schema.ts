import {
  type AnyPgColumn,
  boolean,
  bigint,
  date,
  check,
  index,
  integer,
  numeric,
  jsonb,
  pgTable,
  pgEnum,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core'
import { relations, sql } from 'drizzle-orm'

type AccountType = 'email' | 'oauth' | 'oidc' | 'webauthn'

export const genderEnum = pgEnum('gender', ['male', 'female', 'other'])
export const photoTypeEnum = pgEnum('photo_type', ['face', 'body', 'outfit'])
export const photoSourceEnum = pgEnum('photo_source', ['user', 'seeded', 'instagram'])
export const photoSetTypeEnum = pgEnum('photo_set_type', ['single', 'before_after', 'multi_angle'])
export const analysisStatusEnum = pgEnum('analysis_status', ['pending', 'processing', 'complete', 'failed'])
export const ratingAlgorithmEnum = pgEnum('rating_algorithm', ['trueskill_v1'])
export const creatorAuthStatusEnum = pgEnum('creator_auth_status', ['pending', 'verified', 'suspended'])
export const creatorPaymentOptionEnum = pgEnum('creator_payment_option', ['paypal', 'crypto', 'bank_transfer'])
export const creatorSubmissionStatusEnum = pgEnum('creator_submission_status', [
  'pending',
  'in_review',
  'approved',
  'rejected',
  'paid',
])
export const creatorCtaLibraryStatusEnum = pgEnum('creator_cta_library_status', ['pending', 'approved', 'rejected'])
export const creatorPaymentStatusEnum = pgEnum('creator_payment_status', [
  'pending',
  'processing',
  'paid',
  'failed',
  'cancelled',
])
export const creatorSocialPlatformEnum = pgEnum('creator_social_platform', ['tiktok', 'instagram'])
export const creatorSocialAccountStatusEnum = pgEnum('creator_social_account_status', [
  'pending',
  'approved',
  'missing_information',
])
export const creatorAttributionEventTypeEnum = pgEnum('creator_attribution_event_type', [
  'claim',
  'signup',
  'install',
  'paywall_view',
  'checkout',
  'payment',
  'refund',
  'dispute',
  'subscription_cancellation',
  'subscription_expiration',
  'subscription_billing_issue',
  'subscription_reactivation',
])

export type PaymentProduct =
  | 'evaluation'
  | 'evaluation_pack_3'
  | 'web_basic_weekly'
  | 'web_basic_monthly'
  | 'web_pro_monthly'
  | 'mobile_subscription_weekly'
  | 'mobile_subscription_monthly'
  | 'mobile_subscription_yearly'
  | 'mobile_lifetime'
  | 'extra_potential_image'

export type InviteCodeKind = 'invite' | 'referral'
export type InviteCodeScope = {
  evaluationCredits?: number
  unlimitedEvaluations?: boolean
  durationDays?: number | null
}

export const users = pgTable(
  'users',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    analyticsInternal: boolean('analytics_internal').notNull().default(false),
    name: text('name'),
    email: text('email').notNull(),
    emailVerified: timestamp('email_verified', { mode: 'date' }),
    image: text('image'),
    instagramUsername: text('instagram_username'),
    gender: genderEnum('gender'),
    age: integer('age'),
    hairColor: text('hair_color'),
    skinColor: text('skin_color'),
    passwordHash: text('password_hash'),
    bio: text('bio'),
    country: varchar('country', { length: 2 }),
    state: varchar('state', { length: 2 }),
    profileCompleted: boolean('profile_completed').notNull().default(false),
    verified: boolean('verified').notNull().default(false),
    verifiedAt: timestamp('verified_at', { mode: 'date' }),
    scanCreditPolicyStartedAt: timestamp('scan_credit_policy_started_at', { mode: 'date' }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    emailIdx: uniqueIndex('users_email_unique').on(table.email),
  })
)

export const memberPublicProfiles = pgTable('member_public_profiles', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
})

export const accounts = pgTable(
  'accounts',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').$type<AccountType>().notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    refresh_token: text('refresh_token'),
    access_token: text('access_token'),
    expires_at: integer('expires_at'),
    token_type: text('token_type'),
    scope: text('scope'),
    id_token: text('id_token'),
    session_state: text('session_state'),
  },
  (table) => ({
    pk: primaryKey({
      columns: [table.provider, table.providerAccountId],
      name: 'accounts_provider_provider_account_id_pk',
    }),
  })
)

// Discord identity links are separate from sign-in accounts: linking never enables Discord login.
export const creatorDiscordLinks = pgTable('creator_discord_links', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  discordUserId: text('discord_user_id').notNull(),
  discordUsername: text('discord_username').notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
}, table => ({ discordUserUnique: uniqueIndex('creator_discord_links_discord_user_unique').on(table.discordUserId) }))

export const sessions = pgTable('sessions', {
  sessionToken: text('session_token').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expires: timestamp('expires', { mode: 'date' }).notNull(),
})

// Guests are normal server-owned accounts with no login credentials or free credits.
export const mobileGuests = pgTable('mobile_guests', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  claimedByUserId: text('claimed_by_user_id').references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
})

export const mobileGuestKeys = pgTable('mobile_guest_keys', {
  keyHash: text('key_hash').primaryKey(),
  userId: text('user_id').notNull().references(() => mobileGuests.userId, { onDelete: 'cascade' }),
})

export const mobileGuestPurchases = pgTable('mobile_guest_purchases', {
  originalTransactionId: text('original_transaction_id').notNull(),
  environment: text('environment').notNull(),
  userId: text('user_id').notNull().references(() => mobileGuests.userId, { onDelete: 'cascade' }),
}, table => ({ pk: primaryKey({ columns: [table.originalTransactionId, table.environment] }) }))

export const verificationTokens = pgTable(
  'verification_tokens',
  {
    identifier: text('identifier').notNull(),
    token: text('token').notNull(),
    expires: timestamp('expires', { mode: 'date' }).notNull(),
  },
  (table) => ({
    pk: primaryKey({
      columns: [table.identifier, table.token],
      name: 'verification_tokens_identifier_token_pk',
    }),
  })
)

export const anonymousProfiles = pgTable(
  'anonymous_profiles',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    anonymousActorId: text('anonymous_actor_id').notNull(),
    name: text('name').notNull(),
    image: text('image'),
    social: text('social'),
    gender: genderEnum('gender'),
    age: integer('age'),
    hairColor: text('hair_color'),
    skinColor: text('skin_color'),
    country: varchar('country', { length: 2 }),
    state: varchar('state', { length: 2 }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    anonymousActorIdx: uniqueIndex('anonymous_profiles_actor_unique').on(table.anonymousActorId),
  })
)

export const personGroups = pgTable(
  'person_groups',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    anonymousActorId: text('anonymous_actor_id'),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    userIdx: index('person_groups_user_id_idx').on(table.userId),
    anonymousActorIdx: index('person_groups_anonymous_actor_id_idx').on(table.anonymousActorId),
  })
)

export const photoSets = pgTable(
  'photo_sets',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    anonymousActorId: text('anonymous_actor_id'),
    type: photoSetTypeEnum('type').notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    userIdx: index('photo_sets_user_id_idx').on(table.userId),
    anonymousActorIdx: index('photo_sets_anonymous_actor_id_idx').on(table.anonymousActorId),
  })
)

export const photos = pgTable(
  'photos',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    anonymousActorId: text('anonymous_actor_id'),
    photoSetId: text('photo_set_id').references(() => photoSets.id, { onDelete: 'set null' }),
    personGroupId: text('person_group_id').references(() => personGroups.id, { onDelete: 'set null' }),
    imageUrl: text('image_url').notNull(),
    imageStorageKey: text('image_storage_key'),
    imageHash: text('image_hash').notNull(),
    name: text('name'),
    caption: text('caption'),
    gender: genderEnum('gender').notNull().default('other'),
    age: integer('age'),
    hairColor: text('hair_color'),
    skinColor: text('skin_color'),
    source: photoSourceEnum('source').notNull().default('user'),
    photoType: photoTypeEnum('photo_type').notNull().default('face'),
    position: text('position'),
    latitude: real('latitude'),
    longitude: real('longitude'),
    isPublic: boolean('is_public').notNull().default(false),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    privateReportsOnly: check('photos_private_reports_only', sql`not ${table.isPublic}`),
    imageHashIdx: uniqueIndex('photos_image_hash_unique').on(table.imageHash),
    userIdx: index('photos_user_id_idx').on(table.userId),
    anonymousActorIdx: index('photos_anonymous_actor_id_idx').on(table.anonymousActorId),
    personGroupIdx: index('photos_person_group_id_idx').on(table.personGroupId),
    sourceIdx: index('photos_source_idx').on(table.source),
    publicTypeIdx: index('photos_public_type_idx').on(table.isPublic, table.photoType),
    hairColorIdx: index('photos_hair_color_idx').on(table.hairColor),
    skinColorIdx: index('photos_skin_color_idx').on(table.skinColor),
    ageIdx: index('photos_age_idx').on(table.age),
    coordinatesIdx: index('photos_coordinates_idx').on(table.latitude, table.longitude),
    publicTypeGenderCreatedAtIdx: index('photos_public_type_gender_created_at_idx').on(
      table.isPublic,
      table.photoType,
      table.gender,
      table.createdAt
    ),
    userPublicCreatedAtIdx: index('photos_user_public_created_at_idx').on(table.userId, table.isPublic, table.createdAt),
  })
)

export const analyses = pgTable(
  'analyses',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    status: analysisStatusEnum('status').notNull().default('complete'),
    pslScore: real('psl_score'),
    harmonyScore: real('harmony_score'),
    dimorphismScore: real('dimorphism_score'),
    angularityScore: real('angularity_score'),
    percentile: real('percentile'),
    tier: text('tier'),
    tierDescription: text('tier_description'),
    metrics: jsonb('metrics').$type<Record<string, unknown>>().notNull().default({}),
    landmarks: jsonb('landmarks').$type<Record<string, unknown>>().notNull().default({}),
    model: text('model'),
    promptVersion: text('prompt_version'),
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    photoIdx: uniqueIndex('analyses_photo_id_unique').on(table.photoId),
    statusIdx: index('analyses_status_idx').on(table.status),
    pslIdx: index('analyses_psl_score_idx').on(table.pslScore),
    createdAtIdx: index('analyses_created_at_idx').on(table.createdAt),
    statusPslCreatedAtIdx: index('analyses_status_psl_created_at_idx').on(table.status, table.pslScore, table.createdAt),
  })
)

export const analysisShares = pgTable(
  'analysis_shares',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    token: text('token').notNull(),
    analysisId: text('analysis_id')
      .notNull()
      .references(() => analyses.id, { onDelete: 'cascade' }),
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'cascade' }),
    ownerAnonymousActorId: text('owner_anonymous_actor_id'),
    includeLeaderboard: boolean('include_leaderboard').notNull().default(false),
    leaderboardSnapshot: jsonb('leaderboard_snapshot').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    tokenIdx: uniqueIndex('analysis_shares_token_unique').on(table.token),
    analysisIdx: index('analysis_shares_analysis_id_idx').on(table.analysisId),
    photoIdx: index('analysis_shares_photo_id_idx').on(table.photoId),
    ownerIdx: index('analysis_shares_owner_user_id_idx').on(table.ownerUserId),
    anonymousOwnerIdx: index('analysis_shares_owner_anonymous_actor_id_idx').on(table.ownerAnonymousActorId),
  })
)

export const photoRatings = pgTable(
  'photo_ratings',
  {
    photoId: text('photo_id')
      .primaryKey()
      .references(() => photos.id, { onDelete: 'cascade' }),
    algorithm: ratingAlgorithmEnum('algorithm').notNull().default('trueskill_v1'),
    mu: real('mu').notNull().default(25),
    sigma: real('sigma').notNull().default(8.333333),
    conservativeScore: real('conservative_score').notNull().default(0),
    displayRating: integer('display_rating').notNull().default(1000),
    winCount: integer('win_count').notNull().default(0),
    lossCount: integer('loss_count').notNull().default(0),
    comparisonCount: integer('comparison_count').notNull().default(0),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    conservativeScoreIdx: index('photo_ratings_conservative_score_idx').on(table.conservativeScore),
    displayRatingIdx: index('photo_ratings_display_rating_idx').on(table.displayRating),
    conservativeDisplayIdx: index('photo_ratings_conservative_display_idx').on(table.conservativeScore, table.displayRating),
  })
)

export const comparisons = pgTable(
  'comparisons',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    winnerPhotoId: text('winner_photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    loserPhotoId: text('loser_photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    voterUserId: text('voter_user_id').references(() => users.id, { onDelete: 'set null' }),
    anonymousActorId: text('anonymous_actor_id'),
    winnerMuBefore: real('winner_mu_before').notNull(),
    winnerSigmaBefore: real('winner_sigma_before').notNull(),
    loserMuBefore: real('loser_mu_before').notNull(),
    loserSigmaBefore: real('loser_sigma_before').notNull(),
    winnerMuAfter: real('winner_mu_after').notNull(),
    winnerSigmaAfter: real('winner_sigma_after').notNull(),
    loserMuAfter: real('loser_mu_after').notNull(),
    loserSigmaAfter: real('loser_sigma_after').notNull(),
    winnerDisplayRatingAfter: integer('winner_display_rating_after').notNull(),
    loserDisplayRatingAfter: integer('loser_display_rating_after').notNull(),
    algorithm: ratingAlgorithmEnum('algorithm').notNull().default('trueskill_v1'),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    winnerIdx: index('comparisons_winner_photo_id_idx').on(table.winnerPhotoId),
    loserIdx: index('comparisons_loser_photo_id_idx').on(table.loserPhotoId),
    voterIdx: index('comparisons_voter_user_id_idx').on(table.voterUserId),
    anonymousActorIdx: index('comparisons_anonymous_actor_id_idx').on(table.anonymousActorId),
    createdAtIdx: index('comparisons_created_at_idx').on(table.createdAt),
  })
)

export const siteStats = pgTable('site_stats', {
  id: text('id').primaryKey().default('global'),
  totalComparisons: integer('total_comparisons').notNull().default(0),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
})

export const paymentEntitlements = pgTable(
  'payment_entitlements',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    mobileInstallId: text('mobile_install_id').notNull(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    anonymousActorId: text('anonymous_actor_id'),
    stripeCheckoutSessionId: text('stripe_checkout_session_id').notNull(),
    stripeCustomerId: text('stripe_customer_id'),
    stripeSubscriptionId: text('stripe_subscription_id'),
    stripePaymentIntentId: text('stripe_payment_intent_id'),
    product: text('product').$type<PaymentProduct>().notNull(),
    creditBalance: integer('credit_balance').notNull().default(0),
    subscriptionStatus: text('subscription_status'),
    currentPeriodEnd: timestamp('current_period_end', { mode: 'date' }),
    currentPeriodStart: timestamp('current_period_start', { mode: 'date' }),
    creditExpiresAt: timestamp('credit_expires_at', { mode: 'date' }),
    activationCodeHash: text('activation_code_hash'),
    activationCodeLast4: text('activation_code_last4'),
    activationCodeRedeemedAt: timestamp('activation_code_redeemed_at', { mode: 'date' }),
    source: text('source'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    mobileInstallIdx: index('payment_entitlements_mobile_install_id_idx').on(table.mobileInstallId),
    userIdx: index('payment_entitlements_user_id_idx').on(table.userId),
    anonymousActorIdx: index('payment_entitlements_anonymous_actor_id_idx').on(table.anonymousActorId),
    sessionIdx: uniqueIndex('payment_entitlements_checkout_session_unique').on(table.stripeCheckoutSessionId),
    paymentIntentIdx: index('payment_entitlements_payment_intent_id_idx').on(table.stripePaymentIntentId),
    activationCodeIdx: index('payment_entitlements_activation_code_hash_idx').on(table.activationCodeHash),
  })
)

// A durable reservation makes spending and request retries atomic.
export const scanReservations = pgTable('scan_reservations', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  entitlementId: text('entitlement_id').notNull().references(() => paymentEntitlements.id),
  requestHash: text('request_hash').notNull(),
  result: jsonb('result').$type<Record<string, unknown>>(),
  status: text('status').$type<'pending' | 'complete' | 'failed'>().notNull().default('pending'),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
}, table => ({
  userStatusCreatedIdx: index('scan_reservations_user_status_created_idx').on(table.userId, table.status, table.createdAt),
}))

export const inviteCodes = pgTable(
  'invite_codes',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    codeHash: text('code_hash').notNull(),
    codeLast4: text('code_last4').notNull(),
    label: text('label').notNull(),
    kind: text('kind').$type<InviteCodeKind>().notNull().default('invite'),
    attribution: text('attribution'),
    scope: jsonb('scope').$type<InviteCodeScope>().notNull().default({}),
    maxRedemptions: integer('max_redemptions'),
    redemptionCount: integer('redemption_count').notNull().default(0),
    active: boolean('active').notNull().default(true),
    expiresAt: timestamp('expires_at', { mode: 'date' }),
    createdBy: text('created_by'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    codeHashIdx: uniqueIndex('invite_codes_code_hash_unique').on(table.codeHash),
    kindIdx: index('invite_codes_kind_idx').on(table.kind),
    activeIdx: index('invite_codes_active_idx').on(table.active),
    createdAtIdx: index('invite_codes_created_at_idx').on(table.createdAt),
  })
)

export const inviteCodeRedemptions = pgTable(
  'invite_code_redemptions',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    inviteCodeId: text('invite_code_id')
      .notNull()
      .references(() => inviteCodes.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    mobileInstallId: text('mobile_install_id').notNull(),
    paymentEntitlementId: text('payment_entitlement_id').references(() => paymentEntitlements.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    inviteCodeIdx: index('invite_code_redemptions_invite_code_id_idx').on(table.inviteCodeId),
    userIdx: index('invite_code_redemptions_user_id_idx').on(table.userId),
    mobileInstallIdx: index('invite_code_redemptions_mobile_install_id_idx').on(table.mobileInstallId),
    userCodeUnique: uniqueIndex('invite_code_redemptions_user_code_unique').on(table.inviteCodeId, table.userId),
  })
)

export const stripeWebhookEvents = pgTable('stripe_webhook_events', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
})

export const billingWebhookReceipts = pgTable('billing_webhook_receipts', {
  id: text('id').primaryKey(),
  leaseId: text('lease_id'),
  leasedAt: timestamp('leased_at', { mode: 'date' }),
  processedAt: timestamp('processed_at', { mode: 'date' }),
  receivedAt: timestamp('received_at', { mode: 'date' }).notNull().defaultNow(),
})

export const subscriptionEvents = pgTable('subscription_events', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  provider: text('provider').notNull(), providerEventId: text('provider_event_id').notNull(),
  providerType: text('provider_type').notNull(), environment: text('environment').notNull(),
  eventName: text('event_name').notNull(), externalUserId: text('external_user_id'),
  accountId: text('account_id').references(() => users.id, { onDelete: 'set null' }),
  subscriptionId: text('subscription_id'), transactionId: text('transaction_id'), productId: text('product_id'),
  amount: numeric('amount', { precision: 20, scale: 6 }), currency: text('currency'),
  properties: jsonb('properties').$type<Record<string, unknown>>().notNull().default({}),
  occurredAt: timestamp('occurred_at', { mode: 'date' }).notNull(),
  receivedAt: timestamp('received_at', { mode: 'date' }).notNull().defaultNow(),
  exportedAt: timestamp('exported_at', { mode: 'date' }),
  creatorAttributionStatus: text('creator_attribution_status').notNull().default('pending'),
  creatorAttributionCheckedAt: timestamp('creator_attribution_checked_at', { mode: 'date' }),
}, table => ({
  providerUnique: uniqueIndex('subscription_events_provider_event_unique').on(table.provider, table.providerEventId),
  accountTime: index('subscription_events_account_time_idx').on(table.accountId, table.occurredAt),
  subscriptionTime: index('subscription_events_subscription_time_idx').on(table.provider, table.subscriptionId, table.occurredAt),
  eventTime: index('subscription_events_event_time_idx').on(table.environment, table.eventName, table.occurredAt),
  externalUser: index('subscription_events_external_user_idx').on(table.provider, table.externalUserId),
  transaction: index('subscription_events_transaction_idx').on(table.provider, table.transactionId),
  reporting: index('subscription_events_environment_time_idx').on(table.environment, table.occurredAt),
  pendingExport: index('subscription_events_pending_export_idx').on(table.receivedAt).where(sql`${table.exportedAt} is null`),
}))

export const analyticsIdentityLinks = pgTable('analytics_identity_links', {
  accountId: text('account_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  anonymousId: text('anonymous_id').notNull(),
  platform: text('platform').notNull(),
  linkedAt: timestamp('linked_at', { mode: 'date' }).notNull().defaultNow(),
}, table => ({ pk: primaryKey({ columns: [table.accountId, table.anonymousId] }) }))

export const paymentHandoffs = pgTable(
  'payment_handoffs',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    tokenHash: text('token_hash').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    stripeCheckoutSessionId: text('stripe_checkout_session_id').notNull(),
    expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),
    consumedAt: timestamp('consumed_at', { mode: 'date' }),
    consumedByInstallId: text('consumed_by_install_id'),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    tokenHashIdx: uniqueIndex('payment_handoffs_token_hash_unique').on(table.tokenHash),
    sessionIdx: uniqueIndex('payment_handoffs_checkout_session_unique').on(table.stripeCheckoutSessionId),
    userIdx: index('payment_handoffs_user_id_idx').on(table.userId),
    expiresAtIdx: index('payment_handoffs_expires_at_idx').on(table.expiresAt),
  })
)

export const analyticsEvents = pgTable(
  'analytics_events',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    eventName: text('event_name').notNull(),
    schemaVersion: integer('schema_version').notNull().default(1),
    environment: text('environment').notNull().default('production'),
    appVersion: text('app_version'),
    exportedAt: timestamp('exported_at', { mode: 'date' }),
    accountId: text('account_id').references(() => users.id, { onDelete: 'set null' }),
    mobileInstallId: text('mobile_install_id'),
    anonymousId: text('anonymous_id'),
    sessionId: text('session_id'),
    platform: text('platform').notNull(),
    source: text('source'),
    properties: jsonb('properties').$type<Record<string, unknown>>().notNull().default({}),
    occurredAt: timestamp('occurred_at', { mode: 'date' }).notNull(),
    receivedAt: timestamp('received_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    eventIdIdx: uniqueIndex('analytics_events_event_id_unique').on(table.eventId),
    accountIdx: index('analytics_events_account_id_idx').on(table.accountId),
    nameOccurredIdx: index('analytics_events_name_occurred_at_idx').on(table.eventName, table.occurredAt),
    installIdx: index('analytics_events_mobile_install_id_idx').on(table.mobileInstallId),
    pendingExportIdx: index('analytics_events_pending_export_idx').on(table.receivedAt).where(sql`${table.exportedAt} is null`),
    reportingIdx: index('analytics_events_environment_time_idx').on(table.environment, table.occurredAt),
  })
)

export const backendEvents = pgTable('backend_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventName: text('event_name').notNull(),
  environment: text('environment').notNull(),
  occurredAt: timestamp('occurred_at', { mode: 'date' }).notNull(),
  properties: jsonb('properties').notNull(),
}, table => ({
  reportingIdx: index('backend_events_reporting_idx').on(table.environment, table.eventName, table.occurredAt),
  traceIdx: index('backend_events_trace_idx').on(sql`(${table.properties}->>'trace_id')`, table.occurredAt)
    .where(sql`${table.environment} = 'production' and ${table.eventName} = 'backend_request'`),
}))

export const navigationMemberships = pgTable('navigation_memberships', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  checkedAt: timestamp('checked_at', { mode: 'date' }).notNull(),
  active: boolean('active'),
  expiresAt: timestamp('expires_at', { mode: 'date' }),
})

export const analyticsReportingHours = pgTable('analytics_reporting_hours', {
  hour: timestamp('hour', { mode: 'string' }).primaryKey(),
  revision: integer('revision').notNull(),
})

export const analyticsReportingChanges = pgTable('analytics_reporting_changes', {
  hour: timestamp('hour', { mode: 'string' }).notNull(),
}, table => ({
  hourIdx: index('analytics_reporting_changes_hour_idx').on(table.hour),
}))

export const analyticsReportingFacts = pgTable('analytics_reporting_facts', {
  hour: timestamp('hour', { mode: 'string' }).notNull(),
  model: text('model').notNull(),
  eventName: text('event_name').notNull(),
  occurredAt: timestamp('occurred_at', { mode: 'string' }).notNull(),
  platform: text('platform').notNull(),
  environment: text('environment').notNull(),
  source: text('source'),
  accountId: text('account_id'),
  mobileInstallId: text('mobile_install_id'),
  anonymousId: text('anonymous_id'),
  sessionId: text('session_id'),
  properties: jsonb('properties').notNull(),
  eventCount: bigint('event_count', { mode: 'number' }).notNull(),
}, table => ({
  hourModelIdx: index('analytics_reporting_facts_hour_model_idx').on(table.hour, table.model),
}))

export const creatorProfiles = pgTable(
  'creator_profiles',
  {
    signupRequired: boolean('signup_required').notNull().default(true),
    countryCode: text('country_code'),
    creatorTermsAcceptedAt: timestamp('creator_terms_accepted_at', { mode: 'date' }),
    creatorTermsVersion: text('creator_terms_version'),
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    socialHandle: text('social_handle'),
    bonusCheckedAt: timestamp('bonus_checked_at', { mode: 'date' }),
    bundledPayouts: boolean('bundled_payouts').notNull().default(false),
    videoStudioAccess: boolean('video_studio_access').notNull().default(false),
    retainerTerms: jsonb('retainer_terms').$type<import('../creator/retainer').CreatorRetainer>(),
    studioRequirementsSeenAt: timestamp('studio_requirements_seen_at', { mode: 'date' }),
    authStatus: creatorAuthStatusEnum('auth_status').notNull().default('pending'),
    paymentOption: creatorPaymentOptionEnum('payment_option').notNull().default('paypal'),
    paypalEmail: text('paypal_email'),
    paypalMeUrl: text('paypal_me_url'),
    cryptoNetwork: text('crypto_network'),
    cryptoWalletAddress: text('crypto_wallet_address'),
    bankTransferDetails: text('bank_transfer_details'),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    userIdx: uniqueIndex('creator_profiles_user_id_unique').on(table.userId),
    authStatusIdx: index('creator_profiles_auth_status_idx').on(table.authStatus),
  })
)

export const creatorInternalWarnings = pgTable('creator_internal_warnings', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  creatorProfileId: text('creator_profile_id').notNull().references(() => creatorProfiles.id, { onDelete: 'cascade' }),
  note: text('note').notNull(),
  category: text('category').notNull().default('other'),
  penaltyPoints: integer('penalty_points').notNull().default(0),
  submissionId: text('submission_id').references((): AnyPgColumn => creatorSubmissions.id, { onDelete: 'set null' }),
  createdByEmail: text('created_by_email').notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  resolvedAt: timestamp('resolved_at', { mode: 'date' }),
  resolvedByEmail: text('resolved_by_email'),
}, table => ({
  creatorStatusIdx: index('creator_internal_warnings_creator_status_idx').on(table.creatorProfileId, table.resolvedAt, table.createdAt),
}))

export const creatorReferralLinks = pgTable('creator_referral_links', {
  creatorProfileId: text('creator_profile_id').primaryKey().references(() => creatorProfiles.id),
  code: text('code').notNull().unique(),
  payoutSharePercent: integer('payout_share_percent').notNull().default(0),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
}, table => [check('creator_referral_links_payout_share', sql`${table.payoutSharePercent} between 0 and 99`)])

export const creatorReferrals = pgTable('creator_referrals', {
  inviteeId: text('invitee_id').primaryKey().references(() => creatorProfiles.id),
  inviterId: text('inviter_id').notNull().references(() => creatorProfiles.id),
  payoutSharePercent: integer('payout_share_percent').notNull().default(0),
  blockedReason: text('blocked_reason'),
  checkedAt: timestamp('checked_at', { mode: 'date' }),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
}, table => ({
  inviterIdx: index('creator_referrals_inviter_idx').on(table.inviterId),
  notSelf: check('creator_referrals_not_self', sql`inviter_id <> invitee_id`),
  payoutShare: check('creator_referrals_payout_share', sql`${table.payoutSharePercent} between 0 and 99`),
}))

export const creatorReferralAwards = pgTable('creator_referral_awards', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  inviteeId: text('invitee_id').notNull().references(() => creatorReferrals.inviteeId),
  submissionId: text('submission_id').notNull().unique().references(() => creatorSubmissions.id),
  slot: integer('slot').notNull(),
  issuedCents: integer('issued_cents').notNull().default(0),
  paidBasisCents: integer('paid_basis_cents').notNull().default(0),
  approvedAt: timestamp('approved_at', { mode: 'date' }).notNull().defaultNow(),
}, table => ({
  slotIdx: uniqueIndex('creator_referral_awards_slot_unique').on(table.inviteeId, table.slot),
  slotRange: check('creator_referral_awards_slot_range', sql`slot >= 1`),
  nonnegative: check('creator_referral_awards_nonnegative', sql`issued_cents >= 0 and paid_basis_cents >= 0`),
}))

export const creatorOnboardingInvites = pgTable('creator_onboarding_invites', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  tokenHash: text('token_hash').notNull().unique(),
  displayName: text('display_name').notNull(),
  handle: text('handle').notNull(),
  profileUrl: text('profile_url').notNull(),
  avatarUrl: text('avatar_url'),
  evidenceUrl: text('evidence_url').notNull(),
  verifiedBy: text('verified_by').notNull(),
  verifiedAt: timestamp('verified_at', { mode: 'date' }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),
  claimedByUserId: text('claimed_by_user_id').references(() => users.id),
  claimedAt: timestamp('claimed_at', { mode: 'date' }),
  revokedAt: timestamp('revoked_at', { mode: 'date' }),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
})

export const creatorSprints = pgTable('creator_sprints', {
  budgetPoolId: text('budget_pool_id').references((): AnyPgColumn => creatorSprints.id),
  audience: jsonb('audience').$type<import('../creator/campaign-access').CampaignAudience>().notNull().default({ mode: 'all', creatorIds: [] }),
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text('name').notNull(), description: text('description').notNull(),
  status: text('status').$type<'draft' | 'published' | 'ended'>().notNull().default('draft'),
  budgetCents: integer('budget_cents').notNull(),
  startsAt: timestamp('starts_at', { mode: 'date' }).notNull(),
  endsAt: timestamp('ends_at', { mode: 'date' }).notNull(),
  endedAt: timestamp('ended_at', { mode: 'date' }),
  budgetFilledAt: timestamp('budget_filled_at', { mode: 'date' }),
  terms: jsonb('terms').$type<import('../creator/sprints').SprintTerms>().notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
})

export const creatorCampaignDisplayAdjustments = pgTable('creator_campaign_display_adjustments', {
  sprintId: text('sprint_id').primaryKey().references(() => creatorSprints.id, { onDelete: 'cascade' }),
  usedBudgetCents: integer('used_budget_cents').notNull(),
  approvedSubmissions: integer('approved_submissions').notNull(),
})

export const creatorStudioGenerations = pgTable('creator_studio_generations', {
  id: text('id').primaryKey(),
  creatorProfileId: text('creator_profile_id').notNull().references(() => creatorProfiles.id, { onDelete: 'cascade' }),
  sprintId: text('sprint_id').references(() => creatorSprints.id),
  sprintTerms: jsonb('sprint_terms').$type<import('../creator/sprints').SprintTerms>(),
  formatId: text('format_id'),
  personId: text('person_id').notNull(),
  storyId: text('story_id').notNull(),
  contentHash: text('content_hash').notNull(),
  composition: jsonb('composition').$type<import('@/lib/creator/video-composition').VideoComposition | import('../creator/studio-submission').MarlonExport>().notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
}, table => ({ creatorIndex: index('creator_studio_generations_creator_idx').on(table.creatorProfileId, table.createdAt) }))

export const creatorSubmissions = pgTable(
  'creator_submissions',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    creatorProfileId: text('creator_profile_id')
      .notNull()
      .references(() => creatorProfiles.id, { onDelete: 'cascade' }),
    socialAccountId: text('social_account_id').references(() => creatorSocialAccounts.id, { onDelete: 'set null' }),
    sprintId: text('sprint_id').references(() => creatorSprints.id),
    sprintTerms: jsonb('sprint_terms').$type<import('../creator/sprints').SprintTerms>(),
    approvedAmountCents: integer('approved_amount_cents'),
    referralSharePercent: integer('referral_share_percent').notNull().default(0),
    campaignPayoutCorrected: boolean('campaign_payout_corrected').notNull().default(false),
    exclusivityConfirmed: boolean('exclusivity_confirmed').notNull().default(false),
    bonusPlacement: jsonb('bonus_placement').$type<{ bioLinkVerified: boolean; captionCodeVerified: boolean; checkedAt: string; linkId: string; publicUrl: string; revision: string }>(),
    bioLinkCheck: jsonb('bio_link_check').$type<import('../creator/bio-link-checks').SubmissionBioLinkCheck>(),
    reviewRequestedAt: timestamp('review_requested_at', { mode: 'date' }),
    analyticsVideoRequest: jsonb('analytics_video_request').$type<import('../creator/analytics-video-request').AnalyticsVideoRequest>(),
    postedAt: timestamp('posted_at', { mode: 'date' }),
    formatId: text('format_id'),
    requirementsConfirmedAt: timestamp('requirements_confirmed_at', { mode: 'date' }),
    title: text('title').notNull(),
    isDraft: boolean('is_draft').notNull().default(false),
    platform: text('platform').notNull(),
    caption: text('caption'),
    postUrl: text('post_url'),
    postKey: text('post_key'),
    tiktokAnchorLinked: boolean('tiktok_anchor_linked').notNull().default(false),
    studioGenerationId: text('studio_generation_id').references(() => creatorStudioGenerations.id),
    videoUrl: text('video_url'),
    videoStorageKey: text('video_storage_key'),
    videoContentType: text('video_content_type'),
    videoSizeBytes: integer('video_size_bytes'),
    analyticsScreenshotUrl: text('analytics_screenshot_url'),
    analyticsStorageKey: text('analytics_storage_key'),
    analyticsContentType: text('analytics_content_type'),
    analyticsSizeBytes: integer('analytics_size_bytes'),
    manualReachViewCounts: jsonb('manual_reach_view_counts').$type<import('../admin/reach-views').ManualReachViewCounts>(),
    audienceCheck: jsonb('audience_check').$type<import('../creator/audience-check').AudienceCheck>(),
    viewCountThreshold: integer('view_count_threshold'),
    usAudiencePercent: real('us_audience_percent'),
    adminViewCountThreshold: integer('admin_view_count_threshold'),
    adminUsAudiencePercent: real('admin_us_audience_percent'),
    status: creatorSubmissionStatusEnum('status').notNull().default('pending'),
    creatorMessagesReadAt: timestamp('creator_messages_read_at', { mode: 'date' }),
    teamMessagesReadAt: timestamp('team_messages_read_at', { mode: 'date' }),
    reviewNote: text('review_note'),
    reviewChecklist: jsonb('review_checklist').$type<Array<{ id: string; met: boolean; note: string | null }> | null>(),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    creatorIdx: index('creator_submissions_creator_profile_id_idx').on(table.creatorProfileId),
    referralShare: check('creator_submissions_referral_share', sql`${table.referralSharePercent} between 0 and 99`),
    studioGenerationIdx: index('creator_submissions_studio_generation_idx').on(table.studioGenerationId),
    postKeyIdx: uniqueIndex('creator_submissions_post_key_unique').on(table.postKey).where(sql`${table.status} <> 'rejected'`),
    sprintIdx: index('creator_submissions_sprint_id_idx').on(table.sprintId),
    socialAccountIdx: index('creator_submissions_social_account_id_idx').on(table.socialAccountId),
    statusIdx: index('creator_submissions_status_idx').on(table.status),
    createdAtIdx: index('creator_submissions_created_at_idx').on(table.createdAt),
  })
)

export const creatorCampaignTransfers = pgTable('creator_campaign_transfers', {
  submissionId: text('submission_id').primaryKey().references(() => creatorSubmissions.id),
  fromSprintId: text('from_sprint_id').notNull().references(() => creatorSprints.id),
  toSprintId: text('to_sprint_id').notNull().references(() => creatorSprints.id),
  amountCents: integer('amount_cents').notNull(),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
})

export const creatorSubmissionUpdates = pgTable('creator_submission_updates', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  submissionId: text('submission_id').notNull().references(() => creatorSubmissions.id, { onDelete: 'cascade' }),
  type: text('type').$type<import('../creator/updates').CreatorUpdateType>().notNull(),
  note: text('note'),
  historySnapshot: jsonb('history_snapshot').$type<import('../creator/updates').SubmissionHistorySnapshot>(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
}, table => ({
  submissionTimeIdx: index('creator_submission_updates_submission_time_idx').on(table.submissionId, table.createdAt),
  typeCheck: check('creator_submission_updates_type_check', sql`${table.type} in ('submitted', 'pending', 'in_review', 'approved', 'rejected', 'paid', 'rereview_requested', 'feedback')`),
}))

export const creatorSubmissionMessages = pgTable('creator_submission_messages', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  submissionId: text('submission_id').notNull().references(() => creatorSubmissions.id, { onDelete: 'cascade' }),
  authorUserId: text('author_user_id').references(() => users.id, { onDelete: 'set null' }),
  authorRole: text('author_role').$type<'creator' | 'team'>().notNull(),
  body: text('body').notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
}, table => ({
  threadIdx: index('creator_submission_messages_thread_idx').on(table.submissionId, table.createdAt, table.id),
  roleCheck: check('creator_submission_messages_role_check', sql`${table.authorRole} in ('creator', 'team')`),
  bodyCheck: check('creator_submission_messages_body_check', sql`length(trim(${table.body})) > 0`),
}))

export const creatorCtaLibraryItems = pgTable(
  'creator_cta_library_items',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    creatorProfileId: text('creator_profile_id')
      .notNull()
      .references(() => creatorProfiles.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    templateId: text('template_id').notNull(),
    formatId: text('format_id').notNull(),
    assetUrl: text('asset_url').notNull(),
    assetStorageKey: text('asset_storage_key').notNull(),
    assetContentType: text('asset_content_type').notNull(),
    assetSizeBytes: integer('asset_size_bytes').notNull(),
    status: creatorCtaLibraryStatusEnum('status').notNull().default('pending'),
    reviewNote: text('review_note'),
    reviewedByEmail: text('reviewed_by_email'),
    reviewedAt: timestamp('reviewed_at', { mode: 'date' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    creatorIdx: index('creator_cta_library_items_creator_profile_id_idx').on(table.creatorProfileId),
    assetStorageKeyIdx: uniqueIndex('creator_cta_library_items_asset_storage_key_unique').on(table.assetStorageKey),
    statusIdx: index('creator_cta_library_items_status_idx').on(table.status),
    createdAtIdx: index('creator_cta_library_items_created_at_idx').on(table.createdAt),
  })
)

export const creatorSocialAccounts = pgTable(
  'creator_social_accounts',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    creatorProfileId: text('creator_profile_id')
      .notNull()
      .references(() => creatorProfiles.id, { onDelete: 'cascade' }),
    platform: creatorSocialPlatformEnum('platform').notNull(),
    handle: text('handle'),
    displayName: text('display_name'),
    profileUrl: text('profile_url'),
    avatarUrl: text('avatar_url'),
    avatarCheckedAt: timestamp('avatar_checked_at', { mode: 'date' }),
    connectionMethod: text('connection_method').notNull().default('manual'),
    providerAccountId: text('provider_account_id'),
    oauthVerifiedAt: timestamp('oauth_verified_at', { mode: 'date' }),
    oauthProfile: jsonb('oauth_profile').$type<Record<string, unknown>>(),
    followers: jsonb('followers').$type<import('../creator/tiktok-anchor').CreatorFollowers>(),
    followerRefreshAttemptedAt: timestamp('follower_refresh_attempted_at', { mode: 'date' }),
    tiktokAnchorJoinedAt: timestamp('tiktok_anchor_joined_at', { mode: 'date' }),
    analyticsVideoUrl: text('analytics_video_url'),
    analyticsStorageKey: text('analytics_storage_key'),
    analyticsContentType: text('analytics_content_type'),
    analyticsSizeBytes: integer('analytics_size_bytes'),
    analyticsPeriodDays: integer('analytics_period_days'),
    analyticsConfirmedAt: timestamp('analytics_confirmed_at', { mode: 'date' }),
    status: creatorSocialAccountStatusEnum('status').notNull().default('pending'),
    reviewNote: text('review_note'),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    creatorIdx: index('creator_social_accounts_creator_profile_id_idx').on(table.creatorProfileId),
    statusIdx: index('creator_social_accounts_status_idx').on(table.status),
    uniqueAccountIdx: uniqueIndex('creator_social_accounts_creator_platform_handle_unique').on(
      table.creatorProfileId,
      table.platform,
      table.handle
    ),
    uniqueProviderAccountIdx: uniqueIndex('creator_social_accounts_platform_provider_account_unique').on(
      table.platform,
      table.providerAccountId
    ),
  })
)

export const creatorTrackingLinks = pgTable(
  'creator_tracking_links',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    socialAccountId: text('social_account_id')
      .notNull()
      .references(() => creatorSocialAccounts.id),
    slug: text('slug').notNull(),
    publicUrl: text('public_url').notNull(),
    deepLinkBaseUrl: text('deep_link_base_url').notNull(),
    iosAppStoreUrl: text('ios_app_store_url').notNull(),
    androidAppStoreUrl: text('android_app_store_url'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    socialAccountIdx: uniqueIndex('creator_tracking_links_social_account_unique').on(table.socialAccountId),
    slugIdx: uniqueIndex('creator_tracking_links_slug_unique').on(table.slug),
  })
)

// Public URLs can change while attribution keeps the original tracking-link identity.
export const creatorTrackingLinkAliases = pgTable('creator_tracking_link_aliases', {
  slug: text('slug').primaryKey(),
  trackingLinkId: text('tracking_link_id').notNull().references(() => creatorTrackingLinks.id, { onDelete: 'cascade' }),
  submissionId: text('submission_id').references(() => creatorSubmissions.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
}, table => [index('creator_tracking_link_aliases_link_idx').on(table.trackingLinkId)])

export const creatorAttributionClicks = pgTable(
  'creator_attribution_clicks',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    trackingLinkId: text('tracking_link_id')
      .notNull()
      .references(() => creatorTrackingLinks.id, { onDelete: 'cascade' }),
    anonymousActorId: text('anonymous_actor_id'),
    referrer: text('referrer'),
    userAgent: text('user_agent'),
    isBot: boolean('is_bot').notNull().default(false),
    source: text('source').notNull().default('browser'),
    placement: text('placement'),
    submissionId: text('submission_id').references(() => creatorSubmissions.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    trackingLinkIdx: index('creator_attribution_clicks_link_id_idx').on(table.trackingLinkId),
    anonymousActorIdx: index('creator_attribution_clicks_anonymous_actor_id_idx').on(table.anonymousActorId),
    createdAtIdx: index('creator_attribution_clicks_created_at_idx').on(table.createdAt),
  })
)

export const creatorAttributionEvents = pgTable(
  'creator_attribution_events',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    trackingLinkId: text('tracking_link_id')
      .notNull()
      .references(() => creatorTrackingLinks.id, { onDelete: 'cascade' }),
    clickId: text('click_id').references(() => creatorAttributionClicks.id, { onDelete: 'set null' }),
    firstTrackingLinkId: text('first_tracking_link_id').references(() => creatorTrackingLinks.id, { onDelete: 'set null' }),
    firstClickId: text('first_click_id').references(() => creatorAttributionClicks.id, { onDelete: 'set null' }),
    eventType: creatorAttributionEventTypeEnum('event_type').notNull(),
    attributionKey: text('attribution_key').notNull(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    anonymousActorId: text('anonymous_actor_id'),
    mobileInstallId: text('mobile_install_id'),
    stripeCheckoutSessionId: text('stripe_checkout_session_id'),
    stripeSubscriptionId: text('stripe_subscription_id'),
    stripePaymentIntentId: text('stripe_payment_intent_id'),
    amountCents: integer('amount_cents').notNull().default(0),
    currency: varchar('currency', { length: 3 }).notNull().default('USD'),
    dedupeKey: text('dedupe_key').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    trackingLinkIdx: index('creator_attribution_events_link_id_idx').on(table.trackingLinkId),
    clickIdx: index('creator_attribution_events_click_id_idx').on(table.clickId),
    firstTrackingLinkIdx: index('creator_attribution_events_first_link_id_idx').on(table.firstTrackingLinkId),
    userIdx: index('creator_attribution_events_user_id_idx').on(table.userId),
    mobileInstallIdx: index('creator_attribution_events_mobile_install_id_idx').on(table.mobileInstallId),
    checkoutSessionIdx: index('creator_attribution_events_checkout_session_id_idx').on(table.stripeCheckoutSessionId),
    subscriptionIdx: index('creator_attribution_events_subscription_id_idx').on(table.stripeSubscriptionId),
    paymentIntentIdx: index('creator_attribution_events_payment_intent_id_idx').on(table.stripePaymentIntentId),
    dedupeKeyIdx: uniqueIndex('creator_attribution_events_dedupe_key_unique').on(table.dedupeKey),
  })
)

export const mobileCreatorAttributions = pgTable(
  'mobile_creator_attributions',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    mobileInstallId: text('mobile_install_id').notNull(),
    trackingLinkId: text('tracking_link_id')
      .notNull()
      .references(() => creatorTrackingLinks.id, { onDelete: 'cascade' }),
    clickId: text('click_id')
      .notNull()
      .references(() => creatorAttributionClicks.id, { onDelete: 'cascade' }),
    firstTrackingLinkId: text('first_tracking_link_id')
      .notNull()
      .references(() => creatorTrackingLinks.id, { onDelete: 'cascade' }),
    firstClickId: text('first_click_id')
      .notNull()
      .references(() => creatorAttributionClicks.id, { onDelete: 'cascade' }),
    attributionKey: text('attribution_key').notNull(),
    method: text('method').notNull().default('direct'),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    installClickUnique: uniqueIndex('mobile_creator_attributions_install_click_unique').on(table.mobileInstallId, table.clickId),
    mobileInstallIdx: index('mobile_creator_attributions_mobile_install_id_idx').on(table.mobileInstallId),
    trackingLinkIdx: index('mobile_creator_attributions_link_id_idx').on(table.trackingLinkId),
    clickIdx: index('mobile_creator_attributions_click_id_idx').on(table.clickId),
    userIdx: index('mobile_creator_attributions_user_id_idx').on(table.userId),
  })
)

export const creatorReferralHandoffs = pgTable('creator_referral_handoffs', {
  tokenHash: text('token_hash').primaryKey(),
  verifierHash: text('verifier_hash').notNull(),
  clickId: text('click_id').notNull().references(() => creatorAttributionClicks.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),
  consumedAt: timestamp('consumed_at', { mode: 'date' }),
  consumedByInstallId: text('consumed_by_install_id'),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
}, table => [index('creator_referral_handoffs_expiry_idx').on(table.expiresAt)])

export const creatorStoreCampaignMetrics = pgTable('creator_store_campaign_metrics', {
  campaign: text('campaign').notNull(),
  day: text('day').notNull(),
  territory: text('territory').notNull().default('ALL'),
  trackingLinkId: text('tracking_link_id').references(() => creatorTrackingLinks.id, { onDelete: 'set null' }),
  downloads: integer('downloads'),
  sales: numeric('sales', { precision: 20, scale: 6 }),
  currency: text('currency').notNull().default('UNK'),
  sourceHash: text('source_hash').notNull(),
  importedAt: timestamp('imported_at', { mode: 'date' }).notNull().defaultNow(),
}, table => [primaryKey({ columns: [table.campaign, table.day, table.territory, table.currency] })])

export const creatorPayoutRequests = pgTable('creator_payout_requests', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  creatorProfileId: text('creator_profile_id').notNull().references(() => creatorProfiles.id, { onDelete: 'cascade' }),
  amountCents: integer('amount_cents').notNull(),
  status: text('status').$type<'pending' | 'paid' | 'cancelled'>().notNull().default('pending'),
  paymentOption: creatorPaymentOptionEnum('payment_option').notNull(),
  destination: text('destination').notNull(),
  network: text('network'),
  requestedAt: timestamp('requested_at', { mode: 'date' }).notNull().defaultNow(),
  paidAt: timestamp('paid_at', { mode: 'date' }),
}, table => ({
  openRequest: uniqueIndex('creator_payout_requests_one_pending').on(table.creatorProfileId).where(sql`${table.status} = 'pending'`),
}))

export const creatorCryptoPayoutBatches = pgTable('creator_crypto_payout_batches', {
  id: text('id').primaryKey(),
  chain: text('chain').$type<import('../admin/crypto-payouts/shared').PayoutChain>().notNull(),
  sender: text('sender').notNull(),
  adminUserId: text('admin_user_id').notNull(),
  status: text('status').$type<import('../admin/crypto-payouts/shared').CryptoBatchStatus>().notNull(),
  outputs: jsonb('outputs').$type<import('../admin/crypto-payouts/shared').PayoutOutput[]>().notNull(),
  proof: jsonb('proof').$type<import('../admin/crypto-payouts/shared').CryptoBatchProof>().notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
}, table => [uniqueIndex('creator_crypto_payout_one_active_chain').on(table.chain).where(sql`status in ('prepared', 'submitted')`)])

export const creatorCryptoPayoutHashes = pgTable('creator_crypto_payout_hashes', {
  chain: text('chain').notNull(),
  hash: text('hash').notNull(),
  batchId: text('batch_id').notNull().references(() => creatorCryptoPayoutBatches.id),
}, table => [primaryKey({ columns: [table.chain, table.hash] })])

export const creatorCryptoPayoutAnnouncements = pgTable('creator_crypto_payout_announcements', {
  channelId: text('channel_id').notNull(),
  creatorProfileId: text('creator_profile_id').notNull().references(() => creatorProfiles.id, { onDelete: 'cascade' }),
  payoutDay: date('payout_day', { mode: 'string' }).notNull(),
  messageId: text('message_id').notNull(),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
}, table => [primaryKey({ columns: [table.channelId, table.creatorProfileId, table.payoutDay] })])

export const creatorPayments = pgTable(
  'creator_payments',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    creatorProfileId: text('creator_profile_id')
      .notNull()
      .references(() => creatorProfiles.id, { onDelete: 'cascade' }),
    submissionId: text('submission_id').references(() => creatorSubmissions.id, { onDelete: 'set null' }),
    creatorReferralAwardId: text('creator_referral_award_id').references(() => creatorReferralAwards.id),
    bonusSprintId: text('bonus_sprint_id').references(() => creatorSprints.id),
    bonusKey: text('bonus_key'),
    bonusNote: text('bonus_note'),
    payoutRequestId: text('payout_request_id').references(() => creatorPayoutRequests.id),
    cryptoBatchId: text('crypto_batch_id').references(() => creatorCryptoPayoutBatches.id),
    amountCents: integer('amount_cents').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('USD'),
    status: creatorPaymentStatusEnum('status').notNull().default('pending'),
    paymentOption: creatorPaymentOptionEnum('payment_option').notNull(),
    providerReference: text('provider_reference'),
    paidAt: timestamp('paid_at', { mode: 'date' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    bonusIdentityIdx: uniqueIndex('creator_payments_bonus_identity_unique').on(table.creatorProfileId, table.bonusSprintId, table.bonusKey),
    bonusShapeCheck: check('creator_payments_bonus_shape', sql`(bonus_sprint_id is null and bonus_key is null and bonus_note is null and creator_referral_award_id is null) or (creator_referral_award_id is not null and bonus_sprint_id is null and bonus_key is null and bonus_note is not null and submission_id is null and currency = 'USD' and amount_cents > 0) or (creator_referral_award_id is null and bonus_sprint_id is not null and bonus_key is not null and bonus_note is not null and submission_id is null and currency = 'USD' and amount_cents > 0)`),
    referralAwardIdx: index('creator_payments_referral_award_idx').on(table.creatorReferralAwardId),
    cryptoBatchIdx: index('creator_payments_crypto_batch_idx').on(table.cryptoBatchId).where(sql`crypto_batch_id is not null`),
    creatorIdx: index('creator_payments_creator_profile_id_idx').on(table.creatorProfileId),
    submissionIdx: index('creator_payments_submission_id_idx').on(table.submissionId),
    statusIdx: index('creator_payments_status_idx').on(table.status),
  })
)

export const creatorPaymentReceipts = pgTable('creator_payment_receipts', {
  paymentId: text('payment_id').primaryKey().references(() => creatorPayments.id, { onDelete: 'cascade' }),
  image: text('image').notNull(),
})

export const creatorSubmissionAnalytics = pgTable('creator_submission_analytics', {
  submissionId: text('submission_id').notNull().references(() => creatorSubmissions.id, { onDelete: 'cascade' }),
  storageKey: text('storage_key').notNull(),
  assessedAt: timestamp('assessed_at', { mode: 'date' }).notNull(),
  data: jsonb('data').$type<import('../creator/audience-check').AudienceCheck>().notNull(),
}, table => [primaryKey({ columns: [table.submissionId, table.storageKey] }), index('creator_submission_analytics_time_idx').on(table.submissionId, table.assessedAt)])

export const creatorVideoObservations = pgTable('creator_video_observations', {
  postKey: text('post_key').notNull(),
  source: text('source').notNull(),
  observedAt: timestamp('observed_at', { mode: 'date' }).notNull(),
  submissionId: text('submission_id').notNull().references(() => creatorSubmissions.id, { onDelete: 'cascade' }),
  measuredAt: timestamp('measured_at', { mode: 'date' }),
  views: bigint('views', { mode: 'number' }).notNull(),
  likes: bigint('likes', { mode: 'number' }),
  comments: bigint('comments', { mode: 'number' }),
  shares: bigint('shares', { mode: 'number' }),
}, table => [primaryKey({ columns: [table.postKey, table.source, table.observedAt] }), index('creator_video_observations_submission_idx').on(table.submissionId, table.observedAt)])

export const creatorVideoSyncState = pgTable('creator_video_sync_state', {
  cursor: integer('cursor').notNull().default(0),
  accountId: text('account_id').primaryKey().references(() => creatorSocialAccounts.id, { onDelete: 'cascade' }),
  status: text('status').notNull(),
  checkedAt: timestamp('checked_at', { mode: 'date' }).notNull(),
  syncedAt: timestamp('synced_at', { mode: 'date' }),
  nextAttemptAt: timestamp('next_attempt_at', { mode: 'date' }).notNull(),
})

export const creatorAttributionMetrics = pgTable(
  'creator_attribution_metrics',
  {
    submissionId: text('submission_id')
      .primaryKey()
      .references(() => creatorSubmissions.id, { onDelete: 'cascade' }),
    postedAt: timestamp('posted_at', { mode: 'date' }),
    qualifiedViews: integer('qualified_views').notNull().default(0),
    linkClicks: integer('link_clicks').notNull().default(0),
    installs: integer('installs').notNull().default(0),
    firstTimePaidCustomers: integer('first_time_paid_customers').notNull().default(0),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  }
)

export const creatorProgramSettings = pgTable(
  'creator_program_settings',
  {
    id: text('id').primaryKey().default('default'),
    monthlySubscriptionCents: integer('monthly_subscription_cents').notNull().default(999),
    ninetyDayContributionMarginCents: integer('ninety_day_contribution_margin_cents').notNull().default(0),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  }
)

export const usersRelations = relations(users, ({ one, many }) => ({
  accounts: many(accounts),
  sessions: many(sessions),
  photos: many(photos),
  photoSets: many(photoSets),
  personGroups: many(personGroups),
  analysisShares: many(analysisShares),
  paymentEntitlements: many(paymentEntitlements),
  inviteCodeRedemptions: many(inviteCodeRedemptions),
  creatorProfile: one(creatorProfiles),
}))

export const creatorProfilesRelations = relations(creatorProfiles, ({ one, many }) => ({
  user: one(users, {
    fields: [creatorProfiles.userId],
    references: [users.id],
  }),
  submissions: many(creatorSubmissions),
  payments: many(creatorPayments),
  socialAccounts: many(creatorSocialAccounts),
  ctaLibraryItems: many(creatorCtaLibraryItems),
  payoutRequests: many(creatorPayoutRequests),
}))

export const creatorPayoutRequestsRelations = relations(creatorPayoutRequests, ({ one }) => ({
  creatorProfile: one(creatorProfiles, {
    fields: [creatorPayoutRequests.creatorProfileId],
    references: [creatorProfiles.id],
  }),
}))

export const creatorCtaLibraryItemsRelations = relations(creatorCtaLibraryItems, ({ one }) => ({
  creatorProfile: one(creatorProfiles, {
    fields: [creatorCtaLibraryItems.creatorProfileId],
    references: [creatorProfiles.id],
  }),
}))

export const creatorSocialAccountsRelations = relations(creatorSocialAccounts, ({ one, many }) => ({
  creatorProfile: one(creatorProfiles, {
    fields: [creatorSocialAccounts.creatorProfileId],
    references: [creatorProfiles.id],
  }),
  submissions: many(creatorSubmissions),
  trackingLink: one(creatorTrackingLinks),
}))

export const creatorTrackingLinksRelations = relations(creatorTrackingLinks, ({ one, many }) => ({
  socialAccount: one(creatorSocialAccounts, {
    fields: [creatorTrackingLinks.socialAccountId],
    references: [creatorSocialAccounts.id],
  }),
  clicks: many(creatorAttributionClicks),
  events: many(creatorAttributionEvents, { relationName: 'creator_attribution_event_tracking_link' }),
  firstTouchEvents: many(creatorAttributionEvents, { relationName: 'creator_attribution_event_first_tracking_link' }),
}))

export const creatorAttributionClicksRelations = relations(creatorAttributionClicks, ({ one, many }) => ({
  trackingLink: one(creatorTrackingLinks, {
    fields: [creatorAttributionClicks.trackingLinkId],
    references: [creatorTrackingLinks.id],
  }),
  events: many(creatorAttributionEvents, { relationName: 'creator_attribution_event_click' }),
  firstTouchEvents: many(creatorAttributionEvents, { relationName: 'creator_attribution_event_first_click' }),
}))

export const creatorAttributionEventsRelations = relations(creatorAttributionEvents, ({ one }) => ({
  trackingLink: one(creatorTrackingLinks, {
    fields: [creatorAttributionEvents.trackingLinkId],
    references: [creatorTrackingLinks.id],
    relationName: 'creator_attribution_event_tracking_link',
  }),
  firstTrackingLink: one(creatorTrackingLinks, {
    fields: [creatorAttributionEvents.firstTrackingLinkId],
    references: [creatorTrackingLinks.id],
    relationName: 'creator_attribution_event_first_tracking_link',
  }),
  click: one(creatorAttributionClicks, {
    fields: [creatorAttributionEvents.clickId],
    references: [creatorAttributionClicks.id],
    relationName: 'creator_attribution_event_click',
  }),
  firstClick: one(creatorAttributionClicks, {
    fields: [creatorAttributionEvents.firstClickId],
    references: [creatorAttributionClicks.id],
    relationName: 'creator_attribution_event_first_click',
  }),
  user: one(users, {
    fields: [creatorAttributionEvents.userId],
    references: [users.id],
  }),
}))

export const creatorSubmissionsRelations = relations(creatorSubmissions, ({ one, many }) => ({
  creatorProfile: one(creatorProfiles, {
    fields: [creatorSubmissions.creatorProfileId],
    references: [creatorProfiles.id],
  }),
  socialAccount: one(creatorSocialAccounts, {
    fields: [creatorSubmissions.socialAccountId],
    references: [creatorSocialAccounts.id],
  }),
  attributionMetrics: one(creatorAttributionMetrics),
  payments: many(creatorPayments),
}))

export const creatorAttributionMetricsRelations = relations(creatorAttributionMetrics, ({ one }) => ({
  submission: one(creatorSubmissions, {
    fields: [creatorAttributionMetrics.submissionId],
    references: [creatorSubmissions.id],
  }),
}))

export const creatorPaymentsRelations = relations(creatorPayments, ({ one }) => ({
  creatorProfile: one(creatorProfiles, {
    fields: [creatorPayments.creatorProfileId],
    references: [creatorProfiles.id],
  }),
  submission: one(creatorSubmissions, {
    fields: [creatorPayments.submissionId],
    references: [creatorSubmissions.id],
  }),
}))

export const paymentEntitlementsRelations = relations(paymentEntitlements, ({ one, many }) => ({
  user: one(users, {
    fields: [paymentEntitlements.userId],
    references: [users.id],
  }),
  inviteCodeRedemptions: many(inviteCodeRedemptions),
}))

export const inviteCodesRelations = relations(inviteCodes, ({ many }) => ({
  redemptions: many(inviteCodeRedemptions),
}))

export const inviteCodeRedemptionsRelations = relations(inviteCodeRedemptions, ({ one }) => ({
  inviteCode: one(inviteCodes, {
    fields: [inviteCodeRedemptions.inviteCodeId],
    references: [inviteCodes.id],
  }),
  user: one(users, {
    fields: [inviteCodeRedemptions.userId],
    references: [users.id],
  }),
  paymentEntitlement: one(paymentEntitlements, {
    fields: [inviteCodeRedemptions.paymentEntitlementId],
    references: [paymentEntitlements.id],
  }),
}))

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, {
    fields: [accounts.userId],
    references: [users.id],
  }),
}))

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}))

export const personGroupsRelations = relations(personGroups, ({ one, many }) => ({
  user: one(users, {
    fields: [personGroups.userId],
    references: [users.id],
  }),
  photos: many(photos),
}))

export const photoSetsRelations = relations(photoSets, ({ one, many }) => ({
  user: one(users, {
    fields: [photoSets.userId],
    references: [users.id],
  }),
  photos: many(photos),
}))

export const photosRelations = relations(photos, ({ one, many }) => ({
  user: one(users, {
    fields: [photos.userId],
    references: [users.id],
  }),
  photoSet: one(photoSets, {
    fields: [photos.photoSetId],
    references: [photoSets.id],
  }),
  personGroup: one(personGroups, {
    fields: [photos.personGroupId],
    references: [personGroups.id],
  }),
  analysis: one(analyses),
  rating: one(photoRatings),
  shares: many(analysisShares),
  wonComparisons: many(comparisons, { relationName: 'winner_comparisons' }),
  lostComparisons: many(comparisons, { relationName: 'loser_comparisons' }),
}))

export const analysesRelations = relations(analyses, ({ one, many }) => ({
  photo: one(photos, {
    fields: [analyses.photoId],
    references: [photos.id],
  }),
  shares: many(analysisShares),
}))

export const analysisSharesRelations = relations(analysisShares, ({ one }) => ({
  analysis: one(analyses, {
    fields: [analysisShares.analysisId],
    references: [analyses.id],
  }),
  photo: one(photos, {
    fields: [analysisShares.photoId],
    references: [photos.id],
  }),
  owner: one(users, {
    fields: [analysisShares.ownerUserId],
    references: [users.id],
  }),
}))

export const photoRatingsRelations = relations(photoRatings, ({ one }) => ({
  photo: one(photos, {
    fields: [photoRatings.photoId],
    references: [photos.id],
  }),
}))

export const comparisonsRelations = relations(comparisons, ({ one }) => ({
  winnerPhoto: one(photos, {
    fields: [comparisons.winnerPhotoId],
    references: [photos.id],
    relationName: 'winner_comparisons',
  }),
  loserPhoto: one(photos, {
    fields: [comparisons.loserPhotoId],
    references: [photos.id],
    relationName: 'loser_comparisons',
  }),
  voter: one(users, {
    fields: [comparisons.voterUserId],
    references: [users.id],
  }),
}))

export const referralLinks = pgTable('referral_links', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  code: text('code').notNull().unique(),
})

export const referralSignups = pgTable('referral_signups', {
  referredUserId: text('referred_user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  inviterUserId: text('inviter_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  index('referral_signups_inviter_idx').on(table.inviterUserId),
  check('referral_signups_not_self', sql`${table.referredUserId} <> ${table.inviterUserId}`),
])

export const memberProtocolTasks = pgTable('member_protocol_tasks', {
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  day: text('day').notNull(),
  taskKey: text('task_key').notNull(),
  completedAt: timestamp('completed_at', { mode: 'date' }),
}, table => [primaryKey({ columns: [table.userId, table.day, table.taskKey] })])

export const memberReminderPreferences = pgTable('member_reminder_preferences', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  emailEnabled: boolean('email_enabled').notNull().default(false),
  timezone: text('timezone').notNull().default('UTC'),
})

export const pushDevices = pgTable('push_devices', {
  installId: text('install_id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  environment: text('environment').notNull(),
  timezone: text('timezone').notNull(),
  sessionExpiresAt: timestamp('session_expires_at', { withTimezone: true }).notNull(),
  retentionSupported: boolean('retention_supported').notNull().default(false),
  protocolDays: jsonb('protocol_days').$type<import('../push/schedule').ProtocolDay[]>().notNull().default([]),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('push_devices_user_idx').on(table.userId)])

export const pushDeliveries = pgTable('push_deliveries', {
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  slot: text('slot').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [primaryKey({ columns: [table.userId, table.kind, table.slot] })])

export const billingReconciliationState = pgTable('billing_reconciliation_state', {
  provider: text('provider').primaryKey(),
  state: jsonb('state').$type<import('../payments/stripe-recovery').StripeRecoveryState>(),
  leaseId: text('lease_id'),
  leaseUntil: timestamp('lease_until', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})


export const creatorPrivateStudioWorkspaces = pgTable('creator_private_studio_workspaces', {
  id: text('id').primaryKey(),
  creatorProfileId: text('creator_profile_id').notNull().unique().references(() => creatorProfiles.id, { onDelete: 'cascade' }),
})
export const creatorPrivateCharacters = pgTable('creator_private_characters', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => creatorPrivateStudioWorkspaces.id, { onDelete: 'cascade' }),
  name: text('name').notNull(), title: text('title').notNull().default(''), avatar: text('avatar').notNull(),
  status: text('status').$type<'writing'|'draft'|'speaking'|'ready'|'failed'>().notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  quotaDay: date('quota_day'),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
}, table => ({ workspaceIdx: index('creator_private_characters_workspace_idx').on(table.workspaceId,table.createdAt) }))

export const adminUnlockAttempts = pgTable('admin_unlock_attempts', {
  adminEmail: text('admin_email').primaryKey(),
  attempts: integer('attempts').notNull(),
  resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
})
