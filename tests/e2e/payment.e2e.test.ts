import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../src/app';
import { Payment } from '../../src/app/modules/payment/payment.model';
import { Post } from '../../src/app/modules/post/post.model';
import { User } from '../../src/app/modules/user/user.model';
import { fakeIntents } from '../helpers/fakeStripe';

type TSession = { id: string; auth: { Authorization: string } };

const password = 'correct-password';
const image = 'https://i.ibb.co/secret.png';
const description = `<p>Start of the tip.</p><p>${'More words. '.repeat(10)}THE SECRET</p>`;

const createSession = async (name: string): Promise<TSession> => {
  const email = `${name}@example.com`;
  await request(app).post('/api/auth/signup').send({ name, email, password });
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password });
  return {
    id: res.body.data._id,
    auth: { Authorization: `Bearer ${res.body.token}` },
  };
};

const createPost = async (session: TSession, type: string) => {
  const res = await request(app)
    .post('/api/posts')
    .set(session.auth)
    .send({ description, type, category: 'tip', image_attachments: [image] });
  return res.body.data._id as string;
};

let alice: TSession;
let bob: TSession;
let carol: TSession;
let postId: string;

const start = (session: TSession, id = postId) =>
  request(app).patch(`/api/posts/${id}/payment`).set(session.auth);
const confirm = (session: TSession, id = postId) =>
  request(app).patch(`/api/posts/${id}/payment/confirm`).set(session.auth);
const readPost = async (session: TSession, id = postId) => {
  const res = await request(app).get('/api/posts').set(session.auth);
  return res.body.data.find((post: { _id: string }) => post._id === id);
};

beforeEach(async () => {
  await Payment.init();
  alice = await createSession('alice');
  bob = await createSession('bob');
  carol = await createSession('carol');
  postId = await createPost(alice, 'premium');
});

describe('premium payment', () => {
  it('charges $20 and names the post and the user', async () => {
    const res = await start(bob).send({ accessUser: alice.id });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      hasAccess: false,
      clientSecret: 'pi_1_secret',
    });
    expect(fakeIntents).toEqual([
      expect.objectContaining({
        amount: 2000,
        currency: 'usd',
        metadata: { postId, userId: bob.id },
      }),
    ]);
  });

  it('gives access only after Stripe reports the payment as done', async () => {
    expect((await confirm(bob)).status).toBe(402);
    await start(bob);
    expect((await readPost(bob)).isLocked).toBe(true);
    expect((await confirm(bob)).status).toBe(402);
    expect((await readPost(bob)).isLocked).toBe(true);

    fakeIntents[0].status = 'succeeded';
    expect((await confirm(bob)).status).toBe(200);
    expect(await readPost(bob)).toMatchObject({
      isLocked: false,
      description,
      image_attachments: [image],
    });
    expect((await confirm(bob)).status).toBe(200);
    expect((await Post.findById(postId))?.accessUser).toHaveLength(1);
  });

  it('does not accept a payment by another user or for another post', async () => {
    const otherId = await createPost(alice, 'premium');
    await start(bob);
    await start(carol);
    await start(bob, otherId);
    fakeIntents[0].status = 'succeeded';

    expect((await confirm(carol)).status).toBe(402);
    expect((await confirm(bob, otherId)).status).toBe(402);
    expect((await confirm(bob)).status).toBe(200);
  });

  it('never charges twice for one post', async () => {
    await start(bob);
    expect((await start(bob)).body.data.clientSecret).toBe('pi_1_secret');

    // Paid, but the browser never called confirm.
    fakeIntents[0].status = 'succeeded';
    expect((await start(bob)).body.data).toEqual({ hasAccess: true });
    expect((await readPost(bob)).isLocked).toBe(false);
    expect(fakeIntents).toHaveLength(1);
  });

  it('starts over when the earlier payment was canceled', async () => {
    await start(bob);
    fakeIntents[0].status = 'canceled';
    expect((await start(bob)).body.data.clientSecret).toBe('pi_2_secret');

    fakeIntents[1].status = 'succeeded';
    expect((await confirm(bob)).status).toBe(200);
  });

  it('takes no payment when there is nothing to buy', async () => {
    const freeId = await createPost(alice, 'regular');
    expect((await start(bob, freeId)).status).toBe(400);
    expect((await start(bob, '64b000000000000000000001')).status).toBe(404);
    expect((await start(alice)).body.data).toEqual({ hasAccess: true });
    expect(fakeIntents).toHaveLength(0);
  });
});

describe('premium preview', () => {
  it('never sends the full content to someone who has not paid', async () => {
    const interact = (body: object) =>
      request(app)
        .patch(`/api/posts/${postId}/interact`)
        .set(bob.auth)
        .send(body);
    const responses = [
      await request(app).get('/api/posts').set(bob.auth),
      await request(app).get(`/api/posts/${alice.id}`).set(bob.auth),
      await interact({ upvote: bob.id }),
      await interact({ comments: { comment: 'nice' } }),
    ];

    for (const res of responses) {
      expect(res.status).toBe(200);
      const text = JSON.stringify(res.body.data);
      expect(text).toContain('Start of the tip. More');
      expect(text).not.toContain('SECRET');
      expect(text).not.toContain(image);
    }
  });

  it('sends everything to the author, admins and earlier buyers', async () => {
    await User.findByIdAndUpdate(bob.id, { role: 'admin' });
    await Post.findByIdAndUpdate(postId, { accessUser: [carol.id] });

    for (const session of [alice, bob, carol]) {
      expect(await readPost(session)).toMatchObject({
        isLocked: false,
        description,
        image_attachments: [image],
      });
    }
  });
});
