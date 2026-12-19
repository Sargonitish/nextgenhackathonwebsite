import fs from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db, events } from '../db';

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
  console.log('Seeding HackX 2026 into Neon Postgres...');

  await db.update(events).set({ isActive: false });
  await db.delete(events).where(eq(events.slug, 'hackx-2026'));

  const inserted = await db
    .insert(events)
    .values({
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
          'Win ₹1,20,000+ Prizes',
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
        status: 'not_started',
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
          feeMode: 'per_team',
          upiId: '',
          upiQrUrl: '',
          instructions: '',
        },
      },
      emailSettings: {
        enabled: false,
        confirmationMode: 'manual',
        recipients: 'leader',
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
      coordinators: [],
      tracks: [
        {
          title: 'Autonomous AI & Intelligent Agents',
          description: 'Build reliable tool-using agents and multi-step workflows.',
          icon: 'Bot',
          order: 1,
        },
        {
          title: 'FinTech & Digital Trust',
          description: 'Payments, fraud prevention, and transparent college commerce.',
          icon: 'Shield',
          order: 2,
        },
        {
          title: 'Open Innovation',
          description: 'Hardware, climate, healthcare, or campus productivity tools.',
          icon: 'Sparkles',
          order: 3,
        },
      ],
      schedule: [
        { day: 'Day 1', time: '08:30 AM', title: 'Check-In & Breakfast', description: 'QR scan & desk verification.', order: 1 },
        { day: 'Day 1', time: '10:00 AM', title: 'Hacking Begins', description: 'Opening ceremony and sprint kickoff.', order: 2 },
        { day: 'Day 2', time: '10:00 AM', title: 'Final Demos', description: 'Jury evaluation and winners announcement.', order: 3 },
      ],
      prizes: [
        { position: '1st Place', title: 'Grand Winner', amount: '₹60,000', perks: 'Trophy + Certificates + Mentorship', order: 1 },
        { position: '2nd Place', title: 'Runner Up', amount: '₹40,000', perks: 'Trophy + Certificates', order: 2 },
        { position: '3rd Place', title: 'Second Runner Up', amount: '₹20,000', perks: 'Trophy + Certificates', order: 3 },
      ],
      sponsors: [],
      gallery: [],
      faqs: [
        { question: 'Who can participate?', answer: 'College students across India in teams of 2 to 4 members.', order: 1 },
        { question: 'How do we check in?', answer: 'Show your team QR ticket at the registration desk.', order: 2 },
      ],
    })
    .returning({ id: events.id, name: events.name, slug: events.slug });

  console.log('Seeded active event:', inserted[0]);
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
