'use client';

export interface ExecutiveSummaryReport {
  eventId: string;
  eventName: string;
  eventSlug?: string;
  venueName?: string;
  generatedAt: string;
  totalMembers?: number;
  presentMembers?: number;
  funnel: {
    registered: number;
    verified: number;
    checkedIn: number;
    submitted: number;
    judged: number;
  };
  trackBreakdown: Array<{
    track: string;
    registered: number;
    checkedIn: number;
    submitted: number;
  }>;
  topColleges: Array<{
    college: string;
    teamCount: number;
    participantCount: number;
  }>;
  paymentSummary: {
    isPaid?: boolean;
    verifiedCount: number;
    pendingCount?: number;
    rejectedCount?: number;
    freeCount?: number;
    totalRevenueInr: number;
  };
  distributionSummary: Array<{
    key: string;
    label: string;
    mode: 'per_team' | 'per_member';
    teamsRedeemed: number;
    totalServings: number;
  }>;
  helpTickets: {
    total: number;
    resolved: number;
    open?: number;
    claimed?: number;
  };
  certificates: {
    issued: number;
    downloaded: number;
    totalDownloads?: number;
    revoked?: number;
  };
  reviews: {
    count: number;
    averageOverallRating: number;
    averageOrganizationRating?: number;
    averageMentorshipRating?: number;
    averageVenueRating?: number;
  };
  winners: Array<{
    rank: string;
    award: string;
    teamName: string;
    projectTitle?: string;
    track?: string;
    college?: string;
    prize?: string;
  }>;
}

function formatNumber(n: number): string {
  return Number(n || 0).toLocaleString('en-IN');
}

function formatPct(part: number, whole: number): string {
  if (!whole || whole <= 0) return '0%';
  return `${Math.round((part / whole) * 100)}%`;
}

function formatIstDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    })} IST`;
  } catch {
    return iso;
  }
}

function truncateText(text: string, maxLen: number): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 3))}...`;
}

/**
 * Generates a branded A4 Portrait Executive Summary PDF suitable for
 * college Deans, IQAC documentation, and event sponsors.
 * Dynamically imports jspdf inside the function to keep initial bundles lean.
 */
export async function generateExecutiveReportPdf(
  report: ExecutiveSummaryReport
): Promise<void> {
  const { jsPDF } = await import('jspdf');

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const pageH = 297;
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  const footerGuardY = pageH - 18;

  const INK: [number, number, number] = [15, 23, 42];
  const MUTED: [number, number, number] = [100, 116, 139];
  const BORDER: [number, number, number] = [226, 232, 240];
  const SURFACE: [number, number, number] = [248, 250, 252];
  const ACCENT: [number, number, number] = [234, 88, 12];
  const DARK_BG: [number, number, number] = [10, 11, 15];
  const EMERALD: [number, number, number] = [16, 185, 129];

  let cursorY = 14;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > footerGuardY) {
      doc.addPage();
      cursorY = 16;
    }
  };

  const drawSectionHeading = (num: string, title: string, subtitle?: string) => {
    ensureSpace(18);
    doc.setFillColor(...ACCENT);
    doc.rect(marginX, cursorY, 3, 6.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...INK);
    doc.text(`${num}. ${title}`, marginX + 6, cursorY + 5);

    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED);
      doc.text(subtitle, marginX + 6, cursorY + 10);
      cursorY += 14;
    } else {
      cursorY += 10;
    }
  };

  // --- Header Banner ---
  const bannerH = 38;
  doc.setFillColor(...DARK_BG);
  doc.roundedRect(marginX, cursorY, contentW, bannerH, 3, 3, 'F');

  doc.setFillColor(...ACCENT);
  doc.rect(marginX, cursorY, contentW, 2.5, 'F');

  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(251, 146, 60);
  doc.text('EXECUTIVE POST-EVENT SUMMARY REPORT', marginX + 8, cursorY + 11);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text(truncateText(report.eventName || 'Hackathon Event', 48), marginX + 8, cursorY + 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const metaParts = [
    report.venueName ? `Venue: ${truncateText(report.venueName, 45)}` : '',
    `Generated: ${formatIstDateTime(report.generatedAt)}`,
  ].filter(Boolean);
  doc.text(metaParts.join('  |  '), marginX + 8, cursorY + 30);

  cursorY += bannerH + 8;

  // --- KPI Executive Strip (4 cards) ---
  const cardGap = 4;
  const cardW = (contentW - cardGap * 3) / 4;
  const cardH = 24;
  const kpis = [
    {
      label: 'REGISTERED TEAMS',
      value: formatNumber(report.funnel.registered),
      sub:
        typeof report.totalMembers === 'number'
          ? `${formatNumber(report.totalMembers)} participants`
          : `${formatNumber(report.funnel.verified)} verified`,
    },
    {
      label: 'DESK CHECK-IN',
      value: `${formatNumber(report.funnel.checkedIn)}`,
      sub: `${formatPct(report.funnel.checkedIn, report.funnel.registered)} attendance`,
    },
    {
      label: 'SUBMISSIONS / JUDGED',
      value: `${formatNumber(report.funnel.submitted)} / ${formatNumber(report.funnel.judged)}`,
      sub: `${formatPct(report.funnel.submitted, Math.max(1, report.funnel.checkedIn))} of checked-in`,
    },
    {
      label: 'VERIFIED REVENUE',
      value: `INR ${formatNumber(report.paymentSummary.totalRevenueInr)}`,
      sub: `${formatNumber(report.paymentSummary.verifiedCount)} paid verified`,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (cardW + cardGap);
    doc.setFillColor(...SURFACE);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(x, cursorY, cardW, cardH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(kpi.label, x + 3.5, cursorY + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...INK);
    doc.text(kpi.value, x + 3.5, cursorY + 14.5, { maxWidth: cardW - 7 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(kpi.sub, x + 3.5, cursorY + 20.5, { maxWidth: cardW - 7 });
  });

  cursorY += cardH + 10;

  // --- Section 1: Conversion Funnel ---
  drawSectionHeading(
    '1',
    'Participation & Conversion Funnel',
    'Progression from registration through payment verification, check-in, submission, and judging.'
  );

  const funnelStages = [
    { label: 'Registered Teams', value: report.funnel.registered },
    { label: 'Verified / Free Teams', value: report.funnel.verified },
    { label: 'Checked-In at Venue', value: report.funnel.checkedIn },
    { label: 'Projects Submitted', value: report.funnel.submitted },
    { label: 'Projects Judged', value: report.funnel.judged },
  ];
  const funnelBase = Math.max(1, report.funnel.registered);

  for (const stage of funnelStages) {
    ensureSpace(10);
    const pct = Math.min(100, Math.round((stage.value / funnelBase) * 100));
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    doc.text(stage.label, marginX, cursorY + 3.5);

    const barX = marginX + 52;
    const barW = contentW - 84;
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(barX, cursorY, barW, 4.5, 1.5, 1.5, 'F');

    if (pct > 0) {
      doc.setFillColor(...ACCENT);
      doc.roundedRect(barX, cursorY, Math.max(2, (barW * pct) / 100), 4.5, 1.5, 1.5, 'F');
    }

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK);
    doc.text(`${formatNumber(stage.value)} (${pct}%)`, pageW - marginX, cursorY + 3.5, {
      align: 'right',
    });
    cursorY += 8;
  }

  cursorY += 4;

  // --- Section 2: Track Breakdown ---
  drawSectionHeading(
    '2',
    'Innovation Tracks Breakdown',
    'Team registrations, attendance, and final submissions per track.'
  );

  if (report.trackBreakdown.length === 0) {
    ensureSpace(10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('No track data recorded for this edition.', marginX, cursorY + 4);
    cursorY += 10;
  } else {
    const drawTrackHeader = () => {
      doc.setFillColor(...SURFACE);
      doc.setDrawColor(...BORDER);
      doc.rect(marginX, cursorY, contentW, 7.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text('TRACK', marginX + 3, cursorY + 5);
      doc.text('REGISTERED', marginX + 110, cursorY + 5, { align: 'right' });
      doc.text('CHECKED IN', marginX + 138, cursorY + 5, { align: 'right' });
      doc.text('SUBMITTED', marginX + 164, cursorY + 5, { align: 'right' });
      doc.text('SHARE', pageW - marginX - 3, cursorY + 5, { align: 'right' });
      cursorY += 7.5;
    };

    ensureSpace(16);
    drawTrackHeader();

    for (const row of report.trackBreakdown) {
      if (cursorY + 7.5 > footerGuardY) {
        doc.addPage();
        cursorY = 16;
        drawTrackHeader();
      }
      doc.setDrawColor(...BORDER);
      doc.line(marginX, cursorY + 7, pageW - marginX, cursorY + 7);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...INK);
      doc.text(truncateText(row.track, 48), marginX + 3, cursorY + 5);

      doc.setFont('courier', 'normal');
      doc.text(formatNumber(row.registered), marginX + 110, cursorY + 5, { align: 'right' });
      doc.text(formatNumber(row.checkedIn), marginX + 138, cursorY + 5, { align: 'right' });
      doc.text(formatNumber(row.submitted), marginX + 164, cursorY + 5, { align: 'right' });
      doc.text(formatPct(row.registered, report.funnel.registered), pageW - marginX - 3, cursorY + 5, {
        align: 'right',
      });
      cursorY += 7;
    }
    cursorY += 6;
  }

  // --- Section 3: Top Participating Colleges ---
  drawSectionHeading(
    '3',
    'Top Participating Institutions',
    'Colleges ranked by participating teams and total student headcount.'
  );

  if (report.topColleges.length === 0) {
    ensureSpace(10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('No college participation data recorded.', marginX, cursorY + 4);
    cursorY += 10;
  } else {
    const drawCollegeHeader = () => {
      doc.setFillColor(...SURFACE);
      doc.setDrawColor(...BORDER);
      doc.rect(marginX, cursorY, contentW, 7.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text('#', marginX + 3, cursorY + 5);
      doc.text('COLLEGE / INSTITUTION', marginX + 12, cursorY + 5);
      doc.text('TEAMS', marginX + 148, cursorY + 5, { align: 'right' });
      doc.text('PARTICIPANTS', pageW - marginX - 3, cursorY + 5, { align: 'right' });
      cursorY += 7.5;
    };

    ensureSpace(16);
    drawCollegeHeader();

    report.topColleges.forEach((col, idx) => {
      if (cursorY + 7.5 > footerGuardY) {
        doc.addPage();
        cursorY = 16;
        drawCollegeHeader();
      }
      doc.setDrawColor(...BORDER);
      doc.line(marginX, cursorY + 7, pageW - marginX, cursorY + 7);

      doc.setFont('courier', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED);
      doc.text(String(idx + 1), marginX + 3, cursorY + 5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...INK);
      doc.text(truncateText(col.college, 64), marginX + 12, cursorY + 5);

      doc.setFont('courier', 'normal');
      doc.text(formatNumber(col.teamCount), marginX + 148, cursorY + 5, { align: 'right' });
      doc.text(formatNumber(col.participantCount), pageW - marginX - 3, cursorY + 5, {
        align: 'right',
      });
      cursorY += 7;
    });
    cursorY += 6;
  }

  // --- Section 4: Payments, Help Desk, Certificates & Feedback ---
  drawSectionHeading(
    '4',
    'Operations, Finance & Quality Metrics',
    'Summary of payment verification, help desk SLA, certificates, and participant satisfaction.'
  );

  ensureSpace(46);
  const boxGap = 4;
  const halfW = (contentW - boxGap) / 2;
  const boxH = 38;

  // Box A: Finance & Payments
  doc.setFillColor(...SURFACE);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(marginX, cursorY, halfW, boxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  doc.text('Payment & Revenue Summary', marginX + 4, cursorY + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(`Verified Paid Teams: ${formatNumber(report.paymentSummary.verifiedCount)}`, marginX + 4, cursorY + 14);
  doc.text(
    `Pending / Rejected: ${formatNumber(report.paymentSummary.pendingCount ?? 0)} / ${formatNumber(report.paymentSummary.rejectedCount ?? 0)}`,
    marginX + 4,
    cursorY + 20
  );
  doc.text(`Free Registrations: ${formatNumber(report.paymentSummary.freeCount ?? 0)}`, marginX + 4, cursorY + 26);

  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...EMERALD);
  doc.text(`Total Revenue: INR ${formatNumber(report.paymentSummary.totalRevenueInr)}`, marginX + 4, cursorY + 34);

  // Box B: Help Desk & Certificates
  const rightX = marginX + halfW + boxGap;
  doc.setFillColor(...SURFACE);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(rightX, cursorY, halfW, boxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  doc.text('Support, Certificates & Reviews', rightX + 4, cursorY + 7);

  const ticketRate = formatPct(report.helpTickets.resolved, report.helpTickets.total);
  const certRate = formatPct(report.certificates.downloaded, report.certificates.issued);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(
    `Help Tickets: ${formatNumber(report.helpTickets.resolved)} / ${formatNumber(report.helpTickets.total)} resolved (${ticketRate})`,
    rightX + 4,
    cursorY + 14
  );
  doc.text(
    `Certificates: ${formatNumber(report.certificates.issued)} issued, ${formatNumber(report.certificates.downloaded)} downloaded (${certRate})`,
    rightX + 4,
    cursorY + 20
  );
  doc.text(
    `Participant Reviews: ${formatNumber(report.reviews.count)} submitted`,
    rightX + 4,
    cursorY + 26
  );

  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...ACCENT);
  doc.text(
    report.reviews.count > 0
      ? `Avg Overall Rating: ${report.reviews.averageOverallRating.toFixed(2)} / 5.00`
      : 'Avg Overall Rating: N/A',
    rightX + 4,
    cursorY + 34
  );

  cursorY += boxH + 8;

  // --- Section 5: Venue Distribution Checkpoints ---
  if (report.distributionSummary.length > 0) {
    drawSectionHeading(
      '5',
      'Venue Distribution Checkpoints',
      'Meals, welcome kits, and swag redemptions recorded by organizers.'
    );

    const drawDistHeader = () => {
      doc.setFillColor(...SURFACE);
      doc.setDrawColor(...BORDER);
      doc.rect(marginX, cursorY, contentW, 7.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text('CHECKPOINT', marginX + 3, cursorY + 5);
      doc.text('MODE', marginX + 106, cursorY + 5);
      doc.text('TEAMS REDEEMED', marginX + 150, cursorY + 5, { align: 'right' });
      doc.text('TOTAL SERVINGS', pageW - marginX - 3, cursorY + 5, { align: 'right' });
      cursorY += 7.5;
    };

    ensureSpace(16);
    drawDistHeader();

    for (const cp of report.distributionSummary) {
      if (cursorY + 7.5 > footerGuardY) {
        doc.addPage();
        cursorY = 16;
        drawDistHeader();
      }
      doc.setDrawColor(...BORDER);
      doc.line(marginX, cursorY + 7, pageW - marginX, cursorY + 7);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...INK);
      doc.text(truncateText(cp.label, 48), marginX + 3, cursorY + 5);

      doc.setFont('courier', 'normal');
      doc.setTextColor(...MUTED);
      doc.text(cp.mode === 'per_member' ? 'Per Member' : 'Per Team', marginX + 106, cursorY + 5);

      doc.setTextColor(...INK);
      doc.text(formatNumber(cp.teamsRedeemed), marginX + 150, cursorY + 5, { align: 'right' });
      doc.text(formatNumber(cp.totalServings), pageW - marginX - 3, cursorY + 5, { align: 'right' });
      cursorY += 7;
    }
    cursorY += 6;
  }

  // --- Section 6: Official Winners & Standings ---
  if (report.winners.length > 0) {
    const sectionNum = report.distributionSummary.length > 0 ? '6' : '5';
    drawSectionHeading(
      sectionNum,
      'Official Winners & Standings',
      'Published jury results and award recipients.'
    );

    const drawWinnersHeader = () => {
      doc.setFillColor(...SURFACE);
      doc.setDrawColor(...BORDER);
      doc.rect(marginX, cursorY, contentW, 7.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text('RANK / AWARD', marginX + 3, cursorY + 5);
      doc.text('TEAM & PROJECT', marginX + 54, cursorY + 5);
      doc.text('TRACK / COLLEGE', marginX + 124, cursorY + 5);
      doc.text('PRIZE', pageW - marginX - 3, cursorY + 5, { align: 'right' });
      cursorY += 7.5;
    };

    ensureSpace(16);
    drawWinnersHeader();

    for (const w of report.winners) {
      if (cursorY + 11 > footerGuardY) {
        doc.addPage();
        cursorY = 16;
        drawWinnersHeader();
      }
      doc.setDrawColor(...BORDER);
      doc.line(marginX, cursorY + 10, pageW - marginX, cursorY + 10);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...INK);
      doc.text(truncateText(w.rank || '-', 20), marginX + 3, cursorY + 4.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(truncateText(w.award || '', 24), marginX + 3, cursorY + 8.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...INK);
      doc.text(truncateText(w.teamName || '-', 32), marginX + 54, cursorY + 4.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(truncateText(w.projectTitle || '', 34), marginX + 54, cursorY + 8.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...INK);
      doc.text(truncateText(w.track || '-', 22), marginX + 124, cursorY + 4.5);
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(truncateText(w.college || '', 24), marginX + 124, cursorY + 8.5);

      doc.setFont('courier', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...ACCENT);
      doc.text(truncateText(w.prize || '-', 18), pageW - marginX - 3, cursorY + 6, {
        align: 'right',
      });
      cursorY += 10;
    }
  }

  // --- Page Footers ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER);
    doc.line(marginX, pageH - 13, pageW - marginX, pageH - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(
      `${truncateText(report.eventName || 'Hackathon', 45)} | Executive Summary Report`,
      marginX,
      pageH - 8
    );
    doc.text(`Page ${p} of ${totalPages}`, pageW - marginX, pageH - 8, { align: 'right' });
  }

  const rawSlug = report.eventSlug || report.eventName || 'hackathon';
  const safeSlug =
    rawSlug
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'hackathon';
  doc.save(`${safeSlug}-executive-report.pdf`);
}
