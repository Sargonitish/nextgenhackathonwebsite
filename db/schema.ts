import {
  pgTable,
  text,
  boolean,
  integer,
  bigint,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  unique,
  foreignKey,
} from 'drizzle-orm/pg-core';
import { sql, relations } from 'drizzle-orm';

export interface CoordinatorData {
  _id?: string;
  name: string;
  role: string;
  type: 'faculty' | 'student';
  photoUrl?: string;
  phone?: string;
  email?: string;
  linkedin?: string;
  order: number;
}

export interface TrackData {
  _id?: string;
  title: string;
  description: string;
  detailedDescription?: string;
  problemStatements?: string;
  deliverables?: string;
  judgingCriteria?: string;
  prizeNote?: string;
  resources?: string;
  maxTeams?: number;
  icon: string;
  order: number;
}

export interface ScheduleItemData {
  _id?: string;
  day: string;
  time: string;
  title: string;
  description: string;
  order: number;
}

export interface PrizeData {
  _id?: string;
  position: string;
  title: string;
  amount: string;
  perks?: string;
  order: number;
}

export interface SponsorData {
  _id?: string;
  name: string;
  logoUrl: string;
  website?: string;
  tier: string;
  order: number;
}

export interface GalleryItemData {
  _id?: string;
  imageUrl: string;
  caption?: string;
  order: number;
}

export interface FaqItemData {
  _id?: string;
  question: string;
  answer: string;
  order: number;
}

export type QrDotStyle = 'square' | 'rounded' | 'dots' | 'diamond' | 'classy';
export type QrEyeStyle = 'square' | 'rounded' | 'circle';
export type QrCenterMode = 'none' | 'event_logo' | 'custom_logo' | 'monogram';
export type QrFrameStyle = 'none' | 'card' | 'badge_bottom';
export type QrPresentationMode = 'card' | 'stamp';
export type QrSubjectArea = 'ellipse' | 'rectangle' | 'off';
export type QrPresetId =
  | 'studio_ink'
  | 'clean_minimal'
  | 'rounded_tech'
  | 'signal_dark'
  | 'custom';

export interface QrDesignConfig {
  enabled: boolean;
  preset: QrPresetId;
  presentationMode?: QrPresentationMode;
  dotStyle: QrDotStyle;
  eyeStyle: QrEyeStyle;
  fgColor: string;
  fgAccentColor?: string;
  useGradient: boolean;
  bgColor: string;
  eyeColor?: string;
  centerMode: QrCenterMode;
  customLogoUrl?: string;
  monogramText?: string;
  frameStyle: QrFrameStyle;
  frameLabel?: string;
  // Full-canvas custom artwork (Visual QR mode)
  backgroundImageUrl?: string;
  imageZoom?: number;
  imagePosX?: number;
  imagePosY?: number;
  imageBrightness?: number;
  imageContrast?: number;
  imageSaturation?: number;
  imageOpacity?: number;
  // Subject masking controls
  subjectArea?: QrSubjectArea;
  subjectPosX?: number;
  subjectPosY?: number;
  subjectWidth?: number;
  subjectHeight?: number;
  subjectSoftEdge?: number;
  dotsOnSubject?: number;
  dotsOnBackground?: number;
  scanProtection?: number;
  applyToCertificates: boolean;
  applyToTableTents: boolean;
}

export interface EventBranding {
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor: string;
  accentColor: string;
  qrDesign?: QrDesignConfig;
  sections: {
    hero: boolean;
    about: boolean;
    tracks: boolean;
    schedule: boolean;
    prizes: boolean;
    rules: boolean;
    coordinators: boolean;
    organizers: boolean;
    sponsors: boolean;
    gallery: boolean;
    faq: boolean;
    venue: boolean;
    contact: boolean;
  };
}

export interface EventResultEntry {
  rank: string;
  award: string;
  teamName: string;
  projectTitle?: string;
  track?: string;
  college?: string;
  prize?: string;
}

export interface EventResultsData {
  published: boolean;
  heading?: string;
  note?: string;
  entries: EventResultEntry[];
}

export interface EventReviewConfig {
  enabled: boolean;
  onlyAfterEnd: boolean;
  allowSubmissions: boolean;
  showPublicReviews: boolean;
  autoApprove: boolean;
  heading: string;
  subtitle: string;
  thankYouMessage: string;
  highlightsPrompt: string;
  improvementsPrompt: string;
}

export interface EventContent {
  heroTitle: string;
  heroTagline: string;
  typingWords: string[];
  aboutTitle: string;
  aboutText: string;
  durationLabel?: string;
  scheduleTitle?: string;
  scheduleSubtitle?: string;
  rulesText: string;
  venueName: string;
  venueAddress: string;
  mapEmbedUrl?: string;
  contactEmail: string;
  contactPhone: string;
  madeBy?: string;
  results?: EventResultsData;
  reviewConfig?: EventReviewConfig;
  builtBy?: {
    name: string;
    role: string;
    portfolioUrl?: string;
    githubUrl?: string;
    linkedinUrl?: string;
    show: boolean;
  };
  socials: {
    instagram?: string;
    linkedin?: string;
    twitter?: string;
    website?: string;
    whatsapp?: string;
  };
}

export interface EventTimer {
  scheduledStart: string | null;
  durationMs: number;
  status: 'not_started' | 'running' | 'paused' | 'ended';
  startedAt: string | null;
  pausedAt: string | null;
  totalPausedMs: number;
}

export interface GoogleFormBackupConfig {
  enabled: boolean;
  registrationForm: {
    enabled: boolean;
    formUrl: string;
    fields: {
      teamId?: string;
      teamName?: string;
      track?: string;
      leaderName?: string;
      leaderEmail?: string;
      leaderPhone?: string;
      college?: string;
      memberCount?: string;
      membersSummary?: string;
      paymentStatus?: string;
      paymentAmount?: string;
      paymentRef?: string;
      registeredAt?: string;
      rawJson?: string;
    };
  };
  logsForm: {
    enabled: boolean;
    formUrl: string;
    categories: {
      registrations: boolean;
      payments: boolean;
      checkins: boolean;
      logins: boolean;
      emails: boolean;
      certificates: boolean;
      reviews: boolean;
    };
    fields: {
      timestamp?: string;
      eventName?: string;
      category?: string;
      action?: string;
      actor?: string;
      target?: string;
      status?: string;
      details?: string;
    };
  };
}

export interface SubmissionConfig {
  enabled: boolean;
  openAt: string | null;
  deadline: string | null;
  requireCheckedIn: boolean;
  allowEditsAfterFinal: boolean;
  publishGallery: boolean;
  votingOpen?: boolean;
}

export interface JudgingCriterion {
  id: string;
  label: string;
  description?: string;
  maxScore: number;
  weight: number;
}

export interface JudgingConfig {
  enabled: boolean;
  requireSubmission: boolean;
  requireCheckedIn: boolean;
  signupOpen?: boolean;
  signupCode?: string | null;
  criteria: JudgingCriterion[];
}

export interface DistributionCheckpoint {
  key: string;
  label: string;
  mode: 'per_team' | 'per_member';
  enabled: boolean;
}

export interface OpsWebhookConfig {
  enabled: boolean;
  webhookUrl: string;
  events: {
    teamRegistered: boolean;
    paymentSubmitted: boolean;
    helpTicketOpened: boolean;
    lowSmtpQuota: boolean;
  };
}

export interface EventSettings {
  registrationOpen: boolean;
  registrationDeadline: string | null;
  maxTeams: number | null;
  minTeamSize: number;
  maxTeamSize: number;
  allowRosterEdits?: boolean;
  organizerSignupOpen: boolean;
  organizerSignupCode: string | null;
  payment?: {
    isPaid: boolean;
    amount: number;
    feeMode: 'per_team' | 'per_member';
    upiId?: string;
    upiQrUrl?: string;
    instructions?: string;
  };
  googleFormBackup?: GoogleFormBackupConfig;
  submissionConfig?: SubmissionConfig;
  judgingConfig?: JudgingConfig;
  distributionCheckpoints?: DistributionCheckpoint[];
  opsWebhook?: OpsWebhookConfig;
}

export interface EventEmailSettings {
  enabled: boolean;
  confirmationMode: 'auto' | 'manual';
  recipients: 'leader' | 'all_members';
  senderName: string;
  replyTo: string | null;
  dailyLimit: number;
  eventDateText?: string;
  activeSenderEmail?: string | null;
  autoFailover?: boolean;
}

export interface EventBulkEmailJob {
  running: boolean;
  startedBy: string | null;
  startedAt: string | null;
}

export type CertificateFieldKey =
  | 'college'
  | 'teamName'
  | 'track'
  | 'department'
  | 'year'
  | 'certId'
  | 'teamCode';

export interface CertificateOverlayField {
  key: CertificateFieldKey;
  label: string;
  enabled: boolean;
  x: number;
  y: number;
  fontSize: number;
  fontColor: string;
  maxWidthPercent: number;
  prefix?: string;
}

export interface EventCertificateConfig {
  enabled: boolean;
  templateUrl: string;
  nameX: number;
  nameY: number;
  maxWidthPercent: number;
  fontSize: number;
  fontColor: string;
  fontFamily: 'Space Grotesk' | 'Inter' | 'Lora' | 'JetBrains Mono';
  verifyEnabled: boolean;
  qrX: number;
  qrY: number;
  qrSize: number;
  eligibility: 'checked_in_members' | 'checked_in_teams' | 'verified_teams';
  issuerName: string;
  issueDate: string;
  publicNote: string;
  extraFields?: CertificateOverlayField[];
}

export interface OrganizerPermissions {
  checkin: boolean;
  viewTeams: boolean;
  viewContacts: boolean;
  managePayments: boolean;
  manageCertificates?: boolean;
  judgeProjects?: boolean;
}

export interface EmailTemplateSections {
  members: boolean;
  track: boolean;
  venue: boolean;
  date: boolean;
  qr: boolean;
  ticketLink: boolean;
  rulesNote: boolean;
}

export interface EmailTemplateHistoryItem {
  subject: string;
  heading: string;
  bodyMarkdown: string;
  footerText: string;
  savedAt: string;
  savedBy: string;
}

export const admins = pgTable('admins', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  totpSecret: text('totp_secret').notNull(),
  totpEnabled: boolean('totp_enabled').notNull().default(false),
  sessionVersion: integer('session_version').notNull().default(1),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockUntil: timestamp('lock_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const loginLogs = pgTable(
  'login_logs',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    username: text('username').notNull(),
    role: text('role').$type<'admin' | 'organizer'>().notNull(),
    ip: text('ip').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    success: boolean('success').notNull(),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('login_logs_created_at_idx').on(t.createdAt)]
);

export const events = pgTable('events', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  isActive: boolean('is_active').notNull().default(false),
  isArchived: boolean('is_archived').notNull().default(false),
  teamIdPrefix: text('team_id_prefix').notNull().default('HACKX'),
  branding: jsonb('branding').$type<EventBranding>().notNull(),
  content: jsonb('content').$type<EventContent>().notNull(),
  timer: jsonb('timer').$type<EventTimer>().notNull(),
  settings: jsonb('settings').$type<EventSettings>().notNull(),
  emailSettings: jsonb('email_settings').$type<EventEmailSettings>().notNull(),
  bulkEmailJob: jsonb('bulk_email_job').$type<EventBulkEmailJob>().notNull(),
  coordinators: jsonb('coordinators').$type<CoordinatorData[]>().notNull().default([]),
  tracks: jsonb('tracks').$type<TrackData[]>().notNull().default([]),
  schedule: jsonb('schedule').$type<ScheduleItemData[]>().notNull().default([]),
  prizes: jsonb('prizes').$type<PrizeData[]>().notNull().default([]),
  sponsors: jsonb('sponsors').$type<SponsorData[]>().notNull().default([]),
  gallery: jsonb('gallery').$type<GalleryItemData[]>().notNull().default([]),
  faqs: jsonb('faqs').$type<FaqItemData[]>().notNull().default([]),
  certificate: jsonb('certificate').$type<EventCertificateConfig | null>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const announcements = pgTable(
  'announcements',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    message: text('message').notNull(),
    publishAt: timestamp('publish_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('announcements_event_idx').on(t.eventId)]
);

export const organizers = pgTable('organizers', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone').notNull(),
  college: text('college').notNull(),
  department: text('department').notNull(),
  yearOrDesignation: text('year_or_designation').notNull(),
  type: text('type').$type<'faculty' | 'student'>().notNull(),
  duty: text('duty')
    .$type<
      | 'registration_desk'
      | 'tech_support'
      | 'hospitality'
      | 'logistics'
      | 'finance_verification'
      | 'other'
    >()
    .notNull()
    .default('registration_desk'),
  note: text('note').notNull().default(''),
  photoUrl: text('photo_url'),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  status: text('status')
    .$type<'pending' | 'approved' | 'rejected' | 'suspended'>()
    .notNull()
    .default('pending'),
  rejectReason: text('reject_reason'),
  permissions: jsonb('permissions').$type<OrganizerPermissions>().notNull(),
  showOnWebsite: boolean('show_on_website').notNull().default(false),
  sessionVersion: integer('session_version').notNull().default(0),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockUntil: timestamp('lock_until', { withTimezone: true }),
  submittedIp: text('submitted_ip').notNull().default(''),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  approvedBy: text('approved_by'),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  checkinsDone: integer('checkins_done').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const teams = pgTable(
  'teams',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    teamId: text('team_id').notNull(),
    teamName: text('team_name').notNull(),
    teamNameLower: text('team_name_lower').notNull(),
    track: text('track').notNull(),
    leaderEmail: text('leader_email').notNull(),
    leaderGoogleId: text('leader_google_id'),
    isGoogleVerified: boolean('is_google_verified').notNull().default(false),
    googleAvatar: text('google_avatar'),
    checkinToken: text('checkin_token').notNull(),
    tableNumber: text('table_number'),
    checkedIn: boolean('checked_in').notNull().default(false),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }),
    checkedInBy: jsonb('checked_in_by').$type<{
      id: string;
      name: string;
      role: 'admin' | 'organizer';
    } | null>(),
    emailStatus: text('email_status')
      .$type<'not_sent' | 'queued' | 'sent' | 'failed'>()
      .notNull()
      .default('not_sent'),
    emailSentAt: timestamp('email_sent_at', { withTimezone: true }),
    emailLastError: text('email_last_error'),
    emailSendCount: integer('email_send_count').notNull().default(0),
    paymentStatus: text('payment_status')
      .$type<'free' | 'pending' | 'verified' | 'rejected'>()
      .notNull()
      .default('free'),
    paymentAmount: integer('payment_amount').notNull().default(0),
    paymentRef: text('payment_ref'),
    paymentScreenshotId: text('payment_screenshot_id'),
    paymentRejectionReason: text('payment_rejection_reason'),
    paymentVerifiedBy: jsonb('payment_verified_by').$type<{
      id: string;
      name: string;
      at: string;
    } | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('teams_event_idx').on(t.eventId),
    index('teams_event_email_status_idx').on(t.eventId, t.emailStatus),
    uniqueIndex('teams_event_team_name_lower_uidx').on(t.eventId, t.teamNameLower),
    uniqueIndex('teams_event_leader_email_uidx').on(t.eventId, t.leaderEmail),
    uniqueIndex('teams_event_team_id_uidx').on(t.eventId, t.teamId),
    uniqueIndex('teams_event_leader_google_id_uidx')
      .on(t.eventId, t.leaderGoogleId)
      .where(sql`${t.leaderGoogleId} IS NOT NULL`),
    uniqueIndex('teams_event_payment_ref_uidx')
      .on(t.eventId, t.paymentRef)
      .where(sql`${t.paymentRef} IS NOT NULL`),
  ]
);

export const teamMembers = pgTable(
  'team_members',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    teamRecordId: text('team_record_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    college: text('college').notNull(),
    department: text('department').notNull(),
    year: text('year').notNull(),
    registerNumber: text('register_number').notNull().default(''),
    isLeader: boolean('is_leader').notNull().default(false),
    present: boolean('present').notNull().default(false),
    order: integer('order').notNull().default(0),
  },
  (t) => [
    index('team_members_team_idx').on(t.teamRecordId),
    uniqueIndex('team_members_event_email_uidx').on(t.eventId, t.email),
  ]
);

export const counters = pgTable('counters', {
  id: text('id').primaryKey(),
  seq: integer('seq').notNull().default(0),
});

export const rateLimits = pgTable(
  'rate_limits',
  {
    id: text('id').primaryKey(),
    count: integer('count').notNull().default(1),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('rate_limits_expires_idx').on(t.expiresAt)]
);

export const emailTemplates = pgTable(
  'email_templates',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    key: text('key')
      .$type<'confirmation' | 'reminder' | 'waitlist' | 'update' | 'custom' | 'certificate-ready'>()
      .notNull(),
    name: text('name').notNull(),
    subject: text('subject').notNull(),
    heading: text('heading').notNull(),
    bodyMarkdown: text('body_markdown').notNull(),
    footerText: text('footer_text').notNull().default(''),
    bannerImageUrl: text('banner_image_url'),
    sections: jsonb('sections').$type<EmailTemplateSections>().notNull(),
    rulesNoteMarkdown: text('rules_note_markdown').notNull().default(''),
    version: integer('version').notNull().default(1),
    history: jsonb('history').$type<EmailTemplateHistoryItem[]>().notNull().default([]),
    updatedBy: text('updated_by').notNull().default('system'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('email_templates_event_key_uidx').on(t.eventId, t.key)]
);

export const emailLogs = pgTable(
  'email_logs',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').references(() => events.id, { onDelete: 'set null' }),
    teamId: text('team_id'),
    templateKey: text('template_key').notNull(),
    to: jsonb('to').$type<string[]>().notNull(),
    subject: text('subject').notNull(),
    status: text('status').$type<'sent' | 'failed'>().notNull(),
    error: text('error'),
    messageId: text('message_id'),
    triggeredBy: jsonb('triggered_by')
      .$type<{ type: 'auto' | 'admin' | 'system'; id: string; name: string; senderEmail?: string }>()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('email_logs_event_created_idx').on(t.eventId, t.createdAt)]
);

export const certificates = pgTable(
  'certificates',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    certId: text('cert_id').notNull(),
    eventId: text('event_id').notNull(),
    teamRecordId: text('team_record_id').notNull(),
    teamCode: text('team_code').notNull(),
    teamName: text('team_name').notNull(),
    memberId: text('member_id').notNull(),
    memberName: text('member_name').notNull(),
    memberEmail: text('member_email').notNull(),
    track: text('track').notNull(),
    awardLabel: text('award_label'),
    verifyToken: text('verify_token').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    revoked: boolean('revoked').notNull().default(false),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedBy: jsonb('revoked_by').$type<{
      id: string;
      name: string;
      role: 'admin' | 'organizer';
    } | null>(),
    revokeReason: text('revoke_reason'),
    downloadCount: integer('download_count').notNull().default(0),
    firstDownloadedAt: timestamp('first_downloaded_at', { withTimezone: true }),
    lastDownloadedAt: timestamp('last_downloaded_at', { withTimezone: true }),
    emailStatus: text('email_status')
      .$type<'not_sent' | 'sending' | 'sent' | 'failed'>()
      .notNull()
      .default('not_sent'),
    emailClaimedAt: timestamp('email_claimed_at', { withTimezone: true }),
    emailSentAt: timestamp('email_sent_at', { withTimezone: true }),
    emailSendCount: integer('email_send_count').notNull().default(0),
    emailLastError: text('email_last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('certificates_cert_id_key').on(t.certId),
    foreignKey({
      name: 'certificates_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'certificates_team_record_id_fkey',
      columns: [t.teamRecordId],
      foreignColumns: [teams.id],
    }).onDelete('cascade'),
    index('certificates_event_idx').on(t.eventId),
    index('certificates_event_email_status_idx').on(t.eventId, t.emailStatus),
    uniqueIndex('certificates_event_team_email_uidx').on(
      t.eventId,
      t.teamRecordId,
      t.memberEmail
    ),
  ]
);

export const certificateAuditLogs = pgTable(
  'certificate_audit_logs',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    actorId: text('actor_id').notNull(),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').$type<'admin' | 'organizer'>().notNull(),
    action: text('action')
      .$type<
        | 'cert_config_updated'
        | 'cert_template_updated'
        | 'cert_emails_sent'
        | 'cert_revoked'
        | 'cert_reinstated'
        | 'cert_csv_exported'
      >()
      .notNull(),
    targetCertId: text('target_cert_id'),
    details: text('details').notNull().default(''),
    ip: text('ip').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'certificate_audit_logs_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    index('cert_audit_logs_event_created_idx').on(t.eventId, t.createdAt),
  ]
);

// ----------------- Better Auth Tables (Student OAuth & Durable Sessions) -----------------

export const user = pgTable(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('user_email_key').on(t.email)]
);

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id').notNull(),
  },
  (t) => [
    unique('session_token_key').on(t.token),
    foreignKey({
      name: 'session_user_id_fkey',
      columns: [t.userId],
      foreignColumns: [user.id],
    }).onDelete('cascade'),
    index('session_user_id_idx').on(t.userId),
  ]
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'account_user_id_fkey',
      columns: [t.userId],
      foreignColumns: [user.id],
    }).onDelete('cascade'),
    index('account_user_id_idx').on(t.userId),
  ]
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)]
);

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const rateLimit = pgTable(
  'rate_limit',
  {
    id: text('id').primaryKey(),
    key: text('key').notNull(),
    count: integer('count').notNull(),
    lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
  },
  (t) => [unique('rate_limit_key_key').on(t.key)]
);

export const eventReviews = pgTable(
  'event_reviews',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    participantName: text('participant_name').notNull(),
    participantEmail: text('participant_email').notNull(),
    teamId: text('team_id').notNull().default(''),
    teamName: text('team_name').notNull().default(''),
    college: text('college').notNull().default(''),
    track: text('track').notNull().default(''),
    overallRating: integer('overall_rating').notNull(),
    organizationRating: integer('organization_rating').notNull(),
    mentorshipRating: integer('mentorship_rating').notNull(),
    venueRating: integer('venue_rating').notNull(),
    highlights: text('highlights').notNull().default(''),
    improvements: text('improvements').notNull().default(''),
    feedback: text('feedback').notNull().default(''),
    displayFeedback: text('display_feedback'),
    allowPublic: boolean('allow_public').notNull().default(false),
    published: boolean('published').notNull().default(false),
    featured: boolean('featured').notNull().default(false),
    source: text('source').$type<'participant' | 'manual'>().notNull().default('participant'),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('event_reviews_event_email_key').on(t.eventId, t.participantEmail),
    foreignKey({
      name: 'event_reviews_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    index('event_reviews_event_created_idx').on(t.eventId, t.createdAt),
    index('event_reviews_event_public_idx').on(t.eventId, t.published, t.featured),
  ]
);

export const mailSenderState = pgTable('mail_sender_state', {
  senderEmail: text('sender_email').primaryKey(),
  broken: boolean('broken').notNull().default(false),
  cooldownUntil: timestamp('cooldown_until', { withTimezone: true }),
  lastError: text('last_error'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const googleFormSync = pgTable(
  'google_form_sync',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    teamId: text('team_id').notNull(),
    syncedAt: timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('google_form_sync_event_team_key').on(t.eventId, t.teamId),
    foreignKey({
      name: 'google_form_sync_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    index('google_form_sync_event_idx').on(t.eventId),
  ]
);

export const projectSubmissions = pgTable(
  'project_submissions',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    teamRecordId: text('team_record_id').notNull(),
    teamId: text('team_id').notNull(),
    projectTitle: text('project_title').notNull(),
    tagline: text('tagline').notNull().default(''),
    description: text('description').notNull().default(''),
    track: text('track').notNull(),
    repoUrl: text('repo_url').notNull().default(''),
    demoUrl: text('demo_url').notNull().default(''),
    videoUrl: text('video_url').notNull().default(''),
    deckUrl: text('deck_url').notNull().default(''),
    techStack: jsonb('tech_stack').$type<string[]>().notNull().default([]),
    submittedByEmail: text('submitted_by_email').notNull(),
    isFinal: boolean('is_final').notNull().default(false),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('project_submissions_event_team_key').on(t.eventId, t.teamRecordId),
    foreignKey({
      name: 'project_submissions_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'project_submissions_team_record_id_fkey',
      columns: [t.teamRecordId],
      foreignColumns: [teams.id],
    }).onDelete('cascade'),
    index('project_submissions_event_idx').on(t.eventId),
  ]
);

export const judges = pgTable(
  'judges',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    name: text('name').notNull(),
    email: text('email').notNull().default(''),
    organization: text('organization').notNull().default(''),
    assignedTracks: jsonb('assigned_tracks').$type<string[]>().notNull().default([]),
    tokenHash: text('token_hash'),
    passwordHash: text('password_hash'),
    status: text('status')
      .$type<'pending' | 'approved' | 'rejected' | 'suspended'>()
      .notNull()
      .default('approved'),
    organizerId: text('organizer_id'),
    failedAttempts: integer('failed_attempts').notNull().default(0),
    lockUntil: timestamp('lock_until', { withTimezone: true }),
    active: boolean('active').notNull().default(true),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('judges_token_hash_uidx')
      .on(t.tokenHash)
      .where(sql`${t.tokenHash} IS NOT NULL`),
    uniqueIndex('judges_event_email_uidx')
      .on(t.eventId, t.email)
      .where(sql`${t.email} <> ''`),
    uniqueIndex('judges_event_organizer_uidx')
      .on(t.eventId, t.organizerId)
      .where(sql`${t.organizerId} IS NOT NULL`),
    foreignKey({
      name: 'judges_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'judges_organizer_id_fkey',
      columns: [t.organizerId],
      foreignColumns: [organizers.id],
    }).onDelete('set null'),
    index('judges_event_idx').on(t.eventId),
  ]
);

export const judgeScores = pgTable(
  'judge_scores',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    judgeId: text('judge_id').notNull(),
    teamRecordId: text('team_record_id').notNull(),
    criteriaScores: jsonb('criteria_scores').$type<Record<string, number>>().notNull().default({}),
    weightedTotal: integer('weighted_total').notNull().default(0),
    remarks: text('remarks').notNull().default(''),
    isConflictOfInterest: boolean('is_conflict_of_interest').notNull().default(false),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('judge_scores_judge_team_key').on(t.judgeId, t.teamRecordId),
    foreignKey({
      name: 'judge_scores_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'judge_scores_judge_id_fkey',
      columns: [t.judgeId],
      foreignColumns: [judges.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'judge_scores_team_record_id_fkey',
      columns: [t.teamRecordId],
      foreignColumns: [teams.id],
    }).onDelete('cascade'),
    index('judge_scores_event_team_idx').on(t.eventId, t.teamRecordId),
  ]
);

export const distributionRedemptions = pgTable(
  'distribution_redemptions',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    teamRecordId: text('team_record_id').notNull(),
    checkpointKey: text('checkpoint_key').notNull(),
    redeemedCount: integer('redeemed_count').notNull().default(1),
    redeemedById: text('redeemed_by_id').notNull(),
    redeemedByName: text('redeemed_by_name').notNull(),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('distribution_redemptions_event_team_key').on(
      t.eventId,
      t.teamRecordId,
      t.checkpointKey
    ),
    foreignKey({
      name: 'distribution_redemptions_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'distribution_redemptions_team_record_id_fkey',
      columns: [t.teamRecordId],
      foreignColumns: [teams.id],
    }).onDelete('cascade'),
    index('distribution_redemptions_event_idx').on(t.eventId, t.checkpointKey),
  ]
);

export const helpTickets = pgTable(
  'help_tickets',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    teamRecordId: text('team_record_id').notNull(),
    teamId: text('team_id').notNull(),
    teamName: text('team_name').notNull(),
    tableNumber: text('table_number').notNull().default(''),
    category: text('category')
      .$type<'mentorship' | 'technical' | 'logistics' | 'power_wifi'>()
      .notNull(),
    description: text('description').notNull(),
    status: text('status')
      .$type<'open' | 'claimed' | 'resolved'>()
      .notNull()
      .default('open'),
    claimedById: text('claimed_by_id'),
    claimedByName: text('claimed_by_name'),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'help_tickets_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'help_tickets_team_record_id_fkey',
      columns: [t.teamRecordId],
      foreignColumns: [teams.id],
    }).onDelete('cascade'),
    index('help_tickets_event_status_idx').on(t.eventId, t.status),
  ]
);

export const waitlistEntries = pgTable(
  'waitlist_entries',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    teamName: text('team_name').notNull(),
    track: text('track').notNull(),
    leaderName: text('leader_name').notNull(),
    leaderEmail: text('leader_email').notNull(),
    leaderPhone: text('leader_phone').notNull(),
    college: text('college').notNull(),
    memberCount: integer('member_count').notNull().default(2),
    googleId: text('google_id').notNull(),
    status: text('status')
      .$type<'waiting' | 'invited' | 'converted' | 'expired'>()
      .notNull()
      .default('waiting'),
    inviteTokenHash: text('invite_token_hash'),
    inviteExpiresAt: timestamp('invite_expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('waitlist_entries_event_email_key').on(t.eventId, t.leaderEmail),
    foreignKey({
      name: 'waitlist_entries_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    index('waitlist_entries_event_status_idx').on(t.eventId, t.status),
  ]
);

export const teammatePosts = pgTable(
  'teammate_posts',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    googleId: text('google_id').notNull(),
    authorName: text('author_name').notNull(),
    authorEmail: text('author_email').notNull(),
    college: text('college').notNull(),
    roleType: text('role_type')
      .$type<'looking_for_team' | 'looking_for_member'>()
      .notNull(),
    teamName: text('team_name').notNull().default(''),
    preferredTrack: text('preferred_track').notNull().default(''),
    skills: jsonb('skills').$type<string[]>().notNull().default([]),
    bio: text('bio').notNull(),
    contactInfo: text('contact_info').notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('teammate_posts_event_email_key').on(t.eventId, t.authorEmail),
    foreignKey({
      name: 'teammate_posts_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    index('teammate_posts_event_active_idx').on(t.eventId, t.active),
  ]
);

export const projectVotes = pgTable(
  'project_votes',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    eventId: text('event_id').notNull(),
    submissionId: text('submission_id').notNull(),
    teamRecordId: text('team_record_id').notNull(),
    voterEmail: text('voter_email').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('project_votes_event_voter_key').on(t.eventId, t.voterEmail),
    foreignKey({
      name: 'project_votes_event_id_fkey',
      columns: [t.eventId],
      foreignColumns: [events.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'project_votes_submission_id_fkey',
      columns: [t.submissionId],
      foreignColumns: [projectSubmissions.id],
    }).onDelete('cascade'),
    index('project_votes_event_submission_idx').on(t.eventId, t.submissionId),
  ]
);
