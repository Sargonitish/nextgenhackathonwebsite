import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export interface ICoordinator {
  _id?: Types.ObjectId | string;
  name: string;
  role: string;
  type: 'faculty' | 'student';
  photoUrl?: string;
  phone?: string;
  email?: string;
  linkedin?: string;
  order: number;
}

export interface ITrack {
  _id?: Types.ObjectId | string;
  title: string;
  description: string;
  detailedDescription?: string;
  problemStatements?: string;
  deliverables?: string;
  judgingCriteria?: string;
  prizeNote?: string;
  resources?: string;
  icon: string;
  order: number;
}

export interface IScheduleItem {
  _id?: Types.ObjectId | string;
  day: string;
  time: string;
  title: string;
  description: string;
  order: number;
}

export interface IPrize {
  _id?: Types.ObjectId | string;
  position: string;
  title: string;
  amount: string;
  perks?: string;
  order: number;
}

export interface ISponsor {
  _id?: Types.ObjectId | string;
  name: string;
  logoUrl: string;
  website?: string;
  tier: string;
  order: number;
}

export interface IGalleryItem {
  _id?: Types.ObjectId | string;
  imageUrl: string;
  caption?: string;
  order: number;
}

export interface IFaqItem {
  _id?: Types.ObjectId | string;
  question: string;
  answer: string;
  order: number;
}

export interface IEvent extends Document {
  name: string;
  slug: string;
  isActive: boolean;
  isArchived: boolean;
  teamIdPrefix: string;
  branding: {
    logoUrl?: string;
    faviconUrl?: string;
    primaryColor: string;
    accentColor: string;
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
  };
  content: {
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
  };
  timer: {
    scheduledStart: Date | null;
    durationMs: number;
    status: 'not_started' | 'running' | 'paused' | 'ended';
    startedAt: Date | null;
    pausedAt: Date | null;
    totalPausedMs: number;
  };
  settings: {
    registrationOpen: boolean;
    registrationDeadline: Date | null;
    maxTeams: number | null;
    minTeamSize: number;
    maxTeamSize: number;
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
  };
  emailSettings?: {
    enabled: boolean;
    confirmationMode: 'auto' | 'manual';
    recipients: 'leader' | 'all_members';
    senderName: string;
    replyTo: string | null;
    dailyLimit: number;
    eventDateText?: string;
  };
  bulkEmailJob?: {
    running: boolean;
    startedBy: string | null;
    startedAt: Date | null;
  };
  coordinators: ICoordinator[];
  tracks: ITrack[];
  schedule: IScheduleItem[];
  prizes: IPrize[];
  sponsors: ISponsor[];
  gallery: IGalleryItem[];
  faqs: IFaqItem[];
  createdAt: Date;
  updatedAt: Date;
}

const CoordinatorSchema = new Schema<ICoordinator>({
  name: { type: String, required: true },
  role: { type: String, required: true },
  type: { type: String, enum: ['faculty', 'student'], required: true },
  photoUrl: { type: String },
  phone: { type: String },
  email: { type: String },
  linkedin: { type: String },
  order: { type: Number, default: 0 },
});

const TrackSchema = new Schema<ITrack>({
  title: { type: String, required: true },
  description: { type: String, required: true },
  detailedDescription: { type: String, default: '' },
  problemStatements: { type: String, default: '' },
  deliverables: { type: String, default: '' },
  judgingCriteria: { type: String, default: '' },
  prizeNote: { type: String, default: '' },
  resources: { type: String, default: '' },
  icon: { type: String, required: true, default: 'Code' },
  order: { type: Number, default: 0 },
});

const ScheduleSchema = new Schema<IScheduleItem>({
  day: { type: String, required: true },
  time: { type: String, required: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  order: { type: Number, default: 0 },
});

const PrizeSchema = new Schema<IPrize>({
  position: { type: String, required: true },
  title: { type: String, required: true },
  amount: { type: String, required: true },
  perks: { type: String, default: '' },
  order: { type: Number, default: 0 },
});

const SponsorSchema = new Schema<ISponsor>({
  name: { type: String, required: true },
  logoUrl: { type: String, required: true },
  website: { type: String },
  tier: { type: String, default: 'General' },
  order: { type: Number, default: 0 },
});

const GallerySchema = new Schema<IGalleryItem>({
  imageUrl: { type: String, required: true },
  caption: { type: String },
  order: { type: Number, default: 0 },
});

const FaqSchema = new Schema<IFaqItem>({
  question: { type: String, required: true },
  answer: { type: String, required: true },
  order: { type: Number, default: 0 },
});

const EventSchema = new Schema<IEvent>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    isActive: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
    teamIdPrefix: { type: String, required: true, uppercase: true, default: 'HACKX' },
    branding: {
      logoUrl: { type: String },
      faviconUrl: { type: String },
      primaryColor: { type: String, default: '#00ff9d' },
      accentColor: { type: String, default: '#7c3aed' },
      sections: {
        hero: { type: Boolean, default: true },
        about: { type: Boolean, default: true },
        tracks: { type: Boolean, default: true },
        schedule: { type: Boolean, default: true },
        prizes: { type: Boolean, default: true },
        rules: { type: Boolean, default: true },
        coordinators: { type: Boolean, default: true },
        organizers: { type: Boolean, default: true },
        sponsors: { type: Boolean, default: true },
        gallery: { type: Boolean, default: true },
        faq: { type: Boolean, default: true },
        venue: { type: Boolean, default: true },
        contact: { type: Boolean, default: true },
      },
    },
    content: {
      heroTitle: { type: String, default: 'HACKX 2026' },
      heroTagline: { type: String, default: '24 Hours of Code, Innovation & Building' },
      typingWords: { type: [String], default: ['Build', 'Innovate', 'Disrupt', 'Ship'] },
      aboutTitle: { type: String, default: 'About HackX' },
      aboutText: { type: String, default: 'HackX is the premier 24-hour inter-college hackathon bringing together sharp developers and designers.' },
      durationLabel: { type: String, default: '24 Hours' },
      scheduleTitle: { type: String, default: '24-Hour Schedule' },
      scheduleSubtitle: {
        type: String,
        default: 'From check-in breakfast and architecture mentorship to midnight pizza and live jury demos.',
      },
      rulesText: { type: String, default: '### General Rules\n- Teams must consist of 2 to 4 members.\n- All code must be written during the 24 hours of the hackathon.' },
      venueName: { type: String, default: 'Campus Auditorium, Tech Campus' },
      venueAddress: { type: String, default: 'College Road, Tech City, India' },
      mapEmbedUrl: { type: String, default: '' },
      contactEmail: { type: String, default: 'hackathon@college.edu' },
      contactPhone: { type: String, default: '+91 9876543210' },
      madeBy: { type: String, default: 'Made by students for builders worldwide' },
      builtBy: {
        name: { type: String, default: 'NITISH S' },
        role: { type: String, default: 'Designed & built by' },
        portfolioUrl: { type: String, default: 'http://nitishportfolio.xo.je/' },
        githubUrl: { type: String, default: 'https://github.com/Sargonitish' },
        linkedinUrl: {
          type: String,
          default: 'https://www.linkedin.com/in/nitish-ping-perfect',
        },
        show: { type: Boolean, default: true },
      },
      socials: {
        instagram: { type: String, default: '' },
        linkedin: { type: String, default: '' },
        twitter: { type: String, default: '' },
        website: { type: String, default: '' },
        whatsapp: { type: String, default: '' },
      },
    },
    timer: {
      scheduledStart: { type: Date, default: null },
      durationMs: { type: Number, default: 86400000 },
      status: {
        type: String,
        enum: ['not_started', 'running', 'paused', 'ended'],
        default: 'not_started',
      },
      startedAt: { type: Date, default: null },
      pausedAt: { type: Date, default: null },
      totalPausedMs: { type: Number, default: 0 },
    },
    settings: {
      registrationOpen: { type: Boolean, default: true },
      registrationDeadline: { type: Date, default: null },
      maxTeams: { type: Number, default: null },
      minTeamSize: { type: Number, default: 2 },
      maxTeamSize: { type: Number, default: 4 },
      organizerSignupOpen: { type: Boolean, default: true },
      organizerSignupCode: { type: String, default: null },
      payment: {
        isPaid: { type: Boolean, default: false },
        amount: { type: Number, default: 0 },
        feeMode: {
          type: String,
          enum: ['per_team', 'per_member'],
          default: 'per_team',
        },
        upiId: { type: String, default: '' },
        upiQrUrl: { type: String, default: '' },
        instructions: { type: String, default: '' },
      },
    },
    emailSettings: {
      enabled: { type: Boolean, default: false },
      confirmationMode: {
        type: String,
        enum: ['auto', 'manual'],
        default: 'manual',
      },
      recipients: {
        type: String,
        enum: ['leader', 'all_members'],
        default: 'leader',
      },
      senderName: { type: String, default: 'HACKX 2026 Team' },
      replyTo: { type: String, default: null },
      dailyLimit: { type: Number, default: 450 },
      eventDateText: { type: String, default: '' },
    },
    bulkEmailJob: {
      running: { type: Boolean, default: false },
      startedBy: { type: String, default: null },
      startedAt: { type: Date, default: null },
    },
    coordinators: [CoordinatorSchema],
    tracks: [TrackSchema],
    schedule: [ScheduleSchema],
    prizes: [PrizeSchema],
    sponsors: [SponsorSchema],
    gallery: [GallerySchema],
    faqs: [FaqSchema],
  },
  {
    timestamps: true,
  }
);

export const Event: Model<IEvent> =
  mongoose.models.Event || mongoose.model<IEvent>('Event', EventSchema);

export default Event;
