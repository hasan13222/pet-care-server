import bcrypt from 'bcrypt';
import { TUser, TUserLoginDetails } from '../user/user.interface';
import { User } from '../user/user.model';
import config from '../../config';
import AppError from '../../errors/AppError';
import { StatusCodes } from 'http-status-codes';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { isValidObjectId } from 'mongoose';
import { TChangePassword, TResetPassword } from './auth.interface';
import { sendEmail } from '../../utils/sendEmail';

const RESET_TOKEN_LIFETIME = '15m';

const createAccessToken = (user: Pick<TUser, 'email' | 'role'>) =>
  jwt.sign(
    { role: user.role, email: user.email },
    config.access_token_secret as string,
    { expiresIn: config.access_token_expires_in },
  );

const savePassword = async (userId: unknown, newPassword: string) => {
  const password = await bcrypt.hash(
    newPassword,
    Number(config.bcrypt_salt_rounds),
  );
  await User.findByIdAndUpdate(userId, { password });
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

  await savePassword(user._id, payload.newPassword);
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

  await savePassword(user._id, payload.newPassword);
};

const renewAccessToken = async (refreshToken: string | undefined) => {
  if (!refreshToken) {
    throw new AppError(StatusCodes.UNAUTHORIZED, 'You are not authorized');
  }
  const { email } = jwt.verify(
    refreshToken,
    config.refresh_token_secret as string,
  ) as JwtPayload;

  const user = await User.findOne({ email });
  if (!user) {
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
  const user = await User.findOne({ email: payload.email }).select('+password');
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

  const jwtPayload = {
    role: user.role,
    email: user.email,
  };

  const token = createAccessToken(user);
  const refreshToken = jwt.sign(jwtPayload, config.refresh_token_secret as string, {expiresIn: config.refresh_token_expires_in});

  return { user, token, refreshToken };
};

export const AuthServices = {
  createUserIntoDB,
  loginAuth,
  changeUserPasswordIntoDB,
  setForgottenPasswordIntoDB,
  sendLinkToEmail,
  renewAccessToken,
};
