import bcrypt from 'bcrypt';
import { TUser, TUserLoginDetails } from '../user/user.interface';
import { User } from '../user/user.model';
import config from '../../config';
import AppError from '../../errors/AppError';
import { StatusCodes } from 'http-status-codes';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { isValidObjectId } from 'mongoose';
import { TChangePassword, TResetPassword } from './auth.interface';
import { isCurrentSession } from './auth.utils';
import { sendEmail } from '../../utils/sendEmail';

const RESET_TOKEN_LIFETIME = '15m';

type TTokenUser = Pick<TUser, 'email' | 'role' | 'sessionVersion'>;

const getTokenPayload = (user: TTokenUser) => ({
  role: user.role,
  email: user.email,
  sessionVersion: user.sessionVersion ?? 0,
});

const createAccessToken = (user: TTokenUser) =>
  jwt.sign(getTokenPayload(user), config.access_token_secret as string, {
    expiresIn: config.access_token_expires_in,
  });

/** `user` needs its `sessionVersion`, which queries leave out by default. */
const createSession = (user: TTokenUser) => ({
  token: createAccessToken(user),
  refreshToken: jwt.sign(
    getTokenPayload(user),
    config.refresh_token_secret as string,
    { expiresIn: config.refresh_token_expires_in },
  ),
});

/** Also ends every session of the user. */
const savePassword = async (userId: unknown, newPassword: string) => {
  const password = await bcrypt.hash(
    newPassword,
    Number(config.bcrypt_salt_rounds),
  );
  const user = await User.findByIdAndUpdate(
    userId,
    { $set: { password }, $inc: { sessionVersion: 1 } },
    { returnDocument: 'after' },
  ).select('+sessionVersion');
  if (!user) {
    throw new AppError(StatusCodes.NOT_FOUND, 'User not found');
  }
  return user;
};

const changeUserPasswordIntoDB = async (
  userId: string,
  payload: TChangePassword,
) => {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new AppError(StatusCodes.NOT_FOUND, 'User not found');
  }

  const isPasswordMatched = await bcrypt.compare(
    payload.oldPassword,
    user.password,
  );
  if (!isPasswordMatched) {
    throw new AppError(StatusCodes.BAD_REQUEST, 'Old Password not matched');
  }

  return createSession(await savePassword(user._id, payload.newPassword));
};

// The current password hash is part of the secret, so a link stops working once
// the password changes, and a reset token is never valid as an access token.
const resetTokenSecret = (passwordHash: string) =>
  `${config.access_token_secret}:reset:${passwordHash}`;

const sendLinkToEmail = async (email: string) => {
  //  check if user exists
  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new AppError(StatusCodes.NOT_FOUND, 'User not found');
  }

  const token = jwt.sign(
    { userId: String(user._id) },
    resetTokenSecret(user.password),
    { expiresIn: RESET_TOKEN_LIFETIME },
  );
  const resetLink = new URL('/reset-password', config.client_url);
  resetLink.searchParams.set('token', token);

  try {
    // Vercel may stop the function after the response, so wait for the email.
    await sendEmail(user.email, resetLink.href);
  } catch (error) {
    // The mail server's message can contain the address, so log only the codes.
    const { code, responseCode } = error as Record<string, unknown>;
    // eslint-disable-next-line no-console
    console.error('Password reset email failed:', { code, responseCode });
    throw new AppError(
      StatusCodes.BAD_GATEWAY,
      'The email could not be sent. Please try again later',
    );
  }
};

const setForgottenPasswordIntoDB = async (payload: TResetPassword) => {
  const invalidLink = new AppError(
    StatusCodes.BAD_REQUEST,
    'This reset link is invalid or has expired',
  );

  // Not verified yet: the id is only used to find the secret to verify with.
  const userId = (jwt.decode(payload.token) as JwtPayload | null)?.userId;
  if (typeof userId !== 'string' || !isValidObjectId(userId)) {
    throw invalidLink;
  }
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw invalidLink;
  }
  try {
    jwt.verify(payload.token, resetTokenSecret(user.password));
  } catch {
    throw invalidLink;
  }

  return savePassword(user._id, payload.newPassword);
};

const renewAccessToken = async (refreshToken: string | undefined) => {
  if (!refreshToken) {
    throw new AppError(StatusCodes.UNAUTHORIZED, 'You are not authorized');
  }
  const decoded = jwt.verify(
    refreshToken,
    config.refresh_token_secret as string,
  ) as JwtPayload;

  const user = await User.findOne({ email: decoded.email }).select(
    '+sessionVersion',
  );
  if (!user || !isCurrentSession(decoded, user)) {
    throw new AppError(StatusCodes.UNAUTHORIZED, 'You are not authorized');
  }
  return createAccessToken(user);
};

const createUserIntoDB = async (payload: TUser) => {
  const newUser = payload;
  newUser.role = 'user';
  const hashedPassword = await bcrypt.hash(
    newUser.password,
    Number(config.bcrypt_salt_rounds),
  );
  newUser.password = hashedPassword;
  const result = await User.create(newUser);
  return result;
};

const loginAuth = async (payload: TUserLoginDetails) => {
  //  check if user exists
  const user = await User.findOne({ email: payload.email }).select(
    '+password +sessionVersion',
  );
  if (!user) {
    throw new AppError(StatusCodes.NOT_FOUND, 'User not found');
  }

  const isPasswordMatched = await bcrypt.compare(
    payload.password,
    user.password,
  );
  if (!isPasswordMatched) {
    throw new AppError(StatusCodes.BAD_REQUEST, 'Password not matched');
  }

  return { user, ...createSession(user) };
};

export const AuthServices = {
  createUserIntoDB,
  loginAuth,
  changeUserPasswordIntoDB,
  setForgottenPasswordIntoDB,
  sendLinkToEmail,
  renewAccessToken,
};
