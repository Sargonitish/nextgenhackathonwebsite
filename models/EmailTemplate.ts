import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export type EmailTemplateKey = 'confirmation' | 'reminder' | 'waitlist' | 'update' | 'custom';

export interface IEmailTemplateSections {
  members: boolean;
  track: boolean;
  venue: boolean;
  date: boolean;
  qr: boolean;
  ticketLink: boolean;
  rulesNote: boolean;
}

export interface IEmailTemplateHistoryItem {
  subject: string;
  heading: string;
  bodyMarkdown: string;
  footerText: string;
  savedAt: Date;
  savedBy: string;
}

export interface IEmailTemplate extends Document {
  eventId: Types.ObjectId;
  key: EmailTemplateKey;
  name: string;
  subject: string;
  heading: string;
  bodyMarkdown: string;
  footerText: string;
  bannerImageUrl: string | null;
  sections: IEmailTemplateSections;
  rulesNoteMarkdown: string;
  version: number;
  history: IEmailTemplateHistoryItem[];
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const HistorySchema = new Schema<IEmailTemplateHistoryItem>(
  {
    subject: { type: String, required: true },
    heading: { type: String, required: true },
    bodyMarkdown: { type: String, required: true },
    footerText: { type: String, default: '' },
    savedAt: { type: Date, default: Date.now },
    savedBy: { type: String, default: 'admin' },
  },
  { _id: false }
);

const EmailTemplateSchema = new Schema<IEmailTemplate>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    key: {
      type: String,
      enum: ['confirmation', 'reminder', 'waitlist', 'update', 'custom'],
      required: true,
    },
    name: { type: String, required: true },
    subject: { type: String, required: true },
    heading: { type: String, required: true },
    bodyMarkdown: { type: String, required: true },
    footerText: { type: String, default: '' },
    bannerImageUrl: { type: String, default: null },
    sections: {
      members: { type: Boolean, default: true },
      track: { type: Boolean, default: true },
      venue: { type: Boolean, default: true },
      date: { type: Boolean, default: true },
      qr: { type: Boolean, default: true },
      ticketLink: { type: Boolean, default: true },
      rulesNote: { type: Boolean, default: true },
    },
    rulesNoteMarkdown: { type: String, default: '' },
    version: { type: Number, default: 1 },
    history: { type: [HistorySchema], default: [] },
    updatedBy: { type: String, default: 'system' },
  },
  { timestamps: true }
);

EmailTemplateSchema.index({ eventId: 1, key: 1 }, { unique: true });

export const EmailTemplate: Model<IEmailTemplate> =
  mongoose.models.EmailTemplate ||
  mongoose.model<IEmailTemplate>('EmailTemplate', EmailTemplateSchema);

export interface DefaultTemplateSeed {
  key: EmailTemplateKey;
  name: string;
  subject: string;
  heading: string;
  bodyMarkdown: string;
  footerText: string;
  rulesNoteMarkdown: string;
  sections: IEmailTemplateSections;
}

export const DEFAULT_EMAIL_TEMPLATES: Record<EmailTemplateKey, DefaultTemplateSeed> = {
  confirmation: {
    key: 'confirmation',
    name: 'Registration Confirmation & QR Ticket',
    subject: '[{{eventName}}] Registration Confirmed: {{teamName}} ({{teamId}})',
    heading: 'Your Team Is Confirmed for {{eventName}}',
    bodyMarkdown:
      'Hi {{memberName}},\n\nYour team **{{teamName}}** (`{{teamId}}`) is officially registered for **{{eventName}}**.\n\nKeep your QR ticket below handy at the check-in desk on event morning.',
    footerText: 'Questions? Reply directly to this email.',
    rulesNoteMarkdown:
      '- Bring your college ID card along with this QR pass.\n- All code and prototypes must be built during the 24-hour sprint.',
    sections: {
      members: true,
      track: true,
      venue: true,
      date: true,
      qr: true,
      ticketLink: true,
      rulesNote: true,
    },
  },
  reminder: {
    key: 'reminder',
    name: 'Event Day Reminder',
    subject: '[{{eventName}}] Reminder: Doors Open Soon for {{teamName}}',
    heading: 'Get Ready for {{eventName}}!',
    bodyMarkdown:
      'Hi {{memberName}},\n\nWe are excited to welcome **{{teamName}}** (`{{teamId}}`) to **{{eventName}}**.\n\nPlease arrive early for check-in, breakfast, and badge pickup.',
    footerText: 'See you at the arena!',
    rulesNoteMarkdown: '- Carry your laptops, chargers, and college IDs.',
    sections: {
      members: true,
      track: true,
      venue: true,
      date: true,
      qr: true,
      ticketLink: true,
      rulesNote: true,
    },
  },
  waitlist: {
    key: 'waitlist',
    name: 'Waitlist / Status Update',
    subject: '[{{eventName}}] Registration Status Update for {{teamName}}',
    heading: 'Waitlist Update — {{teamName}}',
    bodyMarkdown:
      'Hi {{memberName}},\n\nThank you for registering **{{teamName}}** (`{{teamId}}`) for **{{eventName}}**.\n\nYour team is currently on our priority waitlist. We will notify you immediately if a slot opens up.',
    footerText: 'Thank you for your patience.',
    rulesNoteMarkdown: '',
    sections: {
      members: true,
      track: true,
      venue: true,
      date: true,
      qr: false,
      ticketLink: true,
      rulesNote: false,
    },
  },
  update: {
    key: 'update',
    name: 'Important Event Update',
    subject: '[{{eventName}}] Important Update for {{teamName}}',
    heading: 'Important Announcement — {{eventName}}',
    bodyMarkdown:
      'Hi {{memberName}},\n\nHere is an important update regarding **{{eventName}}** for team **{{teamName}}** (`{{teamId}}`).\n\nPlease review the schedule and venue details below.',
    footerText: 'Stay tuned for live updates at the venue.',
    rulesNoteMarkdown: '',
    sections: {
      members: false,
      track: true,
      venue: true,
      date: true,
      qr: false,
      ticketLink: true,
      rulesNote: false,
    },
  },
  custom: {
    key: 'custom',
    name: 'Custom Broadcast',
    subject: '[{{eventName}}] Message for {{teamName}}',
    heading: 'Hello from {{eventName}}',
    bodyMarkdown:
      'Hi {{memberName}},\n\nWrite your custom announcement here for **{{teamName}}** (`{{teamId}}`).',
    footerText: '',
    rulesNoteMarkdown: '',
    sections: {
      members: false,
      track: true,
      venue: false,
      date: false,
      qr: false,
      ticketLink: true,
      rulesNote: false,
    },
  },
};

export async function ensureDefaultTemplates(eventId: Types.ObjectId | string) {
  const keys = Object.keys(DEFAULT_EMAIL_TEMPLATES) as EmailTemplateKey[];
  for (const key of keys) {
    const def = DEFAULT_EMAIL_TEMPLATES[key];
    await EmailTemplate.updateOne(
      { eventId, key },
      {
        $setOnInsert: {
          eventId,
          key: def.key,
          name: def.name,
          subject: def.subject,
          heading: def.heading,
          bodyMarkdown: def.bodyMarkdown,
          footerText: def.footerText,
          bannerImageUrl: null,
          sections: def.sections,
          rulesNoteMarkdown: def.rulesNoteMarkdown,
          version: 1,
          history: [],
          updatedBy: 'system',
        },
      },
      { upsert: true }
    );
  }
}

export default EmailTemplate;
