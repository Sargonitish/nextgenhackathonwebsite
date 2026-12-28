import { z } from 'zod';

// ================= Admin Validation Schemas =================

export const adminSetupSchema = z.object({
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username must be at most 30 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character'),
  code: z
    .string()
    .length(6, 'TOTP code must be exactly 6 digits')
    .regex(/^\d{6}$/, 'TOTP code must contain digits only'),
});

export const adminLoginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

export const verifyTotpSchema = z.object({
  code: z
    .string()
    .length(6, 'Authentication code must be 6 digits')
    .regex(/^\d{6}$/, 'Code must contain digits only'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(10, 'New password must be at least 10 characters')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain a special character'),
  code: z
    .string()
    .length(6, 'TOTP code must be 6 digits')
    .regex(/^\d{6}$/, 'Code must contain digits only'),
});

// ================= Organizer Validation Schemas =================

export const organizerSignupSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters'),
    email: z.string().trim().email('Please enter a valid email address'),
    phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian phone number'),
    college: z.string().trim().min(2, 'College name is required'),
    department: z.string().trim().min(2, 'Department is required'),
    yearOrDesignation: z.string().trim().min(1, 'Year or designation is required'),
    type: z.enum(['faculty', 'student']),
    duty: z.enum(['registration_desk', 'tech_support', 'hospitality', 'logistics', 'finance_verification', 'other']),
    note: z.string().optional(),
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters')
      .max(30, 'Username must be at most 30 characters')
      .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().optional(),
    signupCode: z.string().optional(),
    hpField: z.string().max(0, 'Spam detected').optional(), // honeypot
  })
  .refine((data) => data.confirmPassword === undefined || data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const organizerLoginSchema = z.object({
  usernameOrEmail: z.string().min(1, 'Username or email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const organizerChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(10, 'New password must be at least 10 characters')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain a special character'),
});

export const organizerPermissionsSchema = z.object({
  checkin: z.boolean(),
  viewTeams: z.boolean(),
  viewContacts: z.boolean(),
  managePayments: z.boolean().optional().default(false),
  manageCertificates: z.boolean().optional().default(false),
  judgeProjects: z.boolean().optional().default(false),
});

export const organizerDecisionSchema = z.object({
  action: z.enum(['approve', 'reject', 'suspend', 'reactivate', 'reset-password']),
  duty: z
    .enum(['registration_desk', 'tech_support', 'hospitality', 'logistics', 'finance_verification', 'other'])
    .optional(),
  permissions: z
    .object({
      checkin: z.boolean(),
      viewTeams: z.boolean(),
      viewContacts: z.boolean(),
      managePayments: z.boolean().optional(),
      manageCertificates: z.boolean().optional(),
      judgeProjects: z.boolean().optional(),
    })
    .optional(),
  showOnWebsite: z.boolean().optional(),
  reason: z.string().optional(),
});

// ================= Team Registration Validation Schemas =================

export const teamMemberSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  email: z.string().trim().email('Please enter a valid email address'),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Must be a valid 10-digit mobile number'),
  college: z.string().trim().min(2, 'College name is required'),
  department: z.string().trim().min(2, 'Department is required'),
  year: z.union([
    z.string().trim().min(1, 'Year is required'),
    z.number().refine((val) => Number.isFinite(val) && val > 0, 'Year is required'),
  ]),
  registerNumber: z.string().trim().min(1, 'College Register / Roll Number is required').max(40, 'Register number is too long'),
});

export const teamRegistrationSchema = z
  .object({
    teamName: z
      .string()
      .trim()
      .min(3, 'Team name must be at least 3 characters')
      .max(50, 'Team name cannot exceed 50 characters'),
    track: z.string().trim().min(1, 'Please select an innovation track'),
    members: z
      .array(teamMemberSchema)
      .min(1, 'A team must have at least 1 member')
      .max(10, 'A team can have at most 10 members'),
    agreeRules: z.literal(true, {
      message: 'You must agree to the hackathon rules and code of conduct',
    }),
    honeypot: z.string().max(0, 'Spam detected').optional(),
    googleToken: z.string().optional(),
    leaderGoogleId: z.string().optional(),
    isGoogleVerified: z.boolean().optional(),
    googleAvatar: z.string().optional(),
    paymentRef: z.string().optional(),
    paymentScreenshotId: z.string().optional(),
  })
  .refine(
    (data) => {
      const emails = data.members.map((m) => m.email.toLowerCase().trim());
      return new Set(emails).size === emails.length;
    },
    {
      message: 'Duplicate email addresses are not allowed within the same team',
      path: ['members'],
    }
  );

export const resubmitPaymentSchema = z.object({
  teamId: z.string().trim().min(1, 'Team ID is required'),
  googleToken: z.string().optional(),
  paymentRef: z.string().trim().min(8, 'UTR / Transaction ID must be 8-24 alphanumeric characters'),
  paymentScreenshotId: z.string().trim().min(1, 'Payment screenshot is required'),
});

// ================= Event & Timer Schemas =================

export const timerActionSchema = z.object({
  eventId: z.string().min(1, 'Event ID is required'),
  action: z.enum(['start', 'pause', 'resume', 'extend', 'end', 'reset', 'schedule']),
  value: z.number().optional(), // milliseconds to extend or schedule
  scheduledStart: z.string().optional(), // ISO string for scheduling
});

// ================= Event Admin Section Schemas =================

export const resultEntrySchema = z.object({
  rank: z.string().trim().min(1, 'Rank is required').max(60),
  award: z.string().trim().min(1, 'Award title is required').max(120),
  teamName: z.string().trim().min(1, 'Team name is required').max(120),
  projectTitle: z.string().trim().max(160).optional(),
  track: z.string().trim().max(120).optional(),
  college: z.string().trim().max(160).optional(),
  prize: z.string().trim().max(120).optional(),
});

export const resultsSectionSchema = z.object({
  published: z.boolean(),
  heading: z.string().trim().min(1, 'Results heading is required').max(160),
  note: z.string().trim().max(1000).optional(),
  entries: z.array(resultEntrySchema).max(100, 'At most 100 result entries are allowed'),
});

export const settingsSectionSchema = z
  .object({
    registrationOpen: z.boolean(),
    registrationDeadline: z.string().nullable().optional(),
    maxTeams: z.number().int().min(1, 'Max teams must be at least 1').nullable().optional(),
    minTeamSize: z.number().int().min(1, 'Minimum team size must be at least 1').max(10),
    maxTeamSize: z.number().int().min(1).max(10, 'Maximum team size cannot exceed 10'),
    organizerSignupOpen: z.boolean().optional().default(true),
    organizerSignupCode: z.string().max(100).nullable().optional(),
    allowRosterEdits: z.boolean().optional().default(true),
    payment: z
      .object({
        isPaid: z.boolean(),
        amount: z
          .number()
          .int('Payment amount must be a whole number')
          .min(0, 'Payment amount cannot be negative'),
        feeMode: z.enum(['per_team', 'per_member']),
        upiId: z.string().max(120).optional(),
        upiQrUrl: z.string().max(500).optional(),
        instructions: z.string().max(500).optional(),
      })
      .optional(),
  })
  .refine((data) => data.minTeamSize <= data.maxTeamSize, {
    message: 'Minimum team size cannot exceed maximum team size',
    path: ['minTeamSize'],
  })
  .refine(
    (data) =>
      !data.payment?.isPaid ||
      (data.payment.amount > 0 &&
        Boolean(data.payment.upiId?.trim()) &&
        Boolean(data.payment.upiQrUrl?.trim())),
    {
      message: 'Paid mode requires Fee Amount > 0, a valid UPI ID, and a UPI QR image.',
      path: ['payment'],
    }
  );

export const trackItemSchema = z
  .object({
    _id: z.string().optional(),
    title: z.string().trim().min(1, 'Track title is required').max(120),
    description: z.string().trim().min(1, 'Track description is required').max(600),
    detailedDescription: z.string().trim().max(4000).optional(),
    problemStatements: z.string().trim().max(4000).optional(),
    deliverables: z.string().trim().max(2000).optional(),
    judgingCriteria: z.string().trim().max(2000).optional(),
    prizeNote: z.string().trim().max(200).optional(),
    resources: z.string().trim().max(2000).optional(),
    maxTeams: z
      .union([z.number().int().min(1, 'Track capacity must be at least 1'), z.null()])
      .optional(),
    icon: z.string().trim().min(1, 'Track icon is required').max(60),
    order: z.number().int().min(0).optional().default(0),
  })
  .passthrough();

export const tracksSectionSchema = z.array(trackItemSchema).max(50);

export const scheduleItemSchema = z
  .object({
    _id: z.string().optional(),
    day: z.string().trim().min(1, 'Day is required').max(60),
    time: z.string().trim().min(1, 'Time is required').max(80),
    title: z.string().trim().min(1, 'Activity title is required').max(160),
    description: z.string().trim().max(1000).optional().default(''),
    order: z.number().int().min(0).optional().default(0),
  })
  .passthrough();

export const scheduleSectionSchema = z.array(scheduleItemSchema).max(100);

export const prizeItemSchema = z
  .object({
    _id: z.string().optional(),
    position: z.string().trim().min(1, 'Position is required').max(60),
    title: z.string().trim().min(1, 'Prize title is required').max(120),
    amount: z.string().trim().min(1, 'Amount is required').max(80),
    perks: z.string().trim().max(600).optional(),
    order: z.number().int().min(0).optional().default(0),
  })
  .passthrough();

export const prizesSectionSchema = z.array(prizeItemSchema).max(50);

export const sponsorItemSchema = z
  .object({
    _id: z.string().optional(),
    name: z.string().trim().min(1, 'Sponsor name is required').max(120),
    logoUrl: z.string().trim().min(1, 'Sponsor logo is required').max(1000),
    website: z.string().trim().max(500).optional(),
    tier: z.string().trim().min(1, 'Sponsor tier is required').max(80),
    order: z.number().int().min(0).optional().default(0),
  })
  .passthrough();

export const sponsorsSectionSchema = z.array(sponsorItemSchema).max(100);

export const galleryItemSchema = z
  .object({
    _id: z.string().optional(),
    imageUrl: z.string().trim().min(1, 'Gallery image URL is required').max(1000),
    caption: z.string().trim().max(300).optional(),
    order: z.number().int().min(0).optional().default(0),
  })
  .passthrough();

export const gallerySectionSchema = z.array(galleryItemSchema).max(100);

export const faqItemSchema = z
  .object({
    _id: z.string().optional(),
    question: z.string().trim().min(1, 'Question is required').max(300),
    answer: z.string().trim().min(1, 'Answer is required').max(2000),
    order: z.number().int().min(0).optional().default(0),
  })
  .passthrough();

export const faqsSectionSchema = z.array(faqItemSchema).max(100);

export const coordinatorItemSchema = z
  .object({
    _id: z.string().optional(),
    name: z.string().trim().min(1, 'Coordinator name is required').max(120),
    role: z.string().trim().min(1, 'Coordinator role is required').max(120),
    type: z.enum(['faculty', 'student']),
    photoUrl: z.string().trim().max(1000).optional(),
    phone: z.string().trim().max(40).optional(),
    email: z
      .string()
      .trim()
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid coordinator email address')
      .optional(),
    linkedin: z.string().trim().max(500).optional(),
    order: z.number().int().min(0).optional().default(0),
  })
  .passthrough();

export const coordinatorsSectionSchema = z.array(coordinatorItemSchema).max(100);

export const EVENT_LIST_SECTION_SCHEMAS = {
  tracks: tracksSectionSchema,
  schedule: scheduleSectionSchema,
  prizes: prizesSectionSchema,
  sponsors: sponsorsSectionSchema,
  gallery: gallerySectionSchema,
  faqs: faqsSectionSchema,
  coordinators: coordinatorsSectionSchema,
} as const;
