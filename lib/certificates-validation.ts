import { z } from 'zod';

export const certificateOverlayFieldSchema = z.object({
  key: z.enum(['college', 'teamName', 'track', 'department', 'year', 'certId', 'teamCode']),
  label: z.string().trim().min(1).max(40),
  enabled: z.boolean(),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  fontSize: z.number().min(12).max(120),
  fontColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Field color must be a 6-digit hex color'),
  maxWidthPercent: z.number().min(20).max(95),
  prefix: z.string().max(40).optional(),
});

export const certificateConfigPatchSchema = z.object({
  enabled: z.boolean().optional(),
  templateUrl: z
    .string()
    .trim()
    .refine(
      (val) => {
        if (!val) return true;
        if (!/^https?:\/\//i.test(val)) return false;
        return !/\.svg(\?.*)?$/i.test(val) && !/\/image\/upload\/.*\.svg/i.test(val);
      },
      { message: 'Template must be a valid PNG, JPG, or WebP URL (SVG is blocked).' }
    )
    .optional(),
  nameX: z.number().min(0).max(100).optional(),
  nameY: z.number().min(0).max(100).optional(),
  maxWidthPercent: z.number().min(20).max(95).optional(),
  fontSize: z.number().min(16).max(160).optional(),
  fontColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Font color must be a 6-digit hex color')
    .optional(),
  fontFamily: z.enum(['Space Grotesk', 'Inter', 'Lora', 'JetBrains Mono']).optional(),
  verifyEnabled: z.boolean().optional(),
  qrX: z.number().min(0).max(100).optional(),
  qrY: z.number().min(0).max(100).optional(),
  qrSize: z.number().min(4).max(30).optional(),
  eligibility: z
    .enum(['checked_in_members', 'checked_in_teams', 'verified_teams'])
    .optional(),
  issuerName: z.string().trim().max(120).optional(),
  issueDate: z.string().trim().max(40).optional(),
  publicNote: z.string().trim().max(500).optional(),
  extraFields: z.array(certificateOverlayFieldSchema).max(10).optional(),
});

export const emailTemplatePatchSchema = z
  .object({
    subject: z.string().trim().min(1).max(200).optional(),
    heading: z.string().trim().min(1).max(200).optional(),
    bodyMarkdown: z.string().trim().min(1).max(4000).optional(),
    footerText: z.string().trim().max(400).optional(),
  })
  .optional();

export const sendEmailsBodySchema = z
  .object({
    mode: z.enum(['unsent', 'failed', 'selected']).default('unsent'),
    certificateIds: z.array(z.string().min(1)).max(25).optional(),
    excludeIds: z.array(z.string()).max(500).optional(),
    batchSize: z.number().int().min(1).max(25).default(10),
  })
  .refine(
    (data) =>
      data.mode !== 'selected' ||
      (Array.isArray(data.certificateIds) &&
        data.certificateIds.length >= 1 &&
        data.certificateIds.length <= 25),
    {
      message: 'Select between 1 and 25 certificates when mode is selected.',
      path: ['certificateIds'],
    }
  );

export const revokeBodySchema = z.object({
  revoked: z.boolean(),
  reason: z.string().trim().max(240).optional().nullable(),
});
