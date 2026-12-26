import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthServices } from '../../../../src/app/modules/auth/auth.services';
import { User } from '../../../../src/app/modules/user/user.model';

vi.mock('../../../../src/app/modules/user/user.model', () => ({
  User: { findOne: vi.fn() },
}));
vi.mock('../../../../src/app/utils/sendEmail', () => ({ sendEmail: vi.fn() }));

const credentials = { email: 'test.user@example.com', password: 'secret' };

const mockFoundUser = (user: object | null) =>
  vi.mocked(User.findOne).mockReturnValue({
    select: vi.fn().mockResolvedValue(user),
  } as never);

describe('AuthServices.loginAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('throws 404 when the user does not exist', async () => {
    mockFoundUser(null);

    await expect(AuthServices.loginAuth(credentials)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('throws 400 when the password is wrong', async () => {
    mockFoundUser({ password: await bcrypt.hash('another-password', 4) });

    await expect(AuthServices.loginAuth(credentials)).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('signs both tokens with the email and role', async () => {
    mockFoundUser({
      email: credentials.email,
      role: 'user',
      password: await bcrypt.hash(credentials.password, 4),
    });

    const result = await AuthServices.loginAuth(credentials);

    const expected = { email: credentials.email, role: 'user' };
    expect(jwt.verify(result.token, 'test-access-secret')).toMatchObject(
      expected,
    );
    expect(
      jwt.verify(result.refreshToken, 'test-refresh-secret'),
    ).toMatchObject(expected);
  });
});
