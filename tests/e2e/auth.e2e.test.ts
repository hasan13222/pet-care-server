import bcrypt from 'bcrypt';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app';
import { User } from '../../src/app/modules/user/user.model';

const newUser = {
  name: 'Test User',
  email: 'test.user@example.com',
  password: 'correct-password',
};

const signup = (body: object = newUser) =>
  request(app).post('/api/auth/signup').send(body);
const login = (password = newUser.password) =>
  request(app)
    .post('/api/auth/login')
    .send({ email: newUser.email, password });

describe('auth flow', () => {
  it('signs up, logs in and opens the profile with the token', async () => {
    const signupRes = await signup();
    expect(signupRes.status).toBe(201);
    expect(signupRes.body.data.email).toBe(newUser.email);

    const loginRes = await login();
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.refreshToken).toEqual(expect.any(String));

    const profileRes = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${loginRes.body.token}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.email).toBe(newUser.email);
  });

  it('stores a hash and ignores a requested admin role', async () => {
    await signup({ ...newUser, role: 'admin' });

    const user = await User.findOne({ email: newUser.email }).select(
      '+password',
    );
    expect(user?.role).toBe('user');
    expect(user?.password).toMatch(/^\$2b\$/);
  });

  it('rejects an invalid email with the failing field', async () => {
    const res = await signup({ ...newUser, email: 'not-an-email' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.errorSources[0].path).toBe('email');
  });

  it('refuses a short password for a new account', async () => {
    const res = await signup({ ...newUser, password: '7-chars' });

    expect(res.status).toBe(400);
    expect(res.body.errorSources[0].message).toMatch(/at least 8 characters/);
  });

  it('still accepts a short password that an account already has', async () => {
    await User.create({ ...newUser, password: await bcrypt.hash('abc', 4) });
    expect((await login('abc')).status).toBe(200);
  });

  it('rejects a wrong password', async () => {
    await signup();
    const res = await login('wrong-password');

    expect(res.status).toBe(400);
    expect(res.body.token).toBeUndefined();
  });

  it('rejects a profile request without a token', async () => {
    const res = await request(app).get('/api/users/me');

    expect(res.status).toBe(401);
  });
});
