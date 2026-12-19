import { sql } from 'drizzle-orm';
import { db, rateLimits } from '@/db';

export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const now = new Date();
  const nextExpiry = new Date(now.getTime() + windowMs);

  const rows = await db
    .insert(rateLimits)
    .values({
      id: key,
      count: 1,
      expiresAt: nextExpiry,
    })
    .onConflictDoUpdate({
      target: rateLimits.id,
      set: {
        count: sql`CASE WHEN ${rateLimits.expiresAt} <= ${now} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        expiresAt: sql`CASE WHEN ${rateLimits.expiresAt} <= ${now} THEN ${nextExpiry} ELSE ${rateLimits.expiresAt} END`,
      },
    })
    .returning();

  const row = rows[0];
  const count = row?.count ?? 1;
  const resetAt = row?.expiresAt ? new Date(row.expiresAt).getTime() : nextExpiry.getTime();

  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    resetAt,
  };
}
