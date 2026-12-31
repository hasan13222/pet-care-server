import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../src/app';
import config from '../../src/app/config';

const png = Buffer.from('\x89PNG\r\n\x1a\nimage', 'latin1');
const url = 'https://i.ibb.co/cat.png';
const imgbb = vi.fn();
let token: string;

const upload = (body: Buffer, type = 'image/png') =>
  request(app)
    .post('/api/uploads')
    .set('Authorization', `Bearer ${token}`)
    .set('Content-Type', type)
    .send(body);

beforeEach(async () => {
  const user = { email: 'alice@example.com', password: 'correct-password' };
  await request(app)
    .post('/api/auth/signup')
    .send({ name: 'alice', ...user });
  token = (await request(app).post('/api/auth/login').send(user)).body.token;

  imgbb.mockReset();
  imgbb.mockResolvedValue(Response.json({ data: { display_url: url } }));
  vi.stubGlobal('fetch', imgbb);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('image upload', () => {
  it('sends the image to imgbb and returns its address', async () => {
    const res = await upload(png);

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ url });
    const [address, { body }] = imgbb.mock.calls[0];
    expect(address).toBe(
      'https://api.imgbb.com/1/upload?key=test-imgbb-key',
    );
    expect(body.get('image')).toBe(png.toString('base64'));
  });

  it('requires a login', async () => {
    token = 'none';
    expect((await upload(png)).status).toBe(401);
    expect(imgbb).not.toHaveBeenCalled();
  });

  it('refuses files that are not images, whatever they claim to be', async () => {
    const html = Buffer.from('<script>alert(1)</script>');
    for (const type of ['image/png', 'text/html', 'application/json']) {
      expect((await upload(html, type)).status).toBe(400);
    }
    expect(imgbb).not.toHaveBeenCalled();
  });

  it('refuses images over 4 MB', async () => {
    const res = await upload(Buffer.concat([png, Buffer.alloc(4 << 20)]));
    expect(res.status).toBe(413);
    expect(res.body.message).toBe('This is too large to send');
  });

  it.each([
    [
      'refuses',
      () => imgbb.mockResolvedValue(new Response('', { status: 400 })),
    ],
    ['is down', () => imgbb.mockRejectedValue(new Error('fetch failed'))],
    ['has no key', () => (config.imgbb_api_key = undefined)],
  ])('answers 502 without leaking the key when imgbb %s', async (_, arrange) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const key = config.imgbb_api_key;
    arrange();

    const res = await upload(png);
    config.imgbb_api_key = key;

    expect(res.status).toBe(502);
    expect(res.body.message).toMatch(/could not be uploaded/);
    expect(JSON.stringify([res.body, log.mock.calls])).not.toContain(key);
  });
});
