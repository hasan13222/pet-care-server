import { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import AppError from '../errors/AppError';
import { TRateLimitName } from '../modules/rateLimit/rateLimit.interface';
import { RateLimitServices } from '../modules/rateLimit/rateLimit.service';
import { catchAsync } from '../utils/catchAsync';

/** `getAccount` returns who the request counts for, such as an email. */
export const limitRate = (
  name: TRateLimitName,
  getAccount: (req: Request) => string,
) =>
  catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const { isAllowed, retryAfterSeconds } =
      await RateLimitServices.countAttemptIntoDB(name, getAccount(req));
    if (!isAllowed) {
      res.set('Retry-After', String(retryAfterSeconds));
      const minutes = Math.ceil(retryAfterSeconds / 60);
      throw new AppError(
        StatusCodes.TOO_MANY_REQUESTS,
        `Too many attempts. Please try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`,
      );
    }
    next();
  });
