import { Schema, model } from 'mongoose';
import { TRateLimit } from './rateLimit.interface';

const rateLimitSchema = new Schema<TRateLimit>({
  _id: {
    type: String,
    required: true,
  },
  count: {
    type: Number,
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
});

// MongoDB deletes old counters itself, some time after they expire.
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimit = model<TRateLimit>('RateLimit', rateLimitSchema);
