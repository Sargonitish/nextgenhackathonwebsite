'use client';

import type { QrDesignConfig } from '@/db/schema';
import { normalizeQrDesign, renderVisualQrToPngDataUrlClient } from './visualQr';

export interface TableTentTeam {
  teamId: string;
  teamName: string;
  track: string;
  tableNumber?: string | null;
  college?: string | null;
  memberCount?: number;
}

/**
 * Generates an A4 Landscape printable foldable table tent PDF.
 * Top half is the fold-back guide; bottom half is the front display panel with
 * Team Code, Team Name, Track, Bay/Table #, and a Judge/Desk QR scan badge.
 */
export async function generateTableTentsPdf(params: {
  eventName: string;
  siteOrigin: string;
  teams: TableTentTeam[];
  qrDesign?: Partial<QrDesignConfig> | null;
  eventLogoUrl?: string | null;
}): Promise<void> {
  const { eventName, siteOrigin, teams, qrDesign, eventLogoUrl } = params;
  if (!teams.length) return;

  const [{ jsPDF }, { default: QRCode }] = await Promise.all([
    import('jspdf'),
    import('qrcode'),
  ]);
  const normalizedQr = qrDesign ? normalizeQrDesign(qrDesign) : null;
  const useStyledQr = Boolean(normalizedQr?.enabled && normalizedQr?.applyToTableTents);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 297;
  const pageH = 210;
  const foldY = pageH / 2;
  const cleanOrigin = siteOrigin.replace(/\/+$/, '');

  for (let i = 0; i < teams.length; i++) {
    const t = teams[i];
    if (i > 0) doc.addPage();

    const qrTarget = `${cleanOrigin}/judge?team=${encodeURIComponent(t.teamId)}`;
    const qrDataUrl = useStyledQr
      ? await renderVisualQrToPngDataUrlClient({
          data: qrTarget,
          design: { ...normalizedQr!, frameStyle: 'none' },
          eventLogoUrl,
          size: 320,
        })
      : await QRCode.toDataURL(qrTarget, {
          width: 320,
          margin: 1,
          color: { dark: '#0A0B0F', light: '#FFFFFF' },
        });

    // Fold crease dashed guide line across middle
    doc.setDrawColor(180, 180, 180);
    doc.setLineDashPattern([3, 3], 0);
    doc.line(10, foldY, pageW - 10, foldY);
    doc.setLineDashPattern([], 0);

    // Top half: light fold-back reference
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(130, 130, 130);
    doc.text('FOLD ALONG THIS LINE FOR TABLE TENT STAND', pageW / 2, foldY - 5, {
      align: 'center',
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(80, 80, 80);
    doc.text(
      `${t.teamId}   |   ${t.teamName}${t.tableNumber ? `   |   BAY ${t.tableNumber}` : ''}`,
      pageW / 2,
      foldY / 2,
      { align: 'center', maxWidth: pageW - 40 }
    );

    // Bottom half: high-contrast display face
    const cardX = 14;
    const cardY = foldY + 10;
    const cardW = pageW - 28;
    const cardH = foldY - 22;

    doc.setFillColor(10, 11, 15);
    doc.rect(cardX, cardY, cardW, cardH, 'F');

    // Top accent rule inside display face
    doc.setFillColor(230, 240, 0);
    doc.rect(cardX, cardY, cardW, 3.5, 'F');

    // Event label
    doc.setFont('courier', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(230, 240, 0);
    doc.text(eventName.toUpperCase(), cardX + 12, cardY + 15);

    // Table / Bay badge on top-right of left column
    if (t.tableNumber) {
      doc.setFillColor(230, 240, 0);
      doc.rect(cardX + 12, cardY + 20, 56, 10, 'F');
      doc.setFont('courier', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(10, 11, 15);
      doc.text(`TABLE ${t.tableNumber.toUpperCase()}`, cardX + 40, cardY + 26.8, {
        align: 'center',
      });
    }

    // Big Team Code
    const codeY = t.tableNumber ? cardY + 44 : cardY + 34;
    doc.setFont('courier', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(245, 247, 250);
    doc.text(t.teamId, cardX + 12, codeY);

    // Team Name
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(26);
    doc.setTextColor(255, 255, 255);
    doc.text(t.teamName, cardX + 12, codeY + 14, { maxWidth: cardW - 88 });

    // Track & College footer
    doc.setFont('courier', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(190, 196, 210);
    const metaLine = [t.track, t.college || ''].filter(Boolean).join('  /  ');
    doc.text(metaLine, cardX + 12, cardY + cardH - 10, { maxWidth: cardW - 88 });

    // Right column: QR code box for Judges & Organizers
    const qrSize = 54;
    const qrX = cardX + cardW - qrSize - 12;
    const qrY = cardY + 14;
    doc.setFillColor(255, 255, 255);
    doc.rect(qrX - 3, qrY - 3, qrSize + 6, qrSize + 6, 'F');
    doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(230, 240, 0);
    doc.text('JUDGE / MENTOR QR', qrX + qrSize / 2, qrY + qrSize + 9, {
      align: 'center',
    });
  }

  const safeSlug = eventName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'hackx';
  doc.save(`${safeSlug}-table-tents-${teams.length}.pdf`);
}
