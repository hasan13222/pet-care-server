import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../src/app';
import { Post } from '../../src/app/modules/post/post.model';

let auth: { Authorization: string };
let userId: string;

const post = (description: string) =>
  request(app)
    .post('/api/posts')
    .set(auth)
    .send({ description, category: 'tip' });

const getPage = async (query: object) => {
  const res = await request(app).get('/api/posts').query(query).set(auth);
  const posts: { _id: string; description: string }[] = res.body.data ?? [];
  return {
    status: res.status,
    texts: posts.map(({ description }) => description),
    last: posts[posts.length - 1]?._id,
  };
};

beforeEach(async () => {
  const user = { email: 'alice@example.com', password: 'correct-password' };
  await request(app)
    .post('/api/auth/signup')
    .send({ name: 'alice', ...user });
  const { body } = await request(app).post('/api/auth/login').send(user);
  auth = { Authorization: `Bearer ${body.token}` };
  userId = body.data._id;
  for (const text of ['1', '2', '3', '4', '5']) await post(text);
});

describe('feed pages', () => {
  it('continues after the last post, even when a new one is added', async () => {
    const first = await getPage({ limit: 2 });
    expect(first.texts).toEqual(['5', '4']);

    await post('6');
    const second = await getPage({ limit: 2, before: first.last });
    expect(second.texts).toEqual(['3', '2']);
    const third = await getPage({ limit: 2, before: second.last });
    expect(third.texts).toEqual(['1']);
    const end = await getPage({ limit: 2, before: third.last });
    expect(end).toMatchObject({ status: 200, texts: [] });
  });

  it.each([{}, { limit: 'x' }, { limit: -1 }, { limit: 0 }, { limit: 1000 }])(
    'never returns every post: %o',
    async (query) => {
      await Post.insertMany(
        Array.from({ length: 60 }, () => ({ user: userId, category: 'tip' })),
      );
      const size = query.limit === 1000 ? 50 : 10;
      expect((await getPage(query)).texts).toHaveLength(size);
    },
  );

  it('rejects an invalid cursor', async () => {
    expect((await getPage({ before: 'x' })).status).toBe(400);
    expect((await getPage({ 'before[$ne]': 'x' })).status).toBe(400);
  });
});

// The frontend shows these dates.
it('dates comments and replies', async () => {
  const { _id } = (await post('dated')).body.data;
  const interact = (body: object) =>
    request(app).patch(`/api/posts/${_id}/interact`).set(auth).send(body);

  const { comments } = (await interact({ comments: { comment: 'c' } })).body
    .data;
  const { replies } = (
    await interact({ replies: { commentId: comments[0]._id, reply: 'r' } })
  ).body.data;

  for (const { createdAt } of [comments[0], replies[0]]) {
    expect(Date.now() - Date.parse(createdAt)).toBeLessThan(60_000);
  }
});
