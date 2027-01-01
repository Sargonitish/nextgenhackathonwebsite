import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getIstDateKey,
  getIstDayBounds,
  parseIstDatetimeLocal,
  toIstDatetimeLocalValue,
} from '../lib/istTime';
import { getAuthErrorStatus } from '../lib/auth';
import {
  changePasswordSchema,
  organizerChangePasswordSchema,
  organizerDecisionSchema,
  resultsSectionSchema,
  settingsSectionSchema,
  teamRegistrationSchema,
} from '../lib/validators';
import { exportTeamsToCsv } from '../lib/csv';
import { sanitizeCsvCell } from '../lib/certificate';
import { isAllowedRasterImageBuffer } from '../lib/imageValidation';
import { buildPaymentPublicId, isScreenshotOwnedByUser } from '../lib/payment';
import { findTrackBySlug, slugifyTrackTitle } from '../lib/tracks';
import {
  computeCheckpointEntitlement,
  helpTicketCreateSchema,
  normalizeDistributionCheckpoints,
} from '../lib/venueOps';
import {
  canLeaderEditRoster,
  rosterEditPayloadSchema,
  teammatePostSchema,
  waitlistJoinSchema,
} from '../lib/tier3';
import {
  formatOpsWebhookBody,
  postOpsWebhook,
  validateOpsWebhookUrl,
} from '../lib/opsWebhook';
import { pickPublicEventSettings, pickPublicPaymentSettings } from '../lib/publicEvent';
import {
  getSubmissionAvailability,
  normalizeSubmissionConfig,
  projectSubmissionInputSchema,
  validateSafeHttpsUrl,
} from '../lib/submissions';
import {
  computeRankedTeams,
  computeWeightedTotalBps,
  hashJudgeToken,
  judgeLoginSchema,
  judgeSignupSchema,
  normalizeJudgingConfig,
  parseScannedTeamQr,
  rankedTeamsToResultEntries,
} from '../lib/judging';
import {
  canDisplayReviewPublicly,
  computeReviewAverages,
  getReviewAvailability,
  participantReviewSubmitSchema,
  toPublicReviewCard,
} from '../lib/reviews';
import {
  classifySmtpError,
  executeSendWithFailover,
  parseConfiguredMailSenders,
  selectCandidateSenders,
  type MailSenderStateRecord,
} from '../lib/mailSenders';
import {
  normalizeGoogleFormActionUrl,
  parsePrefilledGoogleFormUrl,
  postToGoogleForm,
} from '../lib/googleFormBackup';

function makeValidMember(index: number) {
  return {
    name: `Participant ${index}`,
    email: `participant${index}@example.com`,
    phone: `987654321${index % 10}`,
    college: 'Tagore Engineering College',
    department: 'CSE',
    year: '3',
    registerNumber: `REG202600${index}`,
  };
}

function walkSourceFiles(dirPath: string, out: string[]) {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(fullPath, out);
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      out.push(fullPath);
    }
  }
}

async function runAuditChecks() {
  console.log('1. Testing lib/istTime.ts IST conversions and midnight bounds...');
  assert.equal(toIstDatetimeLocalValue(null), '');
  assert.equal(toIstDatetimeLocalValue(undefined), '');
  assert.equal(toIstDatetimeLocalValue('not-a-date'), '');

  // 2026-03-15T18:30:00.000Z === 2026-03-16T00:00:00.000+05:30 (IST midnight)
  assert.equal(toIstDatetimeLocalValue('2026-03-15T18:30:00.000Z'), '2026-03-16T00:00');
  assert.equal(toIstDatetimeLocalValue('2026-03-15T18:29:00.000Z'), '2026-03-15T23:59');

  assert.equal(parseIstDatetimeLocal('2026-03-16T00:00'), '2026-03-15T18:30:00.000Z');
  assert.equal(parseIstDatetimeLocal('2026-03-15T23:59'), '2026-03-15T18:29:00.000Z');
  assert.equal(parseIstDatetimeLocal('2026-02-30T10:00'), null);
  assert.equal(parseIstDatetimeLocal('invalid'), null);
  assert.equal(parseIstDatetimeLocal(''), null);

  for (const istSample of ['2026-03-15T23:59', '2026-03-16T00:00', '2026-03-16T05:30', '2026-12-31T23:59']) {
    const utcIso = parseIstDatetimeLocal(istSample);
    assert.ok(utcIso, `Expected valid ISO string for ${istSample}`);
    assert.equal(toIstDatetimeLocalValue(utcIso), istSample);
  }

  // Day bounds across IST midnight boundary
  const beforeIstMidnight = new Date('2026-03-15T18:29:59.999Z'); // 23:59:59.999 IST on Mar 15
  const atIstMidnight = new Date('2026-03-15T18:30:00.000Z'); // 00:00:00.000 IST on Mar 16
  assert.equal(getIstDateKey(beforeIstMidnight), '2026-03-15');
  assert.equal(getIstDateKey(atIstMidnight), '2026-03-16');
  assert.equal(getIstDateKey(new Date('invalid')), '');

  const boundsMar15 = getIstDayBounds(beforeIstMidnight);
  assert.equal(boundsMar15.dateKey, '2026-03-15');
  assert.equal(boundsMar15.startUtc.toISOString(), '2026-03-14T18:30:00.000Z');
  assert.equal(boundsMar15.endUtc.toISOString(), '2026-03-15T18:29:59.999Z');

  const boundsMar16 = getIstDayBounds(atIstMidnight);
  assert.equal(boundsMar16.dateKey, '2026-03-16');
  assert.equal(boundsMar16.startUtc.toISOString(), '2026-03-15T18:30:00.000Z');
  assert.equal(boundsMar16.endUtc.toISOString(), '2026-03-16T18:29:59.999Z');

  // Regression: null passed to getIstDayBounds must not throw TypeError
  const boundsNull = getIstDayBounds(null as unknown as Date);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(boundsNull.dateKey));

  console.log('2. Testing lib/auth.ts getAuthErrorStatus mapping...');
  assert.equal(getAuthErrorStatus(new Error('UNAUTHORIZED'))?.status, 401);
  assert.equal(getAuthErrorStatus(new Error('SESSION_REVOKED'))?.status, 401);
  assert.equal(getAuthErrorStatus(new Error('FORBIDDEN'))?.status, 403);
  assert.equal(getAuthErrorStatus(new Error('ACCOUNT_LOCKED'))?.status, 403);
  assert.equal(getAuthErrorStatus(new Error('ORGANIZER_NOT_APPROVED'))?.status, 403);
  assert.equal(getAuthErrorStatus(new Error('SOMETHING_ELSE')), null);
  assert.equal(getAuthErrorStatus('UNKNOWN'), null);
  assert.equal(getAuthErrorStatus(null), null);

  console.log('3. Testing lib/validators.ts schemas...');
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'OldPassword!1',
      newPassword: 'NewStrongPassword!1',
      code: '123456',
    }).success,
    true
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'OldPassword!1',
      newPassword: 'weak',
      code: '123456',
    }).success,
    false
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'OldPassword!1',
      newPassword: 'NewStrongPassword!1',
      code: '12ab56',
    }).success,
    false
  );

  assert.equal(
    organizerChangePasswordSchema.safeParse({
      currentPassword: 'OldPassword!1',
      newPassword: 'OrganizerPass!2026',
    }).success,
    true
  );
  for (const badPass of ['short!1A', 'alllowercase123!', 'ALLUPPERCASE123!', 'NoDigitsHere!Aa', 'NoSpecialChar123A']) {
    assert.equal(
      organizerChangePasswordSchema.safeParse({
        currentPassword: 'OldPassword!1',
        newPassword: badPass,
      }).success,
      false,
      `Expected weak password "${badPass}" to fail organizerChangePasswordSchema`
    );
  }

  const parsedDecision = organizerDecisionSchema.parse({
    action: 'approve',
    duty: 'registration_desk',
    permissions: {
      checkin: true,
      viewTeams: true,
      viewContacts: false,
      managePayments: true,
      manageCertificates: true,
    },
    showOnWebsite: true,
  });
  assert.equal(parsedDecision.permissions?.manageCertificates, true);

  assert.equal(
    teamRegistrationSchema.safeParse({
      teamName: 'Solo Squad',
      track: 'Autonomous AI',
      members: [makeValidMember(1)],
      agreeRules: true,
    }).success,
    true
  );
  assert.equal(
    teamRegistrationSchema.safeParse({
      teamName: 'Five Squad',
      track: 'Autonomous AI',
      members: [makeValidMember(1), makeValidMember(2), makeValidMember(3), makeValidMember(4), makeValidMember(5)],
      agreeRules: true,
    }).success,
    true
  );
  assert.equal(
    teamRegistrationSchema.safeParse({
      teamName: 'Empty Squad',
      track: 'Autonomous AI',
      members: [],
      agreeRules: true,
    }).success,
    false
  );

  assert.equal(
    resultsSectionSchema.safeParse({
      published: true,
      heading: 'HackX 2026 Official Results',
      note: 'Final standings verified by jury.',
      entries: [
        {
          rank: '1st Place',
          award: 'Grand Winner',
          teamName: 'VectorForge',
          projectTitle: 'Grid Predictor',
          track: 'Autonomous AI',
          college: 'TEC',
          prize: 'INR 50,000',
        },
      ],
    }).success,
    true
  );
  assert.equal(
    resultsSectionSchema.safeParse({
      published: true,
      heading: '',
      entries: [],
    }).success,
    false
  );

  assert.equal(
    settingsSectionSchema.safeParse({
      registrationOpen: true,
      registrationDeadline: null,
      maxTeams: 100,
      minTeamSize: 2,
      maxTeamSize: 4,
      organizerSignupOpen: true,
      organizerSignupCode: null,
      payment: {
        isPaid: false,
        amount: 0,
        feeMode: 'per_team',
      },
    }).success,
    true
  );
  assert.equal(
    settingsSectionSchema.safeParse({
      registrationOpen: true,
      minTeamSize: 5,
      maxTeamSize: 3,
    }).success,
    false
  );

  console.log('4. Testing lib/csv.ts exportTeamsToCsv formula injection and quoting...');
  const csvOutput = exportTeamsToCsv([
    {
      teamId: 'HACKX-001',
      teamName: '=CMD("calc"), Alpha',
      track: '+Track\nLine2',
      leaderEmail: 'leader@example.com',
      checkedIn: true,
      checkedInAt: '2026-03-16T04:00:00.000Z',
      checkedInBy: { name: 'Desk', role: 'organizer' },
      createdAt: '2026-03-15T12:00:00.000Z',
      members: [
        {
          name: '@Evil "User"',
          registerNumber: '-1001',
          email: '\tleader@example.com',
          phone: '\r9876543210',
          college: 'TEC, Chennai',
          department: 'CSE',
          year: 3,
          isLeader: true,
          present: true,
        },
      ],
    },
  ]);
  const csvLines = csvOutput.split('\r\n');
  assert.ok(csvLines.length >= 2);
  assert.ok(csvOutput.includes('"\'=CMD(""calc""), Alpha"'));
  assert.ok(csvOutput.includes('"\'+Track\nLine2"'));
  assert.ok(csvOutput.includes('"\'@Evil ""User"""'));
  assert.ok(csvOutput.includes('"\'-1001"'));
  assert.ok(csvOutput.includes('"\'\tleader@example.com"'));
  assert.ok(csvOutput.includes('"\'\r9876543210"'));
  assert.ok(csvOutput.includes('"TEC, Chennai"'));

  // Regression: leading whitespace/newline before formula triggers must also be neutralized
  const csvLeadingWs = exportTeamsToCsv([
    {
      teamId: 'HACKX-002',
      teamName: ' =CMD("calc")',
      track: '\n=1+1',
      leaderEmail: 'lead@example.com',
      checkedIn: false,
      members: [
        {
          name: ' +2+2',
          registerNumber: ' -3+3',
          email: ' @SUM(1,2)',
          phone: '9876543210',
          college: 'TEC',
          department: 'CSE',
          year: 2,
          isLeader: true,
          present: false,
        },
      ],
    },
  ]);
  assert.ok(csvLeadingWs.includes('"\' =CMD(""calc"")"'), 'Leading space + "=" must be neutralized in CSV');
  assert.ok(csvLeadingWs.includes('"\'\n=1+1"'), 'Leading newline + "=" must be neutralized in CSV');
  assert.ok(csvLeadingWs.includes('"\' +2+2"'), 'Leading space + "+" must be neutralized in CSV');
  assert.ok(csvLeadingWs.includes('"\' -3+3"'), 'Leading space + "-" must be neutralized in CSV');
  assert.ok(csvLeadingWs.includes('"\' @SUM(1,2)"'), 'Leading space + "@" must be neutralized in CSV');
  assert.equal(sanitizeCsvCell(' =cmd'), '"\' =cmd"');
  assert.equal(sanitizeCsvCell('\n=cmd'), '"\'\n=cmd"');

  console.log('5. Testing lib/imageValidation.ts raster magic bytes and SVG rejection...');
  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const fakePng4ByteBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x41, 0x42, 0x43, 0x44, 0x00, 0x00, 0x00, 0x00]);
  const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  const webpBuf = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
  const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const xmlSvgBuf = Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>');

  assert.equal(isAllowedRasterImageBuffer(pngBuf, 'image/png'), true);
  assert.equal(isAllowedRasterImageBuffer(fakePng4ByteBuf, 'image/png'), false, 'PNG validation must check all 8 signature bytes');
  assert.equal(isAllowedRasterImageBuffer(jpegBuf, 'image/jpeg'), true);
  assert.equal(isAllowedRasterImageBuffer(webpBuf, 'image/webp'), true);
  assert.equal(isAllowedRasterImageBuffer(pngBuf, 'image/jpeg'), false);
  assert.equal(isAllowedRasterImageBuffer(svgBuf, 'image/svg+xml'), false);
  assert.equal(isAllowedRasterImageBuffer(svgBuf, 'image/png'), false);
  assert.equal(isAllowedRasterImageBuffer(xmlSvgBuf, 'image/webp'), false);

  // Regression: screenshot ownership must reject path traversal and nested subpaths
  const validPid = buildPaymentPublicId('google-user-123');
  assert.equal(
    isScreenshotOwnedByUser(`hackathon/hackx-2026/payments/${validPid}`, 'google-user-123', 'hackx-2026'),
    true
  );
  assert.equal(
    isScreenshotOwnedByUser(`hackathon/hackx-2026/payments/../other/${validPid}`, 'google-user-123', 'hackx-2026'),
    false,
    'Path traversal segments must be rejected in isScreenshotOwnedByUser'
  );
  assert.equal(
    isScreenshotOwnedByUser(`hackathon/hackx-2026/payments/nested/${validPid}`, 'google-user-123', 'hackx-2026'),
    false,
    'Unexpected nested folders must be rejected in isScreenshotOwnedByUser'
  );

  console.log('6. Testing lib/tracks.ts slugification & lookup...');
  const trackSlug = slugifyTrackTitle('Autonomous AI & Intelligent Agents');
  assert.equal(trackSlug, 'autonomous-ai-and-intelligent-agents');
  const foundTrack = findTrackBySlug(
    [{ title: 'Autonomous AI & Intelligent Agents', description: 'Agents' }],
    trackSlug
  );
  assert.equal(foundTrack?.index, 0);

  console.log('6b. Testing lib/publicEvent.ts settings allowlist (no organizerSignupCode leak)...');
  const rawSettingsWithSecrets = {
    registrationOpen: true,
    registrationDeadline: '2026-12-30T18:30:00.000Z',
    maxTeams: 120,
    minTeamSize: 2,
    maxTeamSize: 4,
    organizerSignupOpen: true,
    organizerSignupCode: 'SUPER-SECRET-ORG-CODE-999',
    googleFormBackup: {
      enabled: true,
      registrationForm: { formUrl: 'https://docs.google.com/forms/d/e/secret/formResponse' },
    },
    payment: {
      isPaid: true,
      amount: 100,
      feeMode: 'per_member' as const,
      upiId: 'hackx@oksbi',
      upiQrUrl: 'https://res.cloudinary.com/demo/image/upload/qr.png',
      instructions: 'Pay via UPI',
      internalNote: 'PRIVATE-PAYMENT-NOTE',
    },
  } as any;

  const publicPaidSettings = pickPublicEventSettings(rawSettingsWithSecrets);
  const serializedPaid = JSON.stringify(publicPaidSettings);
  assert.equal(serializedPaid.includes('organizerSignupCode'), false, 'organizerSignupCode key must never appear in public settings');
  assert.equal(serializedPaid.includes('SUPER-SECRET-ORG-CODE-999'), false, 'organizerSignupCode value must never appear in public settings');
  assert.equal(serializedPaid.includes('googleFormBackup'), false, 'googleFormBackup must never appear in public settings');
  assert.equal(serializedPaid.includes('PRIVATE-PAYMENT-NOTE'), false, 'Unknown payment keys must never appear in public settings');
  assert.equal(publicPaidSettings.payment.isPaid, true);
  assert.equal(publicPaidSettings.payment.amount, 100);
  assert.equal(publicPaidSettings.payment.feeMode, 'per_member');
  assert.equal(publicPaidSettings.payment.upiId, 'hackx@oksbi');
  assert.equal(publicPaidSettings.payment.upiQrUrl, 'https://res.cloudinary.com/demo/image/upload/qr.png');
  assert.equal(publicPaidSettings.payment.instructions, 'Pay via UPI');

  const publicFreePayment = pickPublicPaymentSettings({
    isPaid: false,
    amount: 250,
    feeMode: 'per_team',
    upiId: 'stale@oksbi',
    upiQrUrl: 'https://res.cloudinary.com/demo/image/upload/stale.png',
    instructions: 'Old instructions',
  });
  assert.deepEqual(publicFreePayment, { isPaid: false, amount: 0, feeMode: 'per_team' });

  const publicSiteRouteSource = fs.readFileSync(
    path.join(process.cwd(), 'app', 'api', 'public', 'site', 'route.ts'),
    'utf8'
  );
  assert.ok(
    publicSiteRouteSource.includes('pickPublicEventSettings'),
    'app/api/public/site/route.ts must sanitize settings through pickPublicEventSettings'
  );
  assert.equal(
    /settings:\s*row\.settings\b/.test(publicSiteRouteSource),
    false,
    'app/api/public/site/route.ts must never return raw row.settings'
  );

  console.log('6c. Testing lib/reviews.ts availability, consent, averages & email redaction...');
  assert.equal(
    getReviewAvailability({
      timer: { status: 'ended' },
      content: { reviewConfig: { enabled: false, onlyAfterEnd: true } },
    }),
    'closed'
  );
  assert.equal(
    getReviewAvailability({
      timer: { status: 'running' },
      content: { reviewConfig: { enabled: true, onlyAfterEnd: true } },
    }),
    'waiting_for_end'
  );
  assert.equal(
    getReviewAvailability({
      timer: { status: 'running' },
      content: { reviewConfig: { enabled: true, onlyAfterEnd: false } },
    }),
    'open'
  );
  assert.equal(
    getReviewAvailability({
      timer: { status: 'ended' },
      content: { reviewConfig: { enabled: true, onlyAfterEnd: true } },
    }),
    'open'
  );

  // Strict consent rule: non-consented reviews NEVER display publicly even if published/featured
  assert.equal(canDisplayReviewPublicly({ allowPublic: false, published: true }), false);
  assert.equal(canDisplayReviewPublicly({ allowPublic: true, published: false }), false);
  assert.equal(canDisplayReviewPublicly({ allowPublic: true, published: true }), true);

  // Averages include hidden participant reviews and exclude manual reviews
  const sampleReviews = [
    {
      id: 'r1',
      participantName: 'Aarav',
      participantEmail: 'aarav@college.edu',
      teamId: 'HACKX-0001',
      teamName: 'Vector',
      college: 'TEC',
      track: 'AI',
      overallRating: 5,
      organizationRating: 4,
      mentorshipRating: 5,
      venueRating: 4,
      highlights: 'Great mentors',
      improvements: 'More sockets',
      feedback: 'Loved the hackathon sprint!',
      displayFeedback: 'Loved the hackathon sprint.',
      allowPublic: true,
      published: true,
      featured: true,
      source: 'participant' as const,
      editedAt: new Date(),
      createdAt: new Date(),
    },
    {
      id: 'r2',
      participantName: 'Meera',
      participantEmail: 'meera@college.edu',
      teamId: 'HACKX-0002',
      teamName: 'Pulse',
      college: 'SSN',
      track: 'FinTech',
      overallRating: 3,
      organizationRating: 4,
      mentorshipRating: 3,
      venueRating: 2,
      highlights: '',
      improvements: 'Wi-Fi',
      feedback: 'Good event overall, Wi-Fi dropped once.',
      displayFeedback: null,
      allowPublic: false,
      published: false,
      featured: false,
      source: 'participant' as const,
      editedAt: null,
      createdAt: new Date(),
    },
    {
      id: 'r3',
      participantName: 'Offline Guest',
      participantEmail: 'manual@college.edu',
      teamId: '',
      teamName: 'Manual Team',
      college: 'SRM',
      track: 'AI',
      overallRating: 1,
      organizationRating: 1,
      mentorshipRating: 1,
      venueRating: 1,
      highlights: '',
      improvements: '',
      feedback: 'Manual entry should not affect participant averages.',
      displayFeedback: null,
      allowPublic: true,
      published: true,
      featured: false,
      source: 'manual' as const,
      editedAt: null,
      createdAt: new Date(),
    },
  ];

  const avgs = computeReviewAverages(sampleReviews);
  assert.equal(avgs.participantCount, 2, 'Manual reviews must be excluded from participantCount');
  assert.equal(avgs.overall, 4, 'Averages must include hidden participant reviews and exclude manual reviews');
  assert.equal(avgs.organization, 4);
  assert.equal(avgs.mentorship, 4);
  assert.equal(avgs.venue, 3);

  const card1 = toPublicReviewCard(sampleReviews[0]);
  assert.equal(JSON.stringify(card1).includes('aarav@college.edu'), false, 'Public review card must never expose email');
  assert.equal(card1.editedByOrganisers, true);
  assert.equal(card1.displayText, 'Loved the hackathon sprint.');
  assert.equal(card1.isManual, false);

  const card3 = toPublicReviewCard(sampleReviews[2]);
  assert.equal(card3.isManual, true);
  assert.equal(card3.editedByOrganisers, false);

  assert.equal(
    participantReviewSubmitSchema.safeParse({
      overallRating: 6,
      organizationRating: 5,
      mentorshipRating: 5,
      venueRating: 5,
      feedback: 'Rating out of bounds should fail',
      allowPublic: true,
    }).success,
    false
  );

  console.log('6d. Testing lib/mailSenders.ts parsing, email selection, and all 5 failover rows...');
  const parsedSenders = parseConfiguredMailSenders({
    SMTP_HOST: 'smtp.gmail.com',
    SMTP_PORT: '465',
    SMTP_USER: 'primary@gmail.com',
    SMTP_PASS: 'app-pass-1',
    SMTP_USER_2: 'backup2@gmail.com',
    SMTP_PASS_2: 'app-pass-2',
    SMTP_LABEL_2: 'Backup Two',
    SMTP_USER_3: 'incomplete@gmail.com',
    // missing SMTP_PASS_3 -> must be skipped
    SMTP_HOST_4: 'smtp.zoho.com',
    SMTP_PORT_4: '587',
    SMTP_USER_4: 'zoho4@example.com',
    SMTP_PASS_4: 'app-pass-4',
  });
  assert.equal(parsedSenders.length, 3);
  assert.equal(parsedSenders[0].user, 'primary@gmail.com');
  assert.equal(parsedSenders[1].host, 'smtp.gmail.com');
  assert.equal(parsedSenders[1].label, 'Backup Two');
  assert.equal(parsedSenders[2].host, 'smtp.zoho.com');
  assert.equal(parsedSenders[2].port, 587);

  // Selection by email (never by index), falling back to slot 1 if removed
  const orderedFrom2 = selectCandidateSenders({
    senders: parsedSenders,
    activeSenderEmail: 'BACKUP2@gmail.com',
    autoFailover: true,
  });
  assert.deepEqual(
    orderedFrom2.map((s) => s.user),
    ['backup2@gmail.com', 'zoho4@example.com', 'primary@gmail.com']
  );
  const fallbackRemoved = selectCandidateSenders({
    senders: parsedSenders,
    activeSenderEmail: 'deleted@gmail.com',
    autoFailover: false,
  });
  assert.deepEqual(
    fallbackRemoved.map((s) => s.user),
    ['primary@gmail.com']
  );

  // Strict SMTP classification (must NOT match loose words like "quota" or "450" alone)
  assert.equal(
    classifySmtpError({ responseCode: 550, response: '550 5.1.1 User unknown; quota note' }).category,
    'invalid_recipient'
  );
  assert.equal(
    classifySmtpError({ responseCode: 550, response: '550 5.4.5 Daily user sending limit exceeded' }).category,
    'daily_limit'
  );
  assert.equal(classifySmtpError({ code: 'EAUTH', responseCode: 535 }).category, 'auth_failed');
  assert.equal(classifySmtpError({ responseCode: 421, response: '421 4.7.0 Try again later' }).category, 'temp_error');
  assert.equal(classifySmtpError({ code: 'ETIMEDOUT', command: 'DATA' }).category, 'delivery_unknown');

  // Mocked-transport failover tests for ALL 5 table rows
  const twoSenders = parsedSenders.slice(0, 2);
  const runMockFailover = async (
    behavior: (senderEmail: string) => Promise<{ messageId?: string }>,
    initialSent: Record<string, number> = {}
  ) => {
    const states = new Map<string, MailSenderStateRecord>();
    const attempted: string[] = [];
    const res = await executeSendWithFailover({
      senders: twoSenders,
      activeSenderEmail: 'primary@gmail.com',
      autoFailover: true,
      dailyLimit: 450,
      recipientCount: 1,
      nowMs: 1_700_000_000_000,
      getSentLast24h: async (email) => initialSent[email] || 0,
      getSenderState: async (email) => states.get(email) || null,
      setSenderState: async (email, patch) => {
        states.set(email, { senderEmail: email, ...patch });
      },
      sendWithSender: async (sender) => {
        attempted.push(sender.user);
        return behavior(sender.user);
      },
    });
    return { res, states, attempted };
  };

  // Row 1: Auth failure -> mark sender 1 broken, try sender 2 -> succeeds
  const row1 = await runMockFailover(async (email) => {
    if (email === 'primary@gmail.com') {
      throw Object.assign(new Error('Invalid login'), { code: 'EAUTH', responseCode: 535 });
    }
    return { messageId: 'msg-auth-failover' };
  });
  assert.equal(row1.res.ok, true);
  assert.equal(row1.res.senderEmail, 'backup2@gmail.com');
  assert.equal(row1.res.failoverUsed, true);
  assert.equal(row1.states.get('primary@gmail.com')?.broken, true);
  assert.deepEqual(row1.attempted, ['primary@gmail.com', 'backup2@gmail.com']);

  // Row 2: 550 5.4.5 daily limit -> long cooldown, try sender 2 -> succeeds
  const row2 = await runMockFailover(async (email) => {
    if (email === 'primary@gmail.com') {
      throw Object.assign(new Error('550 5.4.5 Daily user sending limit exceeded'), {
        responseCode: 550,
        response: '550 5.4.5 Daily user sending limit exceeded',
      });
    }
    return { messageId: 'msg-limit-failover' };
  });
  assert.equal(row2.res.ok, true);
  assert.equal(row2.res.senderEmail, 'backup2@gmail.com');
  assert.equal(row2.states.get('primary@gmail.com')?.broken, false);
  assert.ok((row2.states.get('primary@gmail.com')?.cooldownUntil?.getTime() || 0) > 1_700_000_000_000 + 60 * 60 * 1000);

  // Row 3: Temp rejection (421) -> short cooldown, try sender 2 -> succeeds
  const row3 = await runMockFailover(async (email) => {
    if (email === 'primary@gmail.com') {
      throw Object.assign(new Error('421 Temporary failure'), { responseCode: 421 });
    }
    return { messageId: 'msg-temp-failover' };
  });
  assert.equal(row3.res.ok, true);
  assert.equal(row3.res.senderEmail, 'backup2@gmail.com');
  assert.ok((row3.states.get('primary@gmail.com')?.cooldownUntil?.getTime() || 0) > 1_700_000_000_000);

  // Row 4: Invalid recipient (550 5.1.1) -> fail immediately, NO cooldown, NO retry
  const row4 = await runMockFailover(async () => {
    throw Object.assign(new Error('User unknown'), {
      responseCode: 550,
      response: '550 5.1.1 The email account does not exist',
    });
  });
  assert.equal(row4.res.ok, false);
  assert.equal(row4.res.category, 'invalid_recipient');
  assert.deepEqual(row4.attempted, ['primary@gmail.com']);
  assert.equal(row4.states.has('primary@gmail.com'), false);

  // Row 5: Timeout/drop during DATA -> delivery_unknown, DO NOT retry
  const row5 = await runMockFailover(async () => {
    throw Object.assign(new Error('Socket timeout'), { code: 'ETIMEDOUT', command: 'DATA' });
  });
  assert.equal(row5.res.ok, false);
  assert.equal(row5.res.reason, 'DELIVERY_UNKNOWN');
  assert.deepEqual(row5.attempted, ['primary@gmail.com']);

  // All senders exhausted -> returns DAILY_LIMIT
  const rowAllExhausted = await runMockFailover(
    async () => ({ messageId: 'should-not-run' }),
    { 'primary@gmail.com': 450, 'backup2@gmail.com': 450 }
  );
  assert.equal(rowAllExhausted.res.ok, false);
  assert.equal(rowAllExhausted.res.reason, 'DAILY_LIMIT');
  assert.deepEqual(rowAllExhausted.attempted, []);

  console.log('6e. Testing lib/googleFormBackup.ts URL validation, /edit rejection & safe posting...');
  const validViewForm = normalizeGoogleFormActionUrl(
    'https://docs.google.com/forms/d/e/1FAIpQLSeAbCdEfGhIjKlMnOpQrStUvWxYz123456/viewform'
  );
  assert.equal(validViewForm.ok, true);
  assert.equal(
    validViewForm.formResponseUrl,
    'https://docs.google.com/forms/d/e/1FAIpQLSeAbCdEfGhIjKlMnOpQrStUvWxYz123456/formResponse'
  );

  // Reject /edit links with clear error
  const editLink = normalizeGoogleFormActionUrl(
    'https://docs.google.com/forms/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit'
  );
  assert.equal(editLink.ok, false);
  assert.ok(editLink.error?.toLowerCase().includes('/edit'));

  // Reject non-HTTPS and non-docs.google.com SSRF URLs
  assert.equal(
    normalizeGoogleFormActionUrl('http://docs.google.com/forms/d/e/1FAIpQLSeAbCdEfGhIj/viewform').ok,
    false
  );
  assert.equal(
    normalizeGoogleFormActionUrl('https://evil.example.com/forms/d/e/1FAIpQLSeAbCdEfGhIj/viewform').ok,
    false
  );
  assert.equal(
    normalizeGoogleFormActionUrl('https://docs.google.com.evil.com/forms/d/e/1FAIpQLSeAbCdEfGhIj/viewform').ok,
    false
  );

  // Pre-filled link entry extraction
  const prefilled = parsePrefilledGoogleFormUrl(
    'https://docs.google.com/forms/d/e/1FAIpQLSeAbCdEfGhIjKlMnOpQrStUvWxYz123456/viewform?usp=pp_url&entry.111111=TEAM_ID&entry.222222=TEAM_NAME&ignored=1'
  );
  assert.equal(prefilled.ok, true);
  assert.equal(prefilled.entries?.length, 2);
  assert.equal(prefilled.entries?.[0].entryId, 'entry.111111');
  assert.equal(prefilled.entries?.[1].sampleValue, 'TEAM_NAME');

  // postToGoogleForm: 200 succeeds, 302 redirect fails, invalid URL fails without throwing
  const postOk = await postToGoogleForm(
    validViewForm.formResponseUrl!,
    { 'entry.111111': 'HACKX-0001' },
    (async () => new Response('ok', { status: 200 })) as unknown as typeof fetch
  );
  assert.equal(postOk.ok, true);

  const postRedirect = await postToGoogleForm(
    validViewForm.formResponseUrl!,
    { 'entry.111111': 'HACKX-0001' },
    (async () => new Response('', { status: 302 })) as unknown as typeof fetch
  );
  assert.equal(postRedirect.ok, false);
  assert.equal(postRedirect.status, 302);

  const postInvalid = await postToGoogleForm('https://evil.test/steal', { 'entry.111111': 'X' });
  assert.equal(postInvalid.ok, false);

  console.log('6f. Testing lib/submissions.ts availability, URL safety & validation...');
  const subCfg = normalizeSubmissionConfig({
    enabled: true,
    openAt: '2026-12-27T10:00:00.000Z',
    deadline: '2026-12-28T10:00:00.000Z',
  });
  assert.equal(getSubmissionAvailability(normalizeSubmissionConfig(null)), 'disabled');
  assert.equal(
    getSubmissionAvailability(subCfg, Date.parse('2026-12-27T09:59:00.000Z')),
    'not_open_yet'
  );
  assert.equal(
    getSubmissionAvailability(subCfg, Date.parse('2026-12-27T15:00:00.000Z')),
    'open'
  );
  assert.equal(
    getSubmissionAvailability(subCfg, Date.parse('2026-12-28T10:01:00.000Z')),
    'deadline_passed'
  );
  assert.equal(validateSafeHttpsUrl('javascript:alert(1)').ok, false);
  assert.equal(validateSafeHttpsUrl('http://insecure.example.com').ok, false);
  assert.equal(validateSafeHttpsUrl('https://github.com/hackx/demo').ok, true);
  assert.equal(
    projectSubmissionInputSchema.safeParse({
      projectTitle: 'Grid Sentinel',
      techStack: ['Next.js', 'next.js', 'Postgres'],
      repoUrl: 'https://github.com/team/grid',
    }).success,
    true
  );

  console.log('6g. Testing lib/judging.ts weighted scoring, token hashing & ranking...');
  const jCfg = normalizeJudgingConfig(null);
  assert.equal(
    computeWeightedTotalBps(jCfg.criteria, {
      innovation: 10,
      technical: 10,
      impact: 10,
      presentation: 10,
    }),
    10000
  );
  assert.equal(
    computeWeightedTotalBps(jCfg.criteria, {
      innovation: 5,
      technical: 5,
      impact: 5,
      presentation: 5,
    }),
    5000
  );
  assert.notEqual(hashJudgeToken('abc1234567890123456'), 'abc1234567890123456');
  const ranked = computeRankedTeams({
    teams: [
      { id: 't1', teamId: 'HACKX-0001', teamName: 'Alpha', track: 'AI', college: 'TEC' },
      { id: 't2', teamId: 'HACKX-0002', teamName: 'Beta', track: 'Web3', college: 'MIT' },
    ],
    submissions: [
      { teamRecordId: 't1', projectTitle: 'AlphaBot', submittedAt: '2026-12-28T05:00:00Z' },
      { teamRecordId: 't2', projectTitle: 'BetaChain', submittedAt: '2026-12-28T04:00:00Z' },
    ],
    scores: [
      { teamRecordId: 't1', weightedTotal: 8000, isConflictOfInterest: false },
      { teamRecordId: 't1', weightedTotal: 0, isConflictOfInterest: true },
      { teamRecordId: 't2', weightedTotal: 9000, isConflictOfInterest: false },
    ],
  });
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].teamId, 'HACKX-0002');
  assert.equal(ranked[1].averageBps, 8000);
  const resultEntries = rankedTeamsToResultEntries(ranked);
  assert.equal(resultEntries[0].rank, '1st Place');
  assert.equal(resultEntries[0].projectTitle, 'BetaChain');

  assert.equal(
    judgeSignupSchema.safeParse({
      name: 'Dr. Rao',
      email: 'rao@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    }).success,
    true
  );
  assert.equal(
    judgeLoginSchema.safeParse({ email: 'rao@example.com', password: 'Password123' }).success,
    true
  );
  assert.deepEqual(
    parseScannedTeamQr('https://marvelzhack.vercel.app/checkin?team=hackx-0042&token=abc123'),
    { teamId: 'HACKX-0042', token: 'abc123' }
  );
  assert.deepEqual(parseScannedTeamQr('hackx-0007'), { teamId: 'HACKX-0007' });

  console.log('6h. Testing lib/venueOps.ts checkpoints, entitlement & help tickets...');
  const defaultCps = normalizeDistributionCheckpoints(null);
  assert.equal(defaultCps.length, 4);
  assert.deepEqual(
    computeCheckpointEntitlement(
      { key: 'welcome_kit', label: 'Kit', mode: 'per_team', enabled: true },
      3,
      4
    ),
    { allowedCount: 1, basisLabel: '1 per team' }
  );
  assert.deepEqual(
    computeCheckpointEntitlement(
      { key: 'day1_dinner', label: 'Dinner', mode: 'per_member', enabled: true },
      3,
      4
    ).allowedCount,
    3
  );
  assert.equal(
    helpTicketCreateSchema.safeParse({
      category: 'technical',
      tableNumber: 'Bay A-12',
      description: 'Need help debugging ESP32 Wi-Fi connection',
    }).success,
    true
  );

  console.log('6i. Testing lib/tier3.ts waitlist, roster edit & teammate finder...');
  assert.equal(
    waitlistJoinSchema.safeParse({
      teamName: 'Quantum Builders',
      track: 'AI Agents',
      leaderName: 'Nitish S',
      leaderPhone: '9876543210',
      college: 'TEC',
      memberCount: 3,
    }).success,
    true
  );
  assert.equal(
    canLeaderEditRoster({
      allowRosterEdits: true,
      checkedIn: false,
      registrationDeadline: '2099-01-01T00:00:00.000Z',
    }).allowed,
    true
  );
  assert.equal(
    canLeaderEditRoster({
      allowRosterEdits: true,
      checkedIn: true,
      registrationDeadline: '2099-01-01T00:00:00.000Z',
    }).allowed,
    false
  );
  assert.equal(
    rosterEditPayloadSchema.safeParse({
      members: [
        {
          name: 'Nitish S',
          email: 'leader@example.com',
          phone: '9876543210',
          college: 'TEC',
          department: 'CSE',
          year: '3',
          registerNumber: '21CS001',
        },
      ],
    }).success,
    true
  );
  assert.equal(
    teammatePostSchema.safeParse({
      authorName: 'Ananya R',
      college: 'TEC',
      roleType: 'looking_for_team',
      skills: ['Frontend', 'AI / ML'],
      preferredTrack: 'AI Agents',
      bio: 'Building full-stack React + LLM apps, looking for a backend teammate.',
      contactInfo: '@ananya_dev',
    }).success,
    true
  );

  console.log('6j. Testing lib/opsWebhook.ts URL validation, SSRF blocks & allowlist isolation...');
  assert.equal(
    validateOpsWebhookUrl('https://discord.com/api/webhooks/1234567890/AbCdEfGhIjKlMnOpQrSt').provider,
    'discord'
  );
  assert.equal(
    validateOpsWebhookUrl('https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXX').provider,
    'slack'
  );
  assert.equal(validateOpsWebhookUrl('http://discord.com/api/webhooks/123/abc').ok, false);
  assert.equal(validateOpsWebhookUrl('https://evil.example.com/api/webhooks/123/abc').ok, false);
  assert.equal(validateOpsWebhookUrl('https://169.254.169.254/latest/meta-data').ok, false);
  const discordPayload = formatOpsWebhookBody('discord', {
    eventName: 'HackX 2026',
    title: 'New Team Registered',
    summary: 'Alpha registered for AI track.',
  });
  assert.ok(Array.isArray(discordPayload.embeds));
  const slackPayload = formatOpsWebhookBody('slack', {
    eventName: 'HackX 2026',
    title: 'New Team Registered',
    summary: 'Alpha registered for AI track.',
  });
  assert.equal(typeof slackPayload.text, 'string');
  const webhookSendOk = await postOpsWebhook(
    'https://discord.com/api/webhooks/1234567890/AbCdEfGhIjKlMnOpQrSt',
    { eventName: 'HackX 2026', title: 'Test', summary: 'Hello' },
    (async () => new Response(null, { status: 204 })) as unknown as typeof fetch
  );
  assert.equal(webhookSendOk.ok, true);
  const leakedCheck = pickPublicEventSettings({
    opsWebhook: {
      enabled: true,
      webhookUrl: 'https://discord.com/api/webhooks/1234567890/SECRET_TOKEN',
      events: {
        teamRegistered: true,
        paymentSubmitted: true,
        helpTicketOpened: true,
        lowSmtpQuota: true,
      },
    },
  });
  assert.equal('opsWebhook' in leakedCheck, false);

  console.log('6k. Testing lib/visualQr.ts & lib/visualQrServer.ts styled SVG, artwork subject mask, contrast & PNG...');
  const {
    buildVisualQrSvg,
    computeSubjectInfluence,
    DEFAULT_QR_DESIGN,
    getQrContrastRatio,
    normalizeQrDesign,
    qrDesignSchema,
  } = await import('../lib/visualQr');
  const { generateStyledQrPngBuffer } = await import('../lib/visualQrServer');

  assert.equal(qrDesignSchema.safeParse(DEFAULT_QR_DESIGN).success, true);
  assert.equal(
    qrDesignSchema.safeParse({ ...DEFAULT_QR_DESIGN, fgColor: 'not-a-hex' }).success,
    false
  );
  assert.equal(
    qrDesignSchema.safeParse({ ...DEFAULT_QR_DESIGN, customLogoUrl: 'http://insecure.local/a.png' })
      .success,
    false
  );
  assert.equal(
    qrDesignSchema.safeParse({
      ...DEFAULT_QR_DESIGN,
      backgroundImageUrl: 'http://insecure.local/bg.png',
    }).success,
    false
  );
  assert.equal(
    qrDesignSchema.safeParse({
      ...DEFAULT_QR_DESIGN,
      backgroundImageUrl: 'https://res.cloudinary.com/demo/image/upload/sample.png',
      presentationMode: 'stamp',
      imageZoom: 1.35,
      imagePosX: -10,
      imagePosY: 12,
      imageBrightness: 1.1,
      imageContrast: 1.15,
      imageSaturation: 0.9,
      imageOpacity: 0.85,
      subjectArea: 'ellipse',
      subjectPosX: 0,
      subjectPosY: 5,
      subjectWidth: 60,
      subjectHeight: 70,
      subjectSoftEdge: 40,
      dotsOnSubject: 35,
      dotsOnBackground: 100,
      scanProtection: 65,
    }).success,
    true
  );
  assert.ok(getQrContrastRatio('#141923', '#FFFFFF') > 15);
  assert.ok(getQrContrastRatio('#CCCCCC', '#DDDDDD') < 2);

  // Subject influence mask checks (center = 1, far corner = 0, off = 0)
  const maskDesign = normalizeQrDesign({
    subjectArea: 'ellipse',
    subjectPosX: 0,
    subjectPosY: 0,
    subjectWidth: 50,
    subjectHeight: 50,
    subjectSoftEdge: 30,
  });
  assert.equal(computeSubjectInfluence(0.5, 0.5, maskDesign), 1);
  assert.equal(computeSubjectInfluence(0.02, 0.02, maskDesign), 0);
  assert.equal(
    computeSubjectInfluence(0.5, 0.5, normalizeQrDesign({ subjectArea: 'off' })),
    0
  );

  for (const dotStyle of ['square', 'rounded', 'dots', 'diamond', 'classy'] as const) {
    const svg = buildVisualQrSvg({
      data: 'https://marvelzhack.vercel.app/checkin?team=HACKX-0001&token=abc123',
      design: {
        ...DEFAULT_QR_DESIGN,
        dotStyle,
        eyeStyle: 'rounded',
        useGradient: true,
        frameStyle: 'badge_bottom',
        frameLabel: 'SCAN AT DESK',
        centerMode: 'monogram',
        monogramText: 'HX26',
      },
      size: 280,
    });
    assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'));
    assert.ok(svg.includes('SCAN AT DESK'));
    assert.ok(svg.includes('HX26'));
  }

  // Artwork mode SVG with subject outline (preview-only)
  const tinyPngDataUri =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const artworkSvg = buildVisualQrSvg({
    data: 'https://marvelzhack.vercel.app/checkin?team=HACKX-0001&token=abc123',
    design: {
      ...DEFAULT_QR_DESIGN,
      presentationMode: 'stamp',
      subjectArea: 'ellipse',
      dotsOnSubject: 40,
      dotsOnBackground: 100,
      scanProtection: 60,
    },
    backgroundImageDataUri: tinyPngDataUri,
    showSubjectOutline: true,
    size: 280,
  });
  assert.ok(artworkSvg.includes('vqr-art-clip'));
  assert.ok(artworkSvg.includes('stroke-dasharray="6 4"'));

  const styledPng = await generateStyledQrPngBuffer({
    data: 'https://marvelzhack.vercel.app/checkin?team=HACKX-0001&token=abc123',
    design: DEFAULT_QR_DESIGN,
    size: 240,
  });
  assert.ok(Buffer.isBuffer(styledPng) && styledPng.length > 500);
  // Verify PNG magic bytes: 89 50 4E 47
  assert.equal(styledPng[0], 0x89);
  assert.equal(styledPng[1], 0x50);
  assert.equal(styledPng[2], 0x4e);
  assert.equal(styledPng[3], 0x47);

  console.log('6l. Testing db/index.ts SSL URL normalization & lib/fetchSafe.ts timeout...');
  const { normalizeDatabaseUrlSsl } = await import('../db/index');
  const { fetchWithTimeout } = await import('../lib/fetchSafe');

  assert.equal(
    normalizeDatabaseUrlSsl('postgresql://u:p@ep.neon.tech/neondb?sslmode=require'),
    'postgresql://u:p@ep.neon.tech/neondb?sslmode=verify-full'
  );
  assert.equal(
    normalizeDatabaseUrlSsl('postgresql://u:p@ep.neon.tech/neondb?uselibpqcompat=true&sslmode=require'),
    'postgresql://u:p@ep.neon.tech/neondb?uselibpqcompat=true&sslmode=require'
  );
  assert.equal(
    normalizeDatabaseUrlSsl('postgresql://u:p@ep.neon.tech/neondb?sslmode=verify-full'),
    'postgresql://u:p@ep.neon.tech/neondb?sslmode=verify-full'
  );
  assert.equal(typeof fetchWithTimeout, 'function');

  console.log('7. Running static hygiene scan (0 native select, 0 emojis, 0 em/en-dashes)...');
  const rootDir = process.cwd();
  const scanDirs = ['app', 'components', 'lib', 'scripts'];
  const allFiles: string[] = [];
  for (const dir of scanDirs) {
    walkSourceFiles(path.join(rootDir, dir), allFiles);
  }

  const nativeSelectRegex = new RegExp('<' + 'select\\b', 'i');
  const dashRegex = /[\u2013\u2014]/;
  const emojiRegex = new RegExp(
    '[\\u2713\\u2605\\u26b0\\u2705\\u274c\\u23f3\\u{2600}-\\u{27BF}\\u{1F000}-\\u{1FAFF}]|[\\u00a9\\u00ae\\u2122]\\ufe0f',
    'u'
  );

  const violations: string[] = [];
  for (const filePath of allFiles) {
    const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (nativeSelectRegex.test(line)) {
        violations.push(`Native select tag in ${rel}:${i + 1}`);
      }
      if (dashRegex.test(line)) {
        violations.push(`Em/en-dash in ${rel}:${i + 1}`);
      }
      if (emojiRegex.test(line)) {
        violations.push(`Emoji/pictograph in ${rel}:${i + 1}`);
      }
    }
  }

  assert.equal(
    violations.length,
    0,
    `Static hygiene violations found:\n${violations.join('\n')}`
  );

  console.log(`ALL AUDIT & STATIC HYGIENE CHECKS PASSED (${allFiles.length} files scanned).`);
}

runAuditChecks().catch((err) => {
  console.error('Audit test failed:', err);
  process.exit(1);
});
