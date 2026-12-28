import { type EmailTemplateKey } from './dbHelpers';
import { type emailTemplates } from '@/db';

export type IEmailTemplate = typeof emailTemplates.$inferSelect;

export const ALLOWED_PLACEHOLDERS = [
  'eventName',
  'teamName',
  'teamId',
  'leaderName',
  'memberName',
  'track',
  'venueName',
  'venueAddress',
  'eventDate',
  'ticketLink',
  'siteUrl',
] as const;

export type PlaceholderKey = (typeof ALLOWED_PLACEHOLDERS)[number];

export function escapeHtml(input: unknown): string {
  const str = String(input ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttrUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) {
    return null;
  }
  return escapeHtml(trimmed);
}

/**
 * Renders inline markdown safely after escaping all raw HTML.
 * Supports only: **strong**, *em*, `code` (rendered as <strong>), and [text](https://...) links.
 */
function renderInlineSafe(rawLine: string): string {
  const linkPlaceholders: string[] = [];
  const cleaned = rawLine.replace(/\u0000/g, '');

  // Tokenize markdown links [label](https://...) BEFORE escaping/inline formatting
  // so '&' in URLs is escaped once and bold/italic/code regexes cannot corrupt hrefs.
  const withPlaceholders = cleaned.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, rawLabel, rawUrl) => {
    const safeUrl = escapeAttrUrl(rawUrl);
    const escapedLabel = escapeHtml(rawLabel);
    const token = `\u0000LINK${linkPlaceholders.length}\u0000`;
    if (!safeUrl) {
      linkPlaceholders.push(escapedLabel);
    } else {
      linkPlaceholders.push(
        `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#0B1F3A;font-weight:700;text-decoration:underline;">${escapedLabel}</a>`
      );
    }
    return token;
  });

  let escaped = escapeHtml(withPlaceholders);

  // Bold **text**
  escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  // Italic *text*
  escaped = escaped.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');

  // Inline code `text` -> styled strong span (no raw HTML)
  escaped = escaped.replace(
    /`([^`]+)`/g,
    '<strong style="font-family:monospace;background:#eef2f7;padding:1px 4px;border-radius:3px;">$1</strong>'
  );

  return escaped.replace(/\u0000LINK(\d+)\u0000/g, (_m, idx) => linkPlaceholders[Number(idx)] ?? '');
}

/**
 * Strict allowlist Markdown-to-HTML renderer:
 * Only emits: p, br, strong, em, ul, ol, li, a (https only), h2, h3.
 * Raw HTML, scripts, styles, and inline images are escaped as plain text.
 */
export function renderSafeMarkdownToHtml(markdown: string): string {
  if (!markdown || !markdown.trim()) return '';

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const htmlParts: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      htmlParts.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      htmlParts.push('</ol>');
      inOl = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeLists();
      continue;
    }

    if (line.startsWith('### ')) {
      closeLists();
      htmlParts.push(
        `<h3 style="margin:14px 0 6px;font-size:15px;line-height:1.4;color:#0B1F3A;font-weight:700;">${renderInlineSafe(line.slice(4))}</h3>`
      );
      continue;
    }

    if (line.startsWith('## ')) {
      closeLists();
      htmlParts.push(
        `<h2 style="margin:16px 0 8px;font-size:17px;line-height:1.35;color:#0B1F3A;font-weight:700;">${renderInlineSafe(line.slice(3))}</h2>`
      );
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul style="margin:8px 0 12px;padding-left:20px;color:#1e293b;">');
        inUl = true;
      }
      htmlParts.push(
        `<li style="margin:4px 0;font-size:14px;line-height:1.55;">${renderInlineSafe(line.replace(/^[-*]\s+/, ''))}</li>`
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlParts.push('<ol style="margin:8px 0 12px;padding-left:20px;color:#1e293b;">');
        inOl = true;
      }
      htmlParts.push(
        `<li style="margin:4px 0;font-size:14px;line-height:1.55;">${renderInlineSafe(line.replace(/^\d+\.\s+/, ''))}</li>`
      );
      continue;
    }

    closeLists();
    htmlParts.push(
      `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#1e293b;">${renderInlineSafe(line)}</p>`
    );
  }

  closeLists();
  return htmlParts.join('\n');
}

export function stripMarkdownToText(markdown: string): string {
  return markdown
    .replace(/\r\n/g, '\n')
    .replace(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/gi, '$1 ($2)')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,3}\s+/gm, '');
}

export function findUnknownPlaceholders(texts: string[]): string[] {
  const allowedSet = new Set<string>(ALLOWED_PLACEHOLDERS);
  const unknown = new Set<string>();
  const regex = /\{\{([a-zA-Z0-9_]+)\}\}/g;

  for (const text of texts) {
    if (!text) continue;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (!allowedSet.has(match[1])) {
        unknown.add(match[1]);
      }
    }
  }
  return Array.from(unknown);
}

/**
 * Replaces {{key}} placeholders. Unknown placeholders become "".
 * Note: For HTML/markdown contexts, values are NOT HTML-escaped here because
 * renderSafeMarkdownToHtml() escapes the entire string; for direct HTML attributes/headings
 * we call escapeHtml() explicitly on the interpolated result.
 */
function interpolateRaw(
  templateText: string,
  values: Record<PlaceholderKey, string>
): string {
  if (!templateText) return '';
  return templateText.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_m, key) => {
    return Object.prototype.hasOwnProperty.call(values, key)
      ? values[key as PlaceholderKey]
      : '';
  });
}

export interface RenderEmailParams {
  template: Pick<
    IEmailTemplate,
    | 'key'
    | 'subject'
    | 'heading'
    | 'bodyMarkdown'
    | 'footerText'
    | 'bannerImageUrl'
    | 'sections'
    | 'rulesNoteMarkdown'
  >;
  event: {
    name?: string;
    content?: {
      heroTitle?: string;
      venueName?: string;
      venueAddress?: string;
    };
    timer?: {
      scheduledStart?: Date | string | null;
    };
    emailSettings?: {
      eventDateText?: string;
    };
  };
  team: {
    teamId: string;
    teamName: string;
    track: string;
    checkinToken: string;
    members: {
      name: string;
      college?: string;
      department?: string;
      year?: string | number;
      isLeader?: boolean;
    }[];
  };
  recipientName?: string;
  ticketLinkOverride?: string;
  siteUrl: string;
  qrSrc?: string; // e.g. 'cid:ticket-qr' or data URL in browser preview
}

export interface RenderedEmailOutput {
  subject: string;
  html: string;
  text: string;
  unknownPlaceholders: string[];
}

export function renderEmailFromTemplate(params: RenderEmailParams): RenderedEmailOutput {
  const { template, event, team, siteUrl, qrSrc = 'cid:ticket-qr' } = params;
  const eventName = event.content?.heroTitle || event.name || 'HACKX 2026';
  const leader = team.members.find((m) => m.isLeader) || team.members[0];
  const leaderName = leader?.name || 'Team Leader';
  const memberName = params.recipientName || leaderName;
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');
  const ticketLink =
    params.ticketLinkOverride ||
    `${cleanSiteUrl}/register/success/${encodeURIComponent(team.teamId)}?token=${encodeURIComponent(team.checkinToken)}`;

  let eventDate = event.emailSettings?.eventDateText?.trim() || '';
  if (!eventDate && event.timer?.scheduledStart) {
    try {
      const parsedStart = new Date(event.timer.scheduledStart);
      if (Number.isFinite(parsedStart.getTime())) {
        eventDate = parsedStart.toLocaleDateString('en-IN', {
          dateStyle: 'medium',
          timeZone: 'Asia/Kolkata',
        });
      }
    } catch {
      eventDate = '';
    }
  }
  if (!eventDate) eventDate = 'To Be Announced';

  const placeholderValues: Record<PlaceholderKey, string> = {
    eventName,
    teamName: team.teamName,
    teamId: team.teamId,
    leaderName,
    memberName,
    track: team.track,
    venueName: event.content?.venueName || 'Campus Auditorium',
    venueAddress: event.content?.venueAddress || '',
    eventDate,
    ticketLink,
    siteUrl: cleanSiteUrl,
  };

  const unknownPlaceholders = findUnknownPlaceholders([
    template.subject,
    template.heading,
    template.bodyMarkdown,
    template.footerText,
    template.rulesNoteMarkdown,
  ]);

  const subject = interpolateRaw(template.subject, placeholderValues).replace(/[\r\n]+/g, ' ').trim();
  const headingRaw = interpolateRaw(template.heading, placeholderValues);
  const bodyRaw = interpolateRaw(template.bodyMarkdown, placeholderValues);
  const footerRaw = interpolateRaw(template.footerText || '', placeholderValues);
  const rulesRaw = interpolateRaw(template.rulesNoteMarkdown || '', placeholderValues);

  const headingHtml = escapeHtml(headingRaw);
  const bodyHtml = renderSafeMarkdownToHtml(bodyRaw);
  const footerHtml = escapeHtml(footerRaw);
  const rulesHtml = renderSafeMarkdownToHtml(rulesRaw);

  const sections = template.sections || {
    members: true,
    track: true,
    venue: true,
    date: true,
    qr: true,
    ticketLink: true,
    rulesNote: true,
  };
  // Force QR section ON for confirmation template
  const showQr = (template.key as EmailTemplateKey) === 'confirmation' ? true : Boolean(sections.qr);

  const safeBannerUrl =
    template.bannerImageUrl && /^https:\/\/[^\s"'<>]+$/i.test(template.bannerImageUrl.trim())
      ? escapeHtml(template.bannerImageUrl.trim())
      : null;

  // Build table-based HTML with inline CSS (600px max-width, high-contrast light card)
  const metaRows: string[] = [
    `<tr><td style="padding:6px 0;color:#475569;font-size:12px;width:130px;font-family:monospace;">TEAM ID</td><td style="padding:6px 0;color:#0B1F3A;font-size:13px;font-weight:700;font-family:monospace;">${escapeHtml(team.teamId)}</td></tr>`,
    `<tr><td style="padding:6px 0;color:#475569;font-size:12px;font-family:monospace;">TEAM NAME</td><td style="padding:6px 0;color:#0B1F3A;font-size:13px;font-weight:700;">${escapeHtml(team.teamName)}</td></tr>`,
  ];

  if (sections.track) {
    metaRows.push(
      `<tr><td style="padding:6px 0;color:#475569;font-size:12px;font-family:monospace;">TRACK</td><td style="padding:6px 0;color:#0B1F3A;font-size:13px;font-weight:600;">${escapeHtml(team.track)}</td></tr>`
    );
  }
  if (sections.date) {
    metaRows.push(
      `<tr><td style="padding:6px 0;color:#475569;font-size:12px;font-family:monospace;">EVENT DATE</td><td style="padding:6px 0;color:#0B1F3A;font-size:13px;">${escapeHtml(eventDate)}</td></tr>`
    );
  }
  if (sections.venue) {
    const venueDisplay = placeholderValues.venueAddress
      ? `${placeholderValues.venueName}, ${placeholderValues.venueAddress}`
      : placeholderValues.venueName;
    metaRows.push(
      `<tr><td style="padding:6px 0;color:#475569;font-size:12px;font-family:monospace;vertical-align:top;">VENUE</td><td style="padding:6px 0;color:#0B1F3A;font-size:13px;">${escapeHtml(venueDisplay)}</td></tr>`
    );
  }

  // Never include phone numbers or register numbers in emails (names, team, track only)
  const membersHtml =
    sections.members && team.members.length > 0
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;border:1px solid #cbd5e1;background:#f8fafc;">
          <tr>
            <td style="padding:10px 14px;background:#0B1F3A;color:#FFD23F;font-family:monospace;font-size:11px;font-weight:700;letter-spacing:1px;">TEAM ROSTER (${team.members.length})</td>
          </tr>
          ${team.members
            .map(
              (m, i) => `<tr>
                <td style="padding:8px 14px;border-top:1px solid #e2e8f0;font-size:13px;color:#0f172a;">
                  <strong style="font-family:monospace;color:#0B1F3A;">${String(i + 1).padStart(2, '0')}.</strong>
                  ${escapeHtml(m.name)}
                  ${m.isLeader ? '<span style="margin-left:6px;padding:1px 6px;background:#FFD23F;color:#0B1F3A;font-family:monospace;font-size:10px;font-weight:700;">LEADER</span>' : ''}
                  ${m.college ? `<span style="color:#64748b;font-size:12px;"> (${escapeHtml(m.college)})</span>` : ''}
                </td>
              </tr>`
            )
            .join('')}
        </table>`
      : '';

  const qrBlockHtml = showQr
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;border:2px solid #0B1F3A;background:#F5F2E9;">
        <tr>
          <td align="center" style="padding:20px 16px;">
            <div style="font-family:monospace;font-size:11px;font-weight:700;color:#0B1F3A;letter-spacing:1.5px;margin-bottom:10px;">OFFICIAL CHECK-IN QR PASS</div>
            <img src="${escapeHtml(qrSrc)}" width="220" height="220" alt="Your HACKX QR ticket" style="display:block;margin:0 auto;border:1px solid #cbd5e1;background:#F5F2E9;" />
            <div style="margin-top:10px;font-family:monospace;font-size:13px;font-weight:700;color:#0B1F3A;">${escapeHtml(team.teamId)}</div>
          </td>
        </tr>
      </table>`
    : '';

  const ticketLinkHtml = sections.ticketLink
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;">
        <tr>
          <td align="center">
            <a href="${escapeHtml(ticketLink)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;background:#FFD23F;color:#0B1F3A;font-family:monospace;font-size:13px;font-weight:700;text-decoration:none;border:2px solid #0B1F3A;">VIEW ONLINE RECEIPT PASS →</a>
            <div style="margin-top:8px;font-size:11px;color:#64748b;word-break:break-all;">Backup link: <a href="${escapeHtml(ticketLink)}" style="color:#0B1F3A;">${escapeHtml(ticketLink)}</a></div>
          </td>
        </tr>
      </table>`
    : '';

  const rulesHtmlBlock =
    sections.rulesNote && rulesHtml
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;border:1px solid #e2e8f0;background:#fffbeb;">
          <tr>
            <td style="padding:12px 16px;">
              <div style="font-family:monospace;font-size:11px;font-weight:700;color:#0B1F3A;text-transform:uppercase;margin-bottom:6px;">IMPORTANT NOTES &amp; RULES</div>
              ${rulesHtml}
            </td>
          </tr>
        </table>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#0B1F3A;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0B1F3A;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:2px solid #FFD23F;">
          <tr>
            <td style="background-color:#0B1F3A;padding:18px 24px;border-bottom:2px solid #FFD23F;">
              <div style="font-family:monospace;font-size:11px;color:#FFD23F;letter-spacing:1.5px;font-weight:700;">${escapeHtml(eventName)} // DISPATCH</div>
              <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;color:#F2EFE6;font-weight:800;">${headingHtml}</h1>
            </td>
          </tr>
          ${
            safeBannerUrl
              ? `<tr><td style="padding:0;"><img src="${safeBannerUrl}" alt="${escapeHtml(eventName)}" width="600" style="display:block;width:100%;max-width:600px;height:auto;" /></td></tr>`
              : ''
          }
          <tr>
            <td style="padding:24px;color:#1e293b;background-color:#ffffff;">
              ${bodyHtml}
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;padding:12px 14px;border:1px solid #cbd5e1;background:#f8fafc;">
                ${metaRows.join('')}
              </table>
              ${membersHtml}
              ${qrBlockHtml}
              ${ticketLinkHtml}
              ${rulesHtmlBlock}
              ${
                footerHtml
                  ? `<p style="margin:16px 0 0;font-size:13px;color:#475569;line-height:1.5;">${footerHtml}</p>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px;background-color:#f1f5f9;border-top:1px solid #cbd5e1;font-size:11px;color:#475569;line-height:1.5;">
              You received this because you registered for ${escapeHtml(eventName)}. Reply to this email for help.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textParts: string[] = [
    `${eventName}: ${headingRaw}`,
    '',
    stripMarkdownToText(bodyRaw),
    '',
    `Team ID: ${team.teamId}`,
    `Team Name: ${team.teamName}`,
  ];
  if (sections.track) textParts.push(`Track: ${team.track}`);
  if (sections.date) textParts.push(`Date: ${eventDate}`);
  if (sections.venue) textParts.push(`Venue: ${placeholderValues.venueName}`);
  if (sections.members && team.members.length > 0) {
    textParts.push('', 'Team Roster:');
    team.members.forEach((m, i) => {
      textParts.push(`  ${i + 1}. ${m.name}${m.isLeader ? ' (Leader)' : ''}`);
    });
  }
  if (sections.ticketLink) {
    textParts.push('', `Online Pass: ${ticketLink}`);
  }
  if (sections.rulesNote && rulesRaw.trim()) {
    textParts.push('', 'Notes & Rules:', stripMarkdownToText(rulesRaw));
  }
  if (footerRaw.trim()) {
    textParts.push('', footerRaw);
  }
  textParts.push(
    '',
    `You received this because you registered for ${eventName}. Reply to this email for help.`
  );

  return {
    subject,
    html,
    text: textParts.join('\n'),
    unknownPlaceholders,
  };
}
