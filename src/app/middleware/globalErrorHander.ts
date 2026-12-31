import { ErrorRequestHandler, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import { JsonWebTokenError } from 'jsonwebtoken';
import { ZodError } from 'zod';
import config from '../config';
import { TErrorSource } from '../interface/error.interface';
import handleZodError from '../errors/handleZodError';
import handleValidationError from '../errors/handleValidationError';
import handleCastError from '../errors/handleCastError';

export const globalErrorHandler: ErrorRequestHandler = (
  err,
  req,
  res,
  next: NextFunction,
) => {
  if (err) {
    let statusCode = err.statusCode || StatusCodes.INTERNAL_SERVER_ERROR;
    let message = err.message || 'Something went wrong';

    let errorSources: TErrorSource = [
      {
        path: '',
        message: 'Something went wrong',
      },
    ];

    if (err instanceof ZodError) {
      errorSources = handleZodError(err);
      message = 'Validation Error';
      statusCode = StatusCodes.BAD_REQUEST;
    }

    if (err?.name === 'ValidationError') {
      errorSources = handleValidationError(err);
      message = 'Validation Error';
      statusCode = StatusCodes.BAD_REQUEST;
    }

    if (err?.name === 'CastError') {
      errorSources = handleCastError(err);
      message = 'Invalid Id';
      statusCode = StatusCodes.BAD_REQUEST;
    }

    // Also covers expired tokens: TokenExpiredError extends JsonWebTokenError.
    if (err instanceof JsonWebTokenError) {
      message = 'Your session is invalid or has expired';
      errorSources = [{ path: '', message }];
      statusCode = StatusCodes.UNAUTHORIZED;
    }

    if (err?.type === 'entity.too.large') {
      message = 'This is too large to send';
      errorSources = [{ path: '', message }];
    }

    // MongoDB's own message contains the duplicate value, such as an email.
    if (err?.code === 11000) {
      const path = Object.keys(err.keyPattern ?? {})[0] ?? '';
      message = `This ${path || 'value'} is already in use`;
      errorSources = [{ path, message }];
      statusCode = StatusCodes.CONFLICT;
    }

    if (statusCode >= StatusCodes.INTERNAL_SERVER_ERROR) {
      // eslint-disable-next-line no-console
      console.error(err.stack ?? err);
    }

    return res.status(statusCode).json({
      success: false,
      message,
      errorSources,
      stack: config.node_env === 'Development' ? err.stack : null,
    });
  } else {
    next();
  }
};
