import fs from 'node:fs';
import path from 'node:path';
import { jsPDF } from 'jspdf';

const OUT_PATH = path.join(process.cwd(), 'docs', 'HackX-v2.4.0-Operations-Manual.pdf');

interface SectionBlock {
  heading: string;
  body?: string[];
  bullets?: string[];
  table?: { headers: string[]; rows: string[][] };
}

interface Chapter {
  number: string;
  title: string;
  subtitle: string;
  sections: SectionBlock[];
}

const CHAPTERS: Chapter[] = [
  {
    number: '01',
    title: 'Platform Overview & Architecture',
    subtitle: 'End-to-end serverless hackathon engine built for zero-cost-tier scale.',
    sections: [
      {
        heading: 'What HackX v2.4.0 Covers',
        body: [
          'HackX replaces disconnected Google Forms, spreadsheets, payment trackers, paper meal tallies, judging sheets, and manual certificate generators with one unified web and mobile platform.',
          'Live Production URL: https://marvelzhack.vercel.app',
          'Interactive Organizer Demo (zero-login sandbox): https://marvelzhack.vercel.app/demo',
          'Sample Certificate Preview: https://marvelzhack.vercel.app/certificate?demo=1',
        ],
      },
      {
        heading: 'Core Technology Stack',
        bullets: [
          'Frontend & API: Next.js 14 App Router, TypeScript 5, Tailwind CSS, Dark Architectural Studio design system.',
          'Database & Migrations: Neon Serverless Postgres with Drizzle ORM and committed deploy-time SQL migrations (0000 through 0008).',
          'Authentication & Security: Better Auth Google OAuth for participants/organizers/judges, Jose Edge JWT + TOTP 2FA (paste-ready 6-digit OTP) for Super Admins, Postgres-backed rate limiting, and strict public API allowlists.',
          'Media & Files: Cloudinary free tier for event assets, certificate templates, and signed authenticated UPI payment receipts (magic-byte checked, SVG blocked).',
          'Email & Alerts: Multi-sender Gmail/SMTP failover (up to 10 accounts), Discord/Slack Live Ops Webhooks, and Google Form Live Backup mirror.',
          'Offline & Mobile: Service worker offline QR ticket cache (public/sw.js) plus signed Android TWA APK (android-app/).',
        ],
      },
    ],
  },
  {
    number: '02',
    title: 'Complete Route & Portal Directory',
    subtitle: 'Every public, participant, organizer, judge, and super admin URL.',
    sections: [
      {
        heading: 'Public & Participant Routes',
        table: {
          headers: ['Route', 'Audience', 'Purpose'],
          rows: [
            ['/', 'Public', 'Homepage: 3D Hero Badge, IST status, Tracks, Prizes, Schedule, Rules, FAQ, Venue, Footer'],
            ['/tracks/[slug]', 'Public', 'Track specification, problem statements (or IST release notice), judging criteria'],
            ['/register', 'Participants', 'Split-studio registration wizard (2-step Free / 3-step Paid UPI) with Google Sign-In'],
            ['/waitlist', 'Participants', 'Priority waitlist signup when maxTeams is reached; supports 24h ?invite= links'],
            ['/find-team', 'Participants', 'Teammate Finder board (skill & role filters; auto-hides when registration closes)'],
            ['/me', 'Participants', 'Participant Hub: pass, payment status, roster edit, meal passes, help queue, certs'],
            ['/register/success/[teamId]', 'Participants', 'Offline-cached QR pass (free/verified), pending status, or payment resubmit'],
            ['/find-registration', 'Participants', 'Self-serve pass lookup via Google Sign-In or Leader Email + Phone'],
            ['/submit', 'Participants', 'Project submission portal (GitHub, demo, video, slides, tech stack) with deadline lock'],
            ['/projects', 'Public', 'Published project showcase gallery filterable by track and tech stack'],
            ['/live', 'Auditorium', 'Server-rendered zero-flash countdown timer & live announcements marquee'],
            ['/results', 'Public', 'Official post-judging winners, awards, and final standings leaderboard'],
            ['/certificate', 'Public', 'Certificate lookup (Google or Email + Team ID), sample preview, PNG/PDF export'],
            ['/verify/[certId]', 'Public', 'Constant-time 128-bit HMAC QR credential verification (VERIFIED/REVOKED/INVALID)'],
            ['/review', 'Participants', 'Toggleable post-hackathon feedback form and consent-gated public review wall'],
          ],
        },
      },
      {
        heading: 'Operations, Judging & Super Admin Routes',
        table: {
          headers: ['Route', 'Audience', 'Purpose'],
          rows: [
            ['/checkin', 'Staff / Admin', 'Camera QR scanner, manual search, payment gate, Table #, Meal/Kit checkpoints, audio'],
            ['/organizer/login & /signup', 'Organizers', 'Organizer application form; approved staff sign in with Google or password'],
            ['/organizer', 'Organizers', 'Live auto-refreshing organizer dashboard & desk overview'],
            ['/organizer/teams', 'Organizers', 'Team roster, payment verification/rejection (RBAC-gated), confirmation emails'],
            ['/organizer/help', 'Organizers', 'Live Mentor & Table Help Queue (Claim & Walking Over -> Mark Resolved)'],
            ['/organizer/certificates', 'Organizers', 'RBAC-gated certificate studio for active event'],
            ['/judge/signup & /judge/login', 'Judges', 'Dedicated judge signup & login (email/password, Google, or magic invite link)'],
            ['/judge', 'Judges / Staff', 'Mobile-first live QR scanner & weighted rubric scoring portal'],
            ['/judging-admin', 'Super Admin', 'Standalone full-width Judging Studio (rubric, judges, organizer RBAC, standings)'],
            ['/certificates-admin', 'Super Admin', 'Standalone full-width Certificate Studio (templates, coordinates, chunked email)'],
            ['/admin/*', 'Super Admin', 'Main CMS: Dashboard analytics, Editions, Timer, Branding, Content, Waitlist, Reviews, Emails, Organizers, Settings, Security & 2FA'],
          ],
        },
      },
    ],
  },
  {
    number: '03',
    title: 'Role-Based Access Control (RBAC)',
    subtitle: 'Strict server-side permission boundaries across all portals.',
    sections: [
      {
        heading: 'Permission Matrix',
        table: {
          headers: ['Capability', 'Super Admin', 'Organizer (Granted)', 'Judge', 'Participant'],
          rows: [
            ['Edit Event Content, Settings, Delete Teams', 'Yes', 'No', 'No', 'No'],
            ['Approve Organizers & Grant Permissions', 'Yes', 'No', 'No', 'No'],
            ['View Team Roster & Unmasked Contacts', 'Full', 'viewTeams / viewContacts', 'Assigned Tracks', 'Own Team'],
            ['Verify / Reject Pending UPI Payments', 'Yes', 'managePayments', 'No', 'No'],
            ['Modify Already-Verified Payments', 'Yes', 'No (Admin only)', 'No', 'No'],
            ['Gate Check-In & Meal/Kit Redemption', 'Yes (+ Override)', 'checkin', 'No', 'No'],
            ['Claim & Resolve Table Help Tickets', 'Yes', 'Yes (Approved)', 'No', 'Raise Only'],
            ['Score Teams via QR Rubric (/judge)', 'Yes', 'judgeProjects', 'Yes (Approved)', 'No'],
            ['Certificate Studio & Bulk Send', '/certificates-admin', 'manageCertificates', 'No', 'Download Own'],
            ['Edit Global Email Templates & Senders', 'Yes', 'No', 'No', 'No'],
          ],
        },
      },
      {
        heading: 'Organizer Onboarding & Google Sign-In',
        bullets: [
          'Organizers apply at /organizer/signup using the optional signup code configured in /admin/settings.',
          'Every new application starts as status = pending with all elevated permissions turned off.',
          'Super Admin reviews applications in /admin/organizers, approves them, and toggles specific permissions (checkin, viewTeams, viewContacts, managePayments, manageCertificates, judgeProjects).',
          'Once approved, organizers can sign in at /organizer/login using Continue with Google (matched to their registered email) or their username/password. Pending, rejected, or suspended accounts are blocked server-side.',
        ],
      },
    ],
  },
  {
    number: '04',
    title: 'Pre-Event Setup & Registration Playbook',
    subtitle: 'From event configuration to waitlist promotion and team formation.',
    sections: [
      {
        heading: '1. Configure the Active Edition (/admin/settings & /admin/content)',
        bullets: [
          'Set registration open/closed toggle, registration deadline (Asia/Kolkata IST), maxTeams capacity cap, and minTeamSize / maxTeamSize.',
          'Configure Paid Mode if collecting fees: toggle Paid Registration, set INR amount, choose Per Team or Per Member fee mode, enter UPI ID, upload your UPI QR image, and add payment instructions.',
          'Configure Tracks in /admin/tracks (including optional per-track maxTeams caps and problem release dates).',
          'Set up your Event Timer in /admin/timer (scheduledStart + durationMs) to power the homepage ticker and /live projector.',
        ],
      },
      {
        heading: '2. Registration Wizard & Paid UPI Verification (/register)',
        bullets: [
          'Participants sign in with Google (Better Auth OAuth). If they already have a team, they are redirected straight to /me.',
          'Free Mode (2 Steps): Team & Track -> Team Roster -> Instant QR Pass & optional auto confirmation email.',
          'Paid Mode (3 Steps): Adds UPI Fee step with scannable QR, Copy UPI ID button, mobile upi://pay link, UTR validation (8 to 24 alphanumeric chars), and receipt screenshot upload (max 3 MB).',
          'Paid teams enter status = pending (no QR pass yet). Admin or an organizer with managePayments verifies or rejects the payment in /admin/registrations or /organizer/teams. Verified teams receive their QR pass automatically; rejected leaders can resubmit UTR and screenshot from /me.',
        ],
      },
      {
        heading: '3. Priority Waitlist (/waitlist & /admin/waitlist)',
        bullets: [
          'When remainingSlots reaches 0, /register displays a Join Priority Waitlist button.',
          'Waitlisted teams submit their Google-verified details at /waitlist (free, no payment required yet).',
          'When a slot opens, Super Admin opens /admin/waitlist and clicks Promote. The system generates a single-use, SHA-256-hashed 24-hour invite link (/register?invite=...) and emails the team leader if SMTP is enabled.',
          'The invited leader opens the link, signs in with the exact invited Google email, bypasses the capacity cap, and completes registration. The waitlist entry is atomically marked converted.',
        ],
      },
      {
        heading: '4. Teammate Finder (/find-team) & Self-Serve Roster Edits (/me)',
        bullets: [
          'Students looking for teammates or open slots post a 1-per-student card at /find-team with skills, track, bio, and contact handle. Cards auto-hide once registration closes.',
          'Registered team leaders can click Edit Roster on /me to fix teammate typos, college, or roll numbers before check-in and before the registration deadline. Leader email stays locked, and team size is locked on per-member paid events.',
        ],
      },
    ],
  },
  {
    number: '05',
    title: 'Event Morning & Live Venue Operations',
    subtitle: 'Running fast check-in queues, meals, table bays, and mentor support.',
    sections: [
      {
        heading: '1. QR Desk Check-In & Audio/Haptic Feedback (/checkin)',
        bullets: [
          'Open /checkin on any phone, tablet, or laptop with a camera. Toggle Sound On / Muted in the top bar for instant Web Audio chimes and phone vibration (chime = valid, double-beep = already checked in or redeemed, low buzz = invalid QR or unverified payment).',
          'Scan the participant QR pass (or use Manual Search by Team ID, name, email, or phone).',
          'Unpaid or rejected teams are blocked automatically with a clear alert; only Super Admins can apply an audit-logged Admin Override.',
          'Mark which individual team members are physically present, enter their assigned Table / Bay # (e.g., A-12), and confirm check-in.',
        ],
      },
      {
        heading: '2. Meal, Swag & Kit QR Checkpoints',
        bullets: [
          'Configure checkpoints in /admin/settings under Meal & Kit Distribution Checkpoints (e.g., Welcome Kit per_team, Day 1 Dinner per_member, Midnight Snacks per_member, Day 2 Breakfast per_member).',
          'At /checkin, tap the checkpoint pill in the mode switcher and scan the exact same team QR pass. The server calculates eligible servings (present members for per_member, 1 for per_team) and blocks duplicate claims atomically.',
          'Participants see their live Collected vs. Available meal and kit passes on /me.',
        ],
      },
      {
        heading: '3. Printable Team Table Tent Cards PDF (/admin/registrations)',
        bullets: [
          'In /admin/registrations, select specific teams (or leave unselected to print the current page) and click Print Table Tents.',
          'Downloads an A4 landscape foldable PDF with a center fold crease line, high-contrast display face showing Event Name, Table/Bay badge, Team ID, Team Name, Track, and a scannable Judge / Mentor QR code.',
        ],
      },
      {
        heading: '4. Mentor & Table Help Queue (/me & /organizer/help)',
        bullets: [
          'Checked-in teams can raise 1 active help ticket at a time from /me (Technical, Mentorship, Power / Wi-Fi, Logistics) with their Table / Bay #.',
          'Organizers monitor /organizer/help (auto-refreshes every 10 seconds), click Claim & Walking Over (atomic transition prevents two mentors walking to the same table), and click Mark Resolved when finished.',
        ],
      },
    ],
  },
  {
    number: '06',
    title: 'Project Submissions, Live QR Judging & Results',
    subtitle: 'From final code freeze to weighted rubric scoring and public leaderboard.',
    sections: [
      {
        heading: '1. Project Submission Portal (/submit & /admin/submissions)',
        bullets: [
          'In /admin/submissions, enable submissions, set openAt and deadline timestamps, require check-in if desired, and export all submissions to formula-safe CSV.',
          'Teams submit Project Title, Tagline, Description, Tech Stack tags, and https://-validated links (GitHub Repo, Live Demo, Video Pitch, Slides Deck) at /submit.',
          'Toggle Publish Public Showcase Gallery in /admin/submissions to display all submitted projects on /projects.',
        ],
      },
      {
        heading: '2. Standalone Judging Admin Studio (/judging-admin)',
        bullets: [
          'Configure weighted rubric criteria (e.g., Innovation, Technical Execution, Impact, Presentation) and rules (requireSubmission, requireCheckedIn).',
          'Add judges manually to generate a one-click magic invite link (/judge?token=...), OR enable Judge Self-Signup (/judge/signup) with an optional signup code and approve applicants in /judging-admin.',
          'Grant or revoke the judgeProjects permission for approved organizers directly in the Judging Studio so trusted organizers can also score teams.',
        ],
      },
      {
        heading: '3. Live QR Judging Portal (/judge) & Auto-Ranked Results (/admin/results)',
        bullets: [
          'Judges sign in at /judge/login (email/password or Google), open a magic invite link, or access /judge directly if they are an admin or an organizer with judgeProjects.',
          'Tap Scan Team QR on /judge and point the camera at a team QR pass or Table Tent card to jump straight to that team rubric, inspect their submitted project links, enter criteria scores and remarks (or flag Conflict of Interest), and save.',
          'When judging concludes, open /admin/results and click Import Draft Standings from Judge Scores to auto-calculate weighted averages, review or customize awards, and publish to /results.',
        ],
      },
    ],
  },
  {
    number: '07',
    title: 'Certificates & Post-Hackathon Reviews',
    subtitle: 'Verifiable credentials and moderated participant feedback.',
    sections: [
      {
        heading: '1. Standalone Certificate Studio (/certificates-admin)',
        bullets: [
          'Upload a PNG/JPG/WebP certificate template, click directly on the preview to position the Participant Name, optional extra fields (Team, Track, College, Department, Year), and QR Verification box.',
          'Choose eligibility rules (Checked-In Members, Checked-In Teams, or Verified Teams) and sync eligible certificates atomically.',
          'Send certificate-ready emails using chunked atomic dispatch (prevents double-sends and Vercel timeouts). Revoke or reinstate individual certificates anytime with full audit logging.',
          'Participants download high-DPI PNG or aspect-matched PDF certificates at /certificate, and anyone can verify authenticity at /verify/[certId]?token=....',
        ],
      },
      {
        heading: '2. Post-Hackathon Reviews (/review & /admin/reviews)',
        bullets: [
          'In /admin/reviews, toggle reviews on/off, restrict submissions until after the event ends, edit prompts and thank-you copy, and toggle the public review wall.',
          'Only verified registered participants can submit 1 review per event. Non-consented reviews (allowPublic = false) are never displayed publicly even if published.',
          'Original ratings and participant text are immutable; admins can set displayFeedback to fix typos or redact personal info (marked Edited by organisers), feature standout quotes, and export CSV.',
        ],
      },
    ],
  },
  {
    number: '08',
    title: 'Multi-Sender Email, Live Ops Webhooks & Backups',
    subtitle: 'Resilient notifications, real-time ops channels, and analytics.',
    sections: [
      {
        heading: '1. Multi-Sender SMTP Failover (/admin/emails)',
        bullets: [
          'Slot 1 uses SMTP_USER / SMTP_PASS. Add backup Gmail/SMTP accounts using SMTP_USER_2 / SMTP_PASS_2 up to Slot 10 (with optional SMTP_HOST_N, SMTP_PORT_N, SMTP_LABEL_N).',
          'Quotas count total recipients over a rolling 24-hour window per sender across all events. Cooldown and broken-sender states are stored in Postgres (mail_sender_state).',
          'Smart failover classifies SMTP errors: auth failures mark the sender broken and fail over; 550 5.4.5 daily limits trigger a long cooldown and fail over; invalid recipients fail immediately without retry; post-DATA timeouts log as delivery unknown without retrying to prevent duplicates.',
          'Includes one-click 24h and 1h Event Day Reminder dispatch with dry-run recipient counts.',
        ],
      },
      {
        heading: '2. Discord / Slack Live Ops Webhook Mirror (/admin/settings)',
        bullets: [
          'Paste a Discord (https://discord.com/api/webhooks/...) or Slack (https://hooks.slack.com/services/...) URL in /admin/settings and click Send Test Alert.',
          'Streams real-time alerts in the background for: New Team Registered, UPI Payment Submitted, Mentor/Table Help Ticket Opened, and SMTP Daily Limit Reached.',
          'Webhook URLs are strictly allowlisted against official Discord/Slack hosts, stored server-only, and never returned by public APIs.',
        ],
      },
      {
        heading: '3. Google Form Live Backup (/admin/settings) & Funnel Analytics (/admin)',
        bullets: [
          'Paste a pre-filled Google Form link in /admin/settings and click Auto-Extract Fields to mirror registrations and activity logs to Google Sheets for reference (keep Neon DB snapshots as your primary restorable backup). Use the built-in cursor Backfill button to sync existing teams without duplicates.',
          'The Admin Dashboard (/admin) displays the 5-stage Event Conversion Funnel (Registered -> Verified / Free -> Checked In -> Submitted -> Judged), Top Participating Colleges, Registration Velocity, and Hourly Check-In Throughput (IST).',
        ],
      },
    ],
  },
  {
    number: '09',
    title: 'Security, Migrations & Deployment Runbook',
    subtitle: 'Production checklist for Vercel, Neon Postgres, and Android TWA.',
    sections: [
      {
        heading: 'Required Environment Variables (Vercel)',
        table: {
          headers: ['Variable', 'Required', 'Purpose'],
          rows: [
            ['DATABASE_URL', 'Yes', 'Neon pooled Postgres connection string for runtime queries'],
            ['DATABASE_URL_UNPOOLED', 'Yes (Prod)', 'Neon direct unpooled URL used by scripts/migrate.ts during Vercel build'],
            ['JWT_SECRET', 'Yes', 'Strong 32+ char secret for Admin, Organizer, and Judge JWT sessions'],
            ['CERT_VERIFY_SECRET', 'Yes', 'Dedicated 32+ char secret for 128-bit certificate HMAC verification'],
            ['NEXT_PUBLIC_SITE_URL', 'Yes', 'Full https:// production domain (e.g. https://marvelzhack.vercel.app)'],
            ['BETTER_AUTH_SECRET', 'Yes', 'Secret for Better Auth Google OAuth sessions'],
            ['GOOGLE_CLIENT_ID & SECRET', 'Yes', 'Google Cloud OAuth 2.0 Web Client credentials'],
            ['CLOUDINARY_* (3 keys)', 'Yes', 'Cloud Name, API Key, and API Secret for uploads & receipts'],
            ['SMTP_USER / SMTP_PASS (+ _2..10)', 'Optional', 'Gmail App Passwords or SMTP credentials for multi-sender email'],
            ['RUN_MIGRATIONS=true', 'Preview Only', 'Opt-in flag to run migrations on isolated Preview Neon branches'],
          ],
        },
      },
      {
        heading: 'Database Migrations & Security Controls',
        bullets: [
          'Migrations (drizzle/0000 through 0008) run automatically at deploy time on Vercel Production via tsx scripts/migrate.ts --deploy && next build using DATABASE_URL_UNPOOLED.',
          'Preview deployments skip migrations unless RUN_MIGRATIONS=true is explicitly set for a dedicated Preview Neon branch.',
          'Super Admin login (/admin/login) supports pasting all 6 TOTP digits at once (including spaces like 123 456) and mobile autofill.',
          'In /admin/security, Super Admins can rotate passwords, reset 2FA, inspect login logs, and revoke active Better Auth student sessions.',
        ],
      },
      {
        heading: 'Event-Day Quick Checklist',
        bullets: [
          '1. Verify /api/public/site returns active event with zero private fields.',
          '2. Print Team Table Tent Cards PDF from /admin/registrations and place on venue tables.',
          '3. Test /checkin camera scan + Sound On toggle on organizer phones.',
          '4. Send a Test Alert in Discord/Slack Live Ops Webhook and confirm SMTP sender quota in /admin/emails.',
          '5. Open /live on the main auditorium projector and start the countdown timer from /admin/timer.',
          '6. Before judging, confirm judges are approved in /judging-admin and submissions are open in /admin/submissions.',
          '7. After judging, import draft standings in /admin/results, issue certificates in /certificates-admin, and enable /review.',
        ],
      },
    ],
  },
];

function generateManualPdf() {
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const pageH = 297;
  const marginX = 16;
  const contentW = pageW - marginX * 2;
  const footerY = pageH - 12;
  let y = 20;

  const drawCover = () => {
    doc.setFillColor(10, 11, 15);
    doc.rect(0, 0, pageW, pageH, 'F');

    // Accent bar
    doc.setFillColor(230, 240, 0);
    doc.rect(0, 0, pageW, 6, 'F');
    doc.rect(marginX, 42, 32, 2.5, 'F');

    doc.setFont('courier', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(230, 240, 0);
    doc.text('HACKX PLATFORM DOCUMENTATION  |  VERSION 2.4.0', marginX, 34);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(34);
    doc.setTextColor(255, 255, 255);
    doc.text('HackX Complete', marginX, 66);
    doc.text('Operations Manual', marginX, 80);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(13);
    doc.setTextColor(190, 196, 210);
    const intro = doc.splitTextToSize(
      'The complete organizer, judge, participant, and super admin guide for running a zero-cost-tier college hackathon from pre-event registration through live 24-hour venue operations, QR judging, certificates, and post-event analytics.',
      contentW
    );
    doc.text(intro, marginX, 96);

    // Quick summary box
    doc.setFillColor(18, 20, 28);
    doc.setDrawColor(46, 52, 68);
    doc.roundedRect(marginX, 128, contentW, 108, 3, 3, 'FD');

    doc.setFont('courier', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(230, 240, 0);
    doc.text('CONTENTS AT A GLANCE', marginX + 8, 140);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(235, 238, 245);
    let tocY = 150;
    for (const ch of CHAPTERS) {
      doc.setFont('courier', 'bold');
      doc.setTextColor(230, 240, 0);
      doc.text(ch.number, marginX + 8, tocY);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(245, 247, 250);
      doc.text(ch.title, marginX + 18, tocY);
      tocY += 9;
    }

    // Footer metadata on cover
    doc.setFont('courier', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(150, 158, 175);
    doc.text('Production URL: https://marvelzhack.vercel.app', marginX, 256);
    doc.text('Repository: https://github.com/Sargonitish/nextgenhackathonwebsite', marginX, 263);
    doc.text('Release Tag: v2.4.0   |   Generated: December 2026', marginX, 270);
  };

  const startContentPage = (chapterLabel: string) => {
    doc.addPage();
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageW, pageH, 'F');

    // Subtle top running header
    doc.setFillColor(10, 11, 15);
    doc.rect(0, 0, pageW, 13, 'F');
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(230, 240, 0);
    doc.text('HACKX v2.4.0 OPERATIONS MANUAL', marginX, 8.5);
    doc.setTextColor(210, 215, 225);
    doc.text(chapterLabel.toUpperCase(), pageW - marginX, 8.5, { align: 'right' });

    y = 22;
  };

  const ensureSpace = (neededMm: number, chapterLabel: string) => {
    if (y + neededMm > footerY - 6) {
      startContentPage(chapterLabel);
    }
  };

  const renderTable = (
    headers: string[],
    rows: string[][],
    chapterLabel: string
  ) => {
    const colCount = headers.length;
    const colWidths =
      colCount === 3
        ? [contentW * 0.28, contentW * 0.18, contentW * 0.54]
        : colCount === 5
          ? [contentW * 0.34, contentW * 0.16, contentW * 0.2, contentW * 0.15, contentW * 0.15]
          : Array(colCount).fill(contentW / colCount);

    const drawHeaderRow = () => {
      doc.setFillColor(18, 20, 28);
      doc.rect(marginX, y, contentW, 7.5, 'F');
      doc.setFont('courier', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(230, 240, 0);
      let cx = marginX + 2;
      for (let i = 0; i < headers.length; i++) {
        doc.text(headers[i], cx, y + 5.1);
        cx += colWidths[i];
      }
      y += 7.5;
    };

    ensureSpace(18, chapterLabel);
    drawHeaderRow();

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const wrappedCells = row.map((cell, idx) =>
        doc.splitTextToSize(cell, colWidths[idx] - 3.5)
      );
      const maxLines = Math.max(...wrappedCells.map((lines) => lines.length));
      const rowH = Math.max(6.5, maxLines * 4.1 + 2.4);

      if (y + rowH > footerY - 6) {
        startContentPage(chapterLabel);
        drawHeaderRow();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
      }

      if (r % 2 === 1) {
        doc.setFillColor(246, 247, 250);
        doc.rect(marginX, y, contentW, rowH, 'F');
      }
      doc.setDrawColor(225, 228, 235);
      doc.line(marginX, y + rowH, marginX + contentW, y + rowH);

      let cx = marginX + 2;
      for (let i = 0; i < row.length; i++) {
        doc.setTextColor(i === 0 ? 15 : 45, i === 0 ? 18 : 50, i === 0 ? 25 : 62);
        doc.setFont(i === 0 ? 'helvetica' : 'helvetica', i === 0 ? 'bold' : 'normal');
        doc.text(wrappedCells[i], cx, y + 4.3);
        cx += colWidths[i];
      }
      y += rowH;
    }
    y += 5;
  };

  drawCover();

  for (const ch of CHAPTERS) {
    const label = `${ch.number}. ${ch.title}`;
    startContentPage(label);

    // Chapter banner
    doc.setFillColor(244, 246, 250);
    doc.setDrawColor(220, 224, 232);
    doc.roundedRect(marginX, y, contentW, 20, 2, 2, 'FD');
    doc.setFillColor(10, 11, 15);
    doc.rect(marginX, y, 14, 20, 'F');
    doc.setFont('courier', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(230, 240, 0);
    doc.text(ch.number, marginX + 7, y + 12.2, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 18, 26);
    doc.text(ch.title, marginX + 18, y + 8.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(90, 98, 115);
    doc.text(ch.subtitle, marginX + 18, y + 15.2);
    y += 26;

    for (const sec of ch.sections) {
      ensureSpace(16, label);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(15, 18, 26);
      doc.text(sec.heading, marginX, y);
      y += 2;
      doc.setDrawColor(230, 240, 0);
      doc.setLineWidth(0.7);
      doc.line(marginX, y, marginX + 26, y);
      doc.setLineWidth(0.2);
      y += 5;

      if (sec.body) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(45, 52, 65);
        for (const para of sec.body) {
          const lines = doc.splitTextToSize(para, contentW);
          ensureSpace(lines.length * 4.6 + 3, label);
          doc.text(lines, marginX, y);
          y += lines.length * 4.6 + 2.5;
        }
      }

      if (sec.bullets) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.2);
        doc.setTextColor(40, 46, 58);
        for (const bullet of sec.bullets) {
          const lines = doc.splitTextToSize(bullet, contentW - 6);
          ensureSpace(lines.length * 4.5 + 3, label);
          doc.setFillColor(10, 11, 15);
          doc.circle(marginX + 1.8, y - 1.2, 0.9, 'F');
          doc.text(lines, marginX + 5.5, y);
          y += lines.length * 4.5 + 2.2;
        }
        y += 2;
      }

      if (sec.table) {
        renderTable(sec.table.headers, sec.table.rows, label);
      }
    }
  }

  // Add page numbers to all content pages (skip cover page 1)
  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(225, 228, 235);
    doc.line(marginX, footerY - 4, pageW - marginX, footerY - 4);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 128, 145);
    doc.text('HackX v2.4.0 Operations Manual  |  https://marvelzhack.vercel.app', marginX, footerY);
    doc.text(`Page ${p - 1} of ${totalPages - 1}`, pageW - marginX, footerY, { align: 'right' });
  }

  const buffer = Buffer.from(doc.output('arraybuffer'));
  fs.writeFileSync(OUT_PATH, buffer);
  console.log(`Generated ${OUT_PATH} (${totalPages} pages, ${Math.round(buffer.length / 1024)} KB)`);
}

generateManualPdf();
