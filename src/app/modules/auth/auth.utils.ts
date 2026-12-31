import { JwtPayload } from 'jsonwebtoken';
import { TUser } from '../user/user.interface';

/**
 * A new password raises the account's session version, which ends every session
 * that started before it. Accounts and tokens without a version count as 0.
 */
export const isCurrentSession = (
  token: JwtPayload,
  user: Pick<TUser, 'sessionVersion'>,
) => (token.sessionVersion ?? 0) === (user.sessionVersion ?? 0);
