import { RATE_LIMITS } from './rateLimit.consts';

export type TRateLimitName = keyof typeof RATE_LIMITS;

export interface TRateLimit {
  /** The name of the limit and a hash of the account it counts for. */
  _id: string;
  count: number;
  expiresAt: Date;
}
