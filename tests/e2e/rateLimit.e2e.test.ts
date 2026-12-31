import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../src/app';
import { sendEmail } from '../../src/app/utils/sendEmail';

const MINUTE = 60 * 1000;
const email = 'alice@example.com';
const password = 'correct-password';

const post = (path: string, body: object) =>
  request(app).post(`/api/auth${path}`).send(body);
const login = (loginPassword = password, loginEmail = email) =>
  post('/login', { email: loginEmail, password: loginPassword });
const repeat = async (times: number, send: () => PromiseLike<unknown>) => {
  for (let i = 0; i < times; i++) await send();
};
const waitMinutes = (minutes: number) =>
  vi.useFakeTimers({ now: Date.now() + minutes * MINUTE, toFake: ['Date'] });

beforeEach(async () => {
  vi.mocked(sendEmail).mockReset();
  for (const name of ['alice', 'bob']) {
    await post('/signup', { name, email: `${name}@example.com`, password });
  }
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('login', () => {
  it('stops after 10 wrong passwords, for that account only', async () => {
    await repeat(9, () => login('wrong'));
    expect((await login('wrong')).status).toBe(400);

    const blocked = await login();
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toBe(
      'Too many attempts. Please try again in 15 minutes',
    );
    const seconds = Number(blocked.headers['retry-after']);
    expect(seconds).toBeGreaterThan(14 * 60);
    expect(seconds).toBeLessThanOrEqual(15 * 60);
    expect((await login(password, 'bob@example.com')).status).toBe(200);

    waitMinutes(16);
    expect((await login()).status).toBe(200);
  });

  it('counts attempts sent at the same time', async () => {
    const all = await Promise.all(
      Array.from({ length: 25 }, () => login('wrong')),
    );
    const statuses = all.map(({ status }) => status);
    expect(statuses.filter((status) => status === 400)).toHaveLength(10);
    expect(statuses.filter((status) => status === 429)).toHaveLength(15);
  });

  it('starts over after a successful login', async () => {
    await repeat(9, () => login('wrong'));
    expect((await login()).status).toBe(200);
    await repeat(9, () => login('wrong'));
    expect((await login()).status).toBe(200);
  });

  it('works again right after a password reset', async () => {
    await repeat(11, () => login('wrong'));
    await post('/forget-password', { email });
    const link = new URL(vi.mocked(sendEmail).mock.lastCall![1]);
    const newPassword = 'another-password';
    await post('/reset-password', {
      token: link.searchParams.get('token'),
      newPassword,
    });
    expect((await login(newPassword)).status).toBe(200);
  });
});

it('sends at most 5 password reset emails an hour to one address', async () => {
  const send = (to = email) => post('/forget-password', { email: to });
  await repeat(5, send);
  expect((await send()).status).toBe(429);
  expect(sendEmail).toHaveBeenCalledTimes(5);
  expect((await send('bob@example.com')).status).toBe(200);

  waitMinutes(61);
  expect((await send()).status).toBe(200);
});

it('accepts at most 60 images an hour from one user', async () => {
  const imgbb = vi.fn(async () =>
    Response.json({ data: { display_url: 'https://i.ibb.co/cat.png' } }),
  );
  vi.stubGlobal('fetch', imgbb);
  const tokenOf = async (name: string) =>
    (await login(password, `${name}@example.com`)).body.token;
  const upload = (token: string) =>
    request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('\x89PNG\r\n\x1a\nimage', 'latin1'));

  const alice = await tokenOf('alice');
  await repeat(60, () => upload(alice));
  expect((await upload(alice)).status).toBe(429);
  expect(imgbb).toHaveBeenCalledTimes(60);
  expect((await upload(await tokenOf('bob'))).status).toBe(201);
});
