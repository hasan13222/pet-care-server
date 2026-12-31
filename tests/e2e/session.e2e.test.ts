import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../src/app';
import { User } from '../../src/app/modules/user/user.model';
import { sendEmail } from '../../src/app/utils/sendEmail';

const ACCESS_SECRET = 'test-access-secret';
const REFRESH_SECRET = 'test-refresh-secret';
const email = 'alice@example.com';
const password = 'correct-password';
const newPassword = 'another-password';

const post = (path: string, body: object = {}) =>
  request(app).post(`/api/auth${path}`).send(body);
const signup = (name: string) =>
  post('/signup', { name, email: `${name}@example.com`, password });
const loginStatus = async (loginEmail: string, loginPassword: string) =>
  (await post('/login', { email: loginEmail, password: loginPassword })).status;

let token: string;
let refreshToken: string;

beforeEach(async () => {
  vi.mocked(sendEmail).mockReset();
  await signup('alice');
  const res = await post('/login', { email, password });
  ({ token, refreshToken } = res.body);
});

describe('invalid sessions', () => {
  const profileStatus = async (accessToken: string) =>
    (
      await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${accessToken}`)
    ).status;

  it('answers 401 for expired, forged and malformed tokens', async () => {
    const expired = jwt.sign({ email }, ACCESS_SECRET, { expiresIn: -60 });
    const forged = jwt.sign({ email }, 'wrong-secret');

    expect(await profileStatus(token)).toBe(200);
    for (const bad of [expired, forged, 'undefined']) {
      expect(await profileStatus(bad)).toBe(401);
    }
  });

  it('answers 401 when the account no longer exists', async () => {
    await User.deleteMany({});
    expect(await profileStatus(token)).toBe(401);
  });
});

describe('refresh token', () => {
  const refresh = (cookie?: string) => {
    const req = post('/refresh-token');
    return cookie ? req.set('Cookie', cookie) : req;
  };

  it('returns a working access token, whatever other cookies are sent', async () => {
    const res = await refresh(`theme=dark; refreshToken=${refreshToken}`);

    expect(res.status).toBe(200);
    expect(jwt.verify(res.body.data.token, ACCESS_SECRET)).toMatchObject({
      email,
    });
  });

  it('answers 401 for a missing, expired or access token', async () => {
    const expired = jwt.sign({ email }, REFRESH_SECRET, { expiresIn: -60 });

    expect((await refresh()).status).toBe(401);
    for (const bad of [expired, token]) {
      expect((await refresh(`refreshToken=${bad}`)).status).toBe(401);
    }
  });

  it('does not renew the session of a deleted account', async () => {
    await User.deleteMany({});
    expect((await refresh(`refreshToken=${refreshToken}`)).status).toBe(401);
  });
});

it('answers 200 with an empty list when there are no posts', async () => {
  const { _id } = (await User.findOne({ email }))!;
  for (const path of ['', '/my-post', `/${_id}`]) {
    const res = await request(app)
      .get(`/api/posts${path}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  }
});

describe('change password', () => {
  const change = (body: object) =>
    post('/change-password', body).set('Authorization', `Bearer ${token}`);

  it('changes the logged-in account, not the one in the request', async () => {
    await signup('bob');
    const res = await change({
      email: 'bob@example.com',
      oldPassword: password,
      newPassword,
    });

    expect(res.status).toBe(200);
    expect(await loginStatus(email, newPassword)).toBe(200);
    expect(await loginStatus('bob@example.com', password)).toBe(200);
  });

  it('needs the old password and a new one of at least 8 characters', async () => {
    const wrongOld = await change({ oldPassword: 'wrong', newPassword });
    const tooShort = await change({ oldPassword: password, newPassword: '7-chars' });

    expect(wrongOld.status).toBe(400);
    expect(tooShort.status).toBe(400);
    expect(await loginStatus(email, password)).toBe(200);
  });
});

describe('sessions after a new password', () => {
  const usable = async (session: { token: string; refreshToken: string }) => [
    (
      await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${session.token}`)
    ).status,
    (
      await post('/refresh-token').set(
        'Cookie',
        `refreshToken=${session.refreshToken}`,
      )
    ).status,
  ];

  it('ends the other sessions when the password is changed', async () => {
    const other = (await post('/login', { email, password })).body;
    const res = await post('/change-password', {
      oldPassword: password,
      newPassword,
    }).set('Authorization', `Bearer ${token}`);

    expect(await usable(other)).toEqual([401, 401]);
    expect(await usable({ token, refreshToken })).toEqual([401, 401]);
    // The person who changed it stays logged in, with new tokens.
    expect(await usable(res.body)).toEqual([200, 200]);
    const login = await post('/login', { email, password: newPassword });
    expect(await usable(login.body)).toEqual([200, 200]);
  });

  it('ends every session when the password is reset', async () => {
    await post('/forget-password', { email });
    const link = new URL(vi.mocked(sendEmail).mock.lastCall![1]);
    const res = await post('/reset-password', {
      token: link.searchParams.get('token'),
      newPassword,
    });

    expect(res.status).toBe(200);
    expect(await usable({ token, refreshToken })).toEqual([401, 401]);
  });

  it('keeps sessions from before this check existed', async () => {
    const old = {
      token: jwt.sign({ email }, ACCESS_SECRET),
      refreshToken: jwt.sign({ email }, REFRESH_SECRET),
    };
    expect(await usable(old)).toEqual([200, 200]);
  });

  it('does not show the session counter', async () => {
    const res = await post('/login', { email, password });
    expect(res.body.data).not.toHaveProperty('sessionVersion');
  });
});

describe('password reset', () => {
  const requestLink = async () => {
    const res = await post('/forget-password', { email });
    expect(res.status).toBe(200);
    const [to, link] = vi.mocked(sendEmail).mock.lastCall!;
    expect(to).toBe(email);
    return new URL(link);
  };
  const reset = (resetToken: string | null) =>
    post('/reset-password', { token: resetToken, newPassword });

  it('emails a link to the configured site that works once', async () => {
    const link = await requestLink();
    expect(link.origin + link.pathname).toBe(
      'https://site.test/reset-password',
    );
    const resetToken = link.searchParams.get('token');

    expect((await reset(resetToken)).status).toBe(200);
    expect(await loginStatus(email, newPassword)).toBe(200);
    expect(await loginStatus(email, password)).toBe(400);

    expect((await reset(resetToken)).status).toBe(400);
  });

  it('does not accept a reset token as a login', async () => {
    const resetToken = (await requestLink()).searchParams.get('token');
    const res = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${resetToken}`);
    expect(res.status).toBe(401);
  });

  it('does not accept a login token, an expired token or none', async () => {
    const resetToken = (await requestLink()).searchParams.get('token')!;
    vi.useFakeTimers({
      now: Date.now() + 16 * 60 * 1000,
      toFake: ['Date'],
    });
    try {
      expect((await reset(resetToken)).status).toBe(400);
    } finally {
      vi.useRealTimers();
    }

    for (const bad of [token, refreshToken, 'nonsense', null]) {
      const res = await reset(bad).set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(400);
    }
    expect(await loginStatus(email, password)).toBe(200);
  });

  it('reports a failed email without the mail server details', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(sendEmail).mockRejectedValue(
      new Error(`535 bad login for ${email}`),
    );

    const res = await post('/forget-password', { email });

    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain('535');
    expect(JSON.stringify(log.mock.calls)).not.toContain(email);
    log.mockRestore();
  });
});
