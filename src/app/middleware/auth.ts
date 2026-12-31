import { NextFunction, Request, Response } from 'express';
import { catchAsync } from '../utils/catchAsync';
import AppError from '../errors/AppError';
import { StatusCodes } from 'http-status-codes';
import jwt, { JwtPayload } from 'jsonwebtoken';
import config from '../config';
import { User } from '../modules/user/user.model';
import { isCurrentSession } from '../modules/auth/auth.utils';
import { TUserRole } from '../modules/user/user.interface';

const authenticate = async (
  token: string | undefined,
  requiredRoles: TUserRole[],
) => {
  // check if token is missing
  if (!token) {
    throw new AppError(StatusCodes.UNAUTHORIZED, 'You are not authorized');
  }
  // check if the token is valid
  const decoded = jwt.verify(
    token,
    config.access_token_secret as string,
  ) as JwtPayload;

  // checking if the user is exist
  const user = await User.findOne({ email: decoded.email }).select(
    '+sessionVersion',
  );
  if (!user || !isCurrentSession(decoded, user)) {
    throw new AppError(StatusCodes.UNAUTHORIZED, 'You are not authorized');
  }

  // Use the stored role: the one in the token may be out of date.
  const role = user.role as TUserRole;
  if (requiredRoles.length > 0 && !requiredRoles.includes(role)) {
    throw new AppError(StatusCodes.UNAUTHORIZED, 'You are not authorized');
  }

  return {
    ...decoded,
    token,
    role,
    name: user.name,
    _id: user._id,
    following: user.following,
  };
};

export const verifyToken = (...requiredRoles: TUserRole[]) => {
  return catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.split(' ')[1];
    req.user = await authenticate(token, requiredRoles);
    next();
  });
};

export const verifyCookieToken = (...requiredRoles: TUserRole[]) => {
  return catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    req.user = await authenticate(req.cookies.token, requiredRoles);
    next();
  });
};
