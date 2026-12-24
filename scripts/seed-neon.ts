import fs from 'node:fs';
import path from 'node:path';
import { eq, ne } from 'drizzle-orm';
import { db, announcements, events } from '../db';
import { ensureDefaultTemplates } from '../lib/dbHelpers';
import { DEFAULT_CERTIFICATE_CONFIG } from '../lib/certificate';

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf-8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim().replace(/^["'](.*)["']$/, '$1');
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.resolve(process.cwd(), '.env.local'));
loadEnvFile(path.resolve(process.cwd(), '.env'));

async function seed() {
  console.log('Seeding HackX 2026 showcase edition into Neon Postgres...');

  const eventValues = {
    name: 'HackX 2026',
    slug: 'hackx-2026',
    isActive: true,
    isArchived: false,
    teamIdPrefix: 'HACKX',
    branding: {
      logoUrl: '',
      faviconUrl: '',
      primaryColor: '#EA580C',
      accentColor: '#F5F5F7',
      sections: {
        hero: true,
        about: true,
        tracks: true,
        schedule: true,
        prizes: true,
        rules: true,
        coordinators: true,
        organizers: true,
        sponsors: true,
        gallery: true,
        faq: true,
        venue: true,
        contact: true,
      },
    },
    content: {
      heroTitle: 'HACKX 2026',
      heroTagline: '24 Hours of Code, Innovation & Midnight Building',
      typingWords: [
        'Build Autonomous Agents',
        'Disrupt Real-World Systems',
        'Win INR 1,20,000+ Prizes',
        'Ship Production Code',
      ],
      aboutTitle: 'Ignite The Spark of Creation',
      aboutText:
        'HackX is our premier 24-hour inter-college hackathon bringing together visionary coders, designers, and hardware tinkerers.',
      durationLabel: '24 Hours',
      scheduleTitle: '24-Hour Schedule',
      scheduleSubtitle: 'From check-in and architecture mentorship to midnight demos.',
      rulesText:
        '### Hackathon Rules & Guidelines\n\n- **Team Formation:** Teams must have 2 to 4 members.\n- **Fresh Work:** All code must be built during the hackathon.\n- **QR Check-in:** Team leader must present the official registration QR code upon arrival.',
      venueName: 'TAGORE ENGINEERING COLLEGE - 1ST FLOOR AUDITORIUM',
      venueAddress: 'Rathinamangalam, Kelambakkam - Vandalur Rd, Chennai, Tamil Nadu 600127',
      mapEmbedUrl: '',
      contactEmail: 'marvelzhack@gmail.com',
      contactPhone: '+91 6369393673',
      madeBy: 'Made by students for builders worldwide',
      results: {
        published: true,
        heading: 'HackX 2026 Official Results',
        note: 'Evaluated by industry jury on technical depth, live demo reliability, and real-world impact.',
        entries: [
          {
            rank: '1st Place',
            award: 'Grand Winner',
            teamName: 'VectorForge',
            projectTitle: 'Campus Grid Fault Predictor',
            track: 'Autonomous AI & Intelligent Agents',
            college: 'Tagore Engineering College',
            prize: 'INR 60,000',
          },
          {
            rank: '2nd Place',
            award: 'First Runner Up',
            teamName: 'LedgerPulse',
            projectTitle: 'Zero-Fraud UPI Escrow Guard',
            track: 'FinTech & Digital Trust',
            college: 'SSN College of Engineering',
            prize: 'INR 40,000',
          },
          {
            rank: '3rd Place',
            award: 'Second Runner Up',
            teamName: 'GreenRoute',
            projectTitle: 'Smart Shuttle Telemetry Mesh',
            track: 'Open Innovation',
            college: 'MIT Anna University',
            prize: 'INR 20,000',
          },
        ],
      },
      builtBy: {
        name: 'NITISH S',
        role: 'Designed & built by',
        portfolioUrl: 'http://nitishportfolio.xo.je/',
        githubUrl: 'https://github.com/Sargonitish',
        linkedinUrl: 'https://www.linkedin.com/in/nitish-ping-perfect',
        show: true,
      },
      socials: {
        instagram: '',
        linkedin: '',
        twitter: '',
        website: '',
        whatsapp: '',
      },
    },
    timer: {
      scheduledStart: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      durationMs: 86400000,
      status: 'not_started' as const,
      startedAt: null,
      pausedAt: null,
      totalPausedMs: 0,
    },
    settings: {
      registrationOpen: true,
      registrationDeadline: null,
      maxTeams: 150,
      minTeamSize: 2,
      maxTeamSize: 4,
      organizerSignupOpen: true,
      organizerSignupCode: null,
      payment: {
        isPaid: false,
        amount: 0,
        feeMode: 'per_team' as const,
        upiId: '',
        upiQrUrl: '',
        instructions: '',
      },
    },
    emailSettings: {
      enabled: false,
      confirmationMode: 'manual' as const,
      recipients: 'leader' as const,
      senderName: 'HACKX 2026 Team',
      replyTo: null,
      dailyLimit: 450,
      eventDateText: '',
    },
    bulkEmailJob: {
      running: false,
      startedBy: null,
      startedAt: null,
    },
    coordinators: [
      {
        name: 'Dr. K. Ramesh',
        role: 'Faculty Convener, CSE',
        type: 'faculty' as const,
        email: 'marvelzhack@gmail.com',
        order: 1,
      },
      {
        name: 'Nitish S',
        role: 'Student Lead Coordinator',
        type: 'student' as const,
        phone: '+91 6369393673',
        email: 'marvelzhack@gmail.com',
        order: 2,
      },
    ],
    tracks: [
      {
        title: 'Autonomous AI & Intelligent Agents',
        description: 'Build reliable tool-using agents and multi-step workflows.',
        detailedDescription:
          'Design autonomous systems capable of reasoning, tool invocation, and verifiable output generation.',
        problemStatements:
          'Automated campus academic advisor\nCI/CD failure triage and patch assistant',
        deliverables: 'Live working demo\nPublic GitHub repository\nArchitecture diagram',
        judgingCriteria: 'Technical depth (35%)\nReliability (35%)\nDemo clarity (30%)',
        prizeNote: 'Track Winner Bounty: INR 25,000 + Cloud Credits',
        maxTeams: 50,
        icon: 'Bot',
        order: 1,
      },
      {
        title: 'FinTech & Digital Trust',
        description: 'Payments, fraud prevention, and transparent college commerce.',
        detailedDescription:
          'Create secure payment workflows, identity verification tools, or transparent campus finance apps.',
        problemStatements:
          'Real-time UPI anomaly detection\nStudent club transparent treasury ledger',
        deliverables: 'Working prototype\nSecurity threat model\n3-minute walkthrough',
        judgingCriteria: 'Security & accuracy (40%)\nUX clarity (30%)\nImpact (30%)',
        prizeNote: 'Track Winner Bounty: INR 20,000',
        maxTeams: 50,
        icon: 'Shield',
        order: 2,
      },
      {
        title: 'Open Innovation',
        description: 'Hardware, climate, healthcare, or campus productivity tools.',
        detailedDescription:
          'Solve pressing real-world problems in sustainability, accessibility, health, or campus operations.',
        problemStatements:
          'Energy-aware classroom scheduling\nAccessible campus navigation assistant',
        deliverables: 'Working demo\nSource repository\nImpact brief',
        judgingCriteria: 'Originality (35%)\nExecution (35%)\nScalability (30%)',
        prizeNote: 'Track Winner Bounty: INR 15,000',
        maxTeams: 50,
        icon: 'Globe',
        order: 3,
      },
    ],
    schedule: [
      {
        day: 'Day 1',
        time: '08:30 AM',
        title: 'Check-In & Breakfast',
        description: 'QR scan and desk verification at the Auditorium foyer.',
        order: 1,
      },
      {
        day: 'Day 1',
        time: '10:00 AM',
        title: 'Hacking Begins',
        description: 'Opening ceremony, problem briefing, and 24-hour sprint kickoff.',
        order: 2,
      },
      {
        day: 'Day 1',
        time: '06:00 PM',
        title: 'Checkpoint 1 Mentoring',
        description: 'Architecture review with industry mentors and faculty advisors.',
        order: 3,
      },
      {
        day: 'Day 2',
        time: '10:00 AM',
        title: 'Final Demos & Results',
        description: 'Jury evaluation, live pitches, and winners announcement.',
        order: 4,
      },
    ],
    prizes: [
      {
        position: '1st',
        title: 'Grand Winner',
        amount: 'INR 60,000',
        perks: 'Trophy, Verified Certificates, and Mentorship',
        order: 1,
      },
      {
        position: '2nd',
        title: 'Runner Up',
        amount: 'INR 40,000',
        perks: 'Trophy and Verified Certificates',
        order: 2,
      },
      {
        position: '3rd',
        title: 'Second Runner Up',
        amount: 'INR 20,000',
        perks: 'Trophy and Verified Certificates',
        order: 3,
      },
    ],
    sponsors: [],
    gallery: [],
    faqs: [
      {
        question: 'Who can participate?',
        answer: 'College students across India in teams of 2 to 4 members.',
        order: 1,
      },
      {
        question: 'How do we check in?',
        answer: 'Show your team QR ticket at the registration desk on event morning.',
        order: 2,
      },
      {
        question: 'When are certificates issued?',
        answer: 'Verified digital certificates are unlocked on the certificate portal after check-in.',
        order: 3,
      },
    ],
    certificate: {
      ...DEFAULT_CERTIFICATE_CONFIG,
      enabled: true,
      verifyEnabled: true,
      eligibility: 'checked_in_members' as const,
      issuerName: 'HackX 2026 Organizing Committee',
      publicNote: 'Official participation and merit certificates for HackX 2026.',
    },
  };

  await db
    .update(events)
    .set({ isActive: false, updatedAt: new Date() })
    .where(ne(events.slug, 'hackx-2026'));

  const upserted = await db
    .insert(events)
    .values(eventValues)
    .onConflictDoUpdate({
      target: events.slug,
      set: {
        name: eventValues.name,
        isActive: true,
        isArchived: false,
        teamIdPrefix: eventValues.teamIdPrefix,
        branding: eventValues.branding,
        content: eventValues.content,
        settings: eventValues.settings,
        emailSettings: eventValues.emailSettings,
        coordinators: eventValues.coordinators,
        tracks: eventValues.tracks,
        schedule: eventValues.schedule,
        prizes: eventValues.prizes,
        faqs: eventValues.faqs,
        certificate: eventValues.certificate,
        updatedAt: new Date(),
      },
    })
    .returning({ id: events.id, name: events.name, slug: events.slug });

  const seededEvent = upserted[0];
  await ensureDefaultTemplates(seededEvent.id);

  const existingAnnouncements = await db
    .select({ id: announcements.id })
    .from(announcements)
    .where(eq(announcements.eventId, seededEvent.id))
    .limit(1);

  if (existingAnnouncements.length === 0) {
    await db.insert(announcements).values([
      {
        eventId: seededEvent.id,
        message: 'Welcome to HackX 2026. Keep your QR ticket ready at the main auditorium check-in desk.',
      },
      {
        eventId: seededEvent.id,
        message: 'Track capacities are updated live on the registration page. Confirm your squad early.',
      },
    ]);
  }

  console.log('Seeded active showcase event:', seededEvent);
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
