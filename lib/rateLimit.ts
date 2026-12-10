import connectDB from './db';
import RateLimit from '@/models/RateLimit';

export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const now = new Date();
  const nextExpiry = new Date(now.getTime() + windowMs);

  await connectDB();

  const doc = await RateLimit.findOneAndUpdate(
    { _id: key },
    [
      {
        $set: {
          count: {
            $cond: [
              {
                $or: [
                  { $eq: [{ $type: '$expiresAt' }, 'missing'] },
                  { $lte: ['$expiresAt', now] },
                ],
              },
              1,
              { $add: ['$count', 1] },
            ],
          },
          expiresAt: {
            $cond: [
              {
                $or: [
                  { $eq: [{ $type: '$expiresAt' }, 'missing'] },
                  { $lte: ['$expiresAt', now] },
                ],
              },
              nextExpiry,
              '$expiresAt',
            ],
          },
        },
      },
    ],
    { upsert: true, new: true }
  ).lean();

  const count = doc?.count ?? 1;
  const resetAt = doc?.expiresAt ? new Date(doc.expiresAt).getTime() : nextExpiry.getTime();

  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    resetAt,
  };
}
