import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export interface IEmailLog extends Document {
  eventId: Types.ObjectId | null;
  teamId: string | null;
  templateKey: string;
  to: string[];
  subject: string;
  status: 'sent' | 'failed';
  error: string | null;
  messageId: string | null;
  triggeredBy: {
    type: 'auto' | 'admin' | 'system';
    id: string;
    name: string;
  };
  createdAt: Date;
}

const EmailLogSchema = new Schema<IEmailLog>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', default: null },
    teamId: { type: String, default: null },
    templateKey: { type: String, required: true },
    to: { type: [String], required: true },
    subject: { type: String, required: true },
    status: { type: String, enum: ['sent', 'failed'], required: true },
    error: { type: String, default: null },
    messageId: { type: String, default: null },
    triggeredBy: {
      type: {
        type: String,
        enum: ['auto', 'admin', 'system'],
        required: true,
      },
      id: { type: String, required: true },
      name: { type: String, required: true },
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: { expireAfterSeconds: 180 * 24 * 60 * 60 },
    },
  },
  { versionKey: false }
);

EmailLogSchema.index({ eventId: 1, createdAt: -1 });

export const EmailLog: Model<IEmailLog> =
  mongoose.models.EmailLog || mongoose.model<IEmailLog>('EmailLog', EmailLogSchema);

/**
 * Returns the start of the current day in IST (UTC+05:30) as a UTC Date.
 */
export function getMidnightIstDate(): Date {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(Date.now() + istOffsetMs);
  nowIst.setUTCHours(0, 0, 0, 0);
  return new Date(nowIst.getTime() - istOffsetMs);
}

/**
 * Counts how many individual recipient emails were successfully sent since midnight IST.
 */
export async function getTodaySentCount(eventId?: Types.ObjectId | string | null): Promise<number> {
  const since = getMidnightIstDate();
  const match: Record<string, any> = {
    status: 'sent',
    createdAt: { $gte: since },
  };
  if (eventId) {
    match.eventId = new Types.ObjectId(String(eventId));
  }

  const agg = await EmailLog.aggregate([
    { $match: match },
    { $group: { _id: null, total: { $sum: { $size: { $ifNull: ['$to', []] } } } } },
  ]);

  return agg[0]?.total || 0;
}

export default EmailLog;
