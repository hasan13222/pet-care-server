import { createHash } from 'crypto';
import { RATE_LIMITS } from './rateLimit.consts';
import { TRateLimitName } from './rateLimit.interface';
import { RateLimit } from './rateLimit.model';

// Hashed, so that a very long email does not become a very long id.
const getId = (name: TRateLimitName, account: string) =>
  `${name}:${createHash('sha256').update(account).digest('hex')}`;

/**
 * Counts one attempt. The counters are in the database because the server runs
 * as several instances, which share no memory.
 */
const countAttemptIntoDB = async (name: TRateLimitName, account: string) => {
  const { max, windowMs } = RATE_LIMITS[name];
  const now = new Date();
  const isRunning = { $gt: ['$expiresAt', now] };
  // One atomic step, so attempts sent at the same time are all counted.
  const { count, expiresAt } = await RateLimit.findOneAndUpdate(
    { _id: getId(name, account) },
    [
      {
        $set: {
          count: { $cond: [isRunning, { $add: ['$count', 1] }, 1] },
          expiresAt: {
            $cond: [
              isRunning,
              '$expiresAt',
              new Date(now.getTime() + windowMs),
            ],
          },
        },
      },
    ],
    { upsert: true, returnDocument: 'after', updatePipeline: true },
  );
  return {
    isAllowed: count <= max,
    retryAfterSeconds: Math.ceil((expiresAt.getTime() - now.getTime()) / 1000),
  };
};

const clearAttemptsFromDB = async (name: TRateLimitName, account: string) => {
  await RateLimit.deleteOne({ _id: getId(name, account) });
};

export const RateLimitServices = { countAttemptIntoDB, clearAttemptsFromDB };
