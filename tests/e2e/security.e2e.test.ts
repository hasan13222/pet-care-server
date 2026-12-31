import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../src/app';
import { Post } from '../../src/app/modules/post/post.model';
import { User } from '../../src/app/modules/user/user.model';

type TSession = { id: string; auth: { Authorization: string } };

const password = 'correct-password';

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

const createPost = async (session: TSession, body: object = {}) => {
  const res = await request(app)
    .post('/api/posts')
    .set(session.auth)
    .send({ description: '<p>Hello</p>', category: 'tip', ...body });
  return res.body.data._id as string;
};

const findPost = async (id: string) => {
  const post = await Post.findById(id).lean();
  return JSON.parse(JSON.stringify(post));
};

let alice: TSession;
let bob: TSession;

beforeEach(async () => {
  alice = await createSession('alice');
  bob = await createSession('bob');
});

describe('user data', () => {
  it('ignores role and password in a profile update', async () => {
    const before = await User.findById(bob.id).select('+password');
    const res = await request(app)
      .put('/api/users/me')
      .set(bob.auth)
      .send({ name: 'Bobby', role: 'admin', password: 'plain', following: [] });

    expect(res.status).toBe(200);
    const after = await User.findById(bob.id).select('+password');
    expect(after?.name).toBe('Bobby');
    expect(after?.role).toBe('user');
    expect(after?.password).toBe(before?.password);
  });

  it('does not return the password hash from signup or login', async () => {
    const email = 'carol@example.com';
    const signup = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'carol', email, password });
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    expect(signup.body.data.email).toBe(email);
    expect(signup.body.data).not.toHaveProperty('password');
    expect(login.body.data.email).toBe(email);
    expect(login.body.data).not.toHaveProperty('password');
  });

  it('answers 409 without leaking details when the email is taken', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'x', email: 'alice@example.com', password });

    expect(res.status).toBe(409);
    expect(res.body.message).not.toContain('E11000');
  });

  it('requires a login for the user and follower lists', async () => {
    for (const path of ['/api/users', `/api/users/followers/${alice.id}`]) {
      const res = await request(app).get(path);
      expect(res.status).toBe(401);
      expect(res.body.data).toBeUndefined();
    }
  });

  it('hides emails and roles of other users', async () => {
    await createPost(alice);
    await request(app)
      .patch(`/api/users/${bob.id}/follow`)
      .set(bob.auth)
      .send({ following: alice.id });

    const responses = await Promise.all([
      request(app).get('/api/users').set(bob.auth),
      request(app).get(`/api/users/followers/${alice.id}`).set(bob.auth),
      request(app).get(`/api/users/${alice.id}`).set(bob.auth),
      request(app).get('/api/posts').set(bob.auth),
      request(app).get(`/api/posts/${alice.id}`).set(bob.auth),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(200);
      const text = JSON.stringify(res.body.data);
      expect(text).toMatch(/alice|bob/);
      expect(text).not.toContain('@example.com');
      expect(text).not.toContain('"role"');
    }
  });

  it('shows phone and address only to their owner', async () => {
    const contact = { phone: '555-0100', address: '12 Kennel Road' };
    await request(app).put('/api/users/me').set(alice.auth).send(contact);
    await User.findByIdAndUpdate(bob.id, { role: 'admin' });

    const own = await request(app).get('/api/users/me').set(alice.auth);
    expect(own.body.data).toMatchObject(contact);
    for (const [method, path] of [
      ['get', ''],
      ['patch', '/promote'],
      ['delete', ''],
    ] as const) {
      const res = await request(app)
        [method](`/api/users/${alice.id}${path}`)
        .set(bob.auth);
      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('alice');
      expect(res.body.data).not.toHaveProperty('phone');
      expect(res.body.data).not.toHaveProperty('address');
    }
  });

  it('checks the current role, not the one in the token', async () => {
    const remove = (id: string) =>
      request(app).delete(`/api/users/${id}`).set(bob.auth);

    expect((await remove(alice.id)).status).toBe(401);
    await User.findByIdAndUpdate(bob.id, { role: 'admin' });
    expect((await remove(alice.id)).status).toBe(200);
    await User.findByIdAndUpdate(bob.id, { role: 'user' });
    expect((await remove(bob.id)).status).toBe(401);
  });

  it('follows and unfollows only for the logged-in user', async () => {
    const send = (action: string, following: unknown) =>
      request(app)
        .patch(`/api/users/${alice.id}/${action}`)
        .set(bob.auth)
        .send({ following });

    expect((await send('follow', alice.id)).status).toBe(200);
    expect((await User.findById(alice.id))?.following).toHaveLength(0);
    expect(String((await User.findById(bob.id))?.following)).toBe(alice.id);

    expect((await send('unfollow', alice.id)).status).toBe(200);
    expect((await User.findById(bob.id))?.following).toHaveLength(0);

    expect((await send('follow', bob.id)).status).toBe(400);
    expect((await send('follow', { $ne: null })).status).toBe(400);
  });
});

describe('post ownership', () => {
  it('lets only the author or an admin update a post', async () => {
    const id = await createPost(alice);
    const update = (session: TSession, description: string) =>
      request(app)
        .patch(`/api/posts/${id}`)
        .set(session.auth)
        .send({ description, user: bob.id, accessUser: [bob.id] });

    expect((await update(bob, 'hacked')).status).toBe(403);
    expect((await findPost(id)).description).toBe('<p>Hello</p>');

    expect((await update(alice, 'mine')).status).toBe(200);
    expect(await findPost(id)).toMatchObject({
      description: 'mine',
      user: alice.id,
      accessUser: [],
    });

    await User.findByIdAndUpdate(bob.id, { role: 'admin' });
    expect((await update(bob, 'moderated')).status).toBe(200);
  });

  it('lets only the author or an admin delete a post', async () => {
    const id = await createPost(alice);
    const remove = (session: TSession) =>
      request(app).delete(`/api/posts/${id}`).set(session.auth);

    expect((await remove(bob)).status).toBe(403);
    expect(await Post.countDocuments()).toBe(1);
    expect((await remove(alice)).status).toBe(200);
    expect(await Post.countDocuments()).toBe(0);
    expect((await remove(alice)).status).toBe(404);
  });
});

describe('blocked posts', () => {
  let id: string;
  let carol: TSession;
  const setStatus = (session: TSession, status: string) =>
    request(app)
      .patch(`/api/posts/${id}`)
      .set(session.auth)
      .send({ status });
  const seenBy = async (session: TSession) => {
    const lists = await Promise.all(
      ['', `/${alice.id}`].map((path) =>
        request(app).get(`/api/posts${path}`).set(session.auth),
      ),
    );
    return lists.map(({ body }) => body.data.length);
  };

  beforeEach(async () => {
    carol = await createSession('carol');
    await User.findByIdAndUpdate(carol.id, { role: 'admin' });
    id = await createPost(alice, { type: 'premium' });
  });

  it('are shown only to their author and admins', async () => {
    expect(await seenBy(bob)).toEqual([1, 1]);
    expect((await setStatus(carol, 'blocked')).status).toBe(200);

    expect(await seenBy(bob)).toEqual([0, 0]);
    expect(await seenBy(alice)).toEqual([1, 1]);
    expect(await seenBy(carol)).toEqual([1, 1]);
    const own = await request(app).get('/api/posts/my-post').set(alice.auth);
    expect(own.body.data).toHaveLength(1);
  });

  it('can not be voted on, answered or bought by others', async () => {
    await setStatus(carol, 'blocked');
    for (const [path, body] of [
      ['interact', { upvote: bob.id }],
      ['interact', { comments: { comment: 'hi' } }],
      ['payment', {}],
    ] as const) {
      const res = await request(app)
        .patch(`/api/posts/${id}/${path}`)
        .set(bob.auth)
        .send(body);
      expect(res.status).toBe(404);
    }
  });

  it('are blocked and unblocked only by admins', async () => {
    expect((await setStatus(alice, 'blocked')).status).toBe(403);
    await setStatus(carol, 'blocked');
    expect((await setStatus(alice, 'active')).status).toBe(403);
    expect((await findPost(id)).status).toBe('blocked');

    const created = await createPost(bob, { status: 'blocked' });
    expect((await findPost(created)).status).toBe('active');
  });
});

it('keeps the posts of a deleted user, without an author', async () => {
  await createPost(alice);
  await User.findByIdAndDelete(alice.id);
  const res = await request(app).get('/api/posts').set(bob.auth);
  expect(res.body.data).toMatchObject([
    { description: '<p>Hello</p>', user: null },
  ]);
});

it('never shows who paid for a post', async () => {
  const id = await createPost(alice, { type: 'premium' });
  await Post.findByIdAndUpdate(id, { accessUser: [bob.id] });
  const responses = await Promise.all([
    request(app).get('/api/posts').set(bob.auth),
    request(app).get('/api/posts/my-post').set(alice.auth),
    request(app).get(`/api/posts/${alice.id}`).set(bob.auth),
    request(app)
      .patch(`/api/posts/${id}/interact`)
      .set(bob.auth)
      .send({ upvote: bob.id }),
  ]);
  for (const { status, body } of responses) {
    expect(status).toBe(200);
    const [post] = [body.data].flat();
    expect(post.isLocked).toBe(false);
    expect(post).not.toHaveProperty('accessUser');
  }
});

describe('post interactions', () => {
  let postId: string;
  const interact = (session: TSession, body: object, query: object = {}) =>
    request(app)
      .patch(`/api/posts/${postId}/interact`)
      .query(query)
      .set(session.auth)
      .send(body);

  beforeEach(async () => {
    postId = await createPost(alice);
  });

  it('counts one vote per user, whoever the request names', async () => {
    await interact(bob, { upvote: alice.id });
    await interact(bob, { upvote: bob.id });
    expect((await findPost(postId)).upvote).toEqual([bob.id]);

    await interact(bob, { downvote: bob.id });
    expect(await findPost(postId)).toMatchObject({
      upvote: [],
      downvote: [bob.id],
    });
  });

  it('rejects unknown fields and gives no premium access', async () => {
    expect((await interact(bob, { accessUser: bob.id })).status).toBe(400);
    expect((await interact(bob, {})).status).toBe(400);

    await interact(bob, { upvote: bob.id, accessUser: bob.id });
    expect((await findPost(postId)).accessUser).toEqual([]);
  });

  it('writes comments and replies as the logged-in user', async () => {
    await interact(bob, { comments: { userId: alice.id, comment: 'hi' } });
    const [comment] = (await findPost(postId)).comments;
    expect(comment).toMatchObject({ userId: bob.id, comment: 'hi' });

    await interact(bob, {
      replies: { userId: alice.id, commentId: comment._id, reply: 'yo' },
    });
    expect((await findPost(postId)).replies[0]).toMatchObject({
      userId: bob.id,
      commentId: comment._id,
    });

    const orphan = await interact(bob, {
      replies: { commentId: postId, reply: 'no such comment' },
    });
    expect(orphan.status).toBe(404);
  });

  it('edits a comment in place so its replies stay attached', async () => {
    await interact(bob, { comments: { comment: 'first' } });
    await interact(alice, { comments: { comment: 'second' } });
    const [{ _id }] = (await findPost(postId)).comments;
    await interact(alice, { replies: { commentId: _id, reply: 'reply' } });

    const edit = (session: TSession, comment: string) =>
      interact(
        session,
        { comments: { _id, userId: session.id, comment } },
        { updateComment: 'edit' },
      );
    expect((await edit(alice, 'hacked')).status).toBe(404);
    expect((await edit(bob, '')).status).toBe(400);
    expect((await edit(bob, 'edited')).status).toBe(200);

    const post = await findPost(postId);
    expect(post.comments.map((c: { comment: string }) => c.comment)).toEqual([
      'edited',
      'second',
    ]);
    expect(post.comments[0]._id).toBe(_id);
    expect(post.replies[0].commentId).toBe(_id);
  });

  it('lets only the writer edit or delete a reply or delete a comment', async () => {
    await interact(bob, { comments: { comment: 'comment' } });
    const commentId = (await findPost(postId)).comments[0]._id;
    await interact(bob, { replies: { commentId, reply: 'reply' } });
    const replyId = (await findPost(postId)).replies[0]._id;

    const editReply = (session: TSession) =>
      interact(
        session,
        { replies: { _id: replyId, commentId, reply: 'edited' } },
        { updateReply: 'edit' },
      );
    const deleteReply = (session: TSession) =>
      interact(
        session,
        { replies: { _id: replyId } },
        { updateReply: 'delete' },
      );
    const deleteComment = (session: TSession) =>
      interact(
        session,
        { comments: { _id: commentId } },
        { updateComment: 'delete' },
      );

    for (const action of [editReply, deleteReply, deleteComment]) {
      expect((await action(alice)).status).toBe(404);
    }
    expect((await editReply(bob)).status).toBe(200);
    expect((await findPost(postId)).replies[0]).toMatchObject({
      _id: replyId,
      reply: 'edited',
    });
    expect((await deleteReply(bob)).status).toBe(200);
    expect((await deleteComment(bob)).status).toBe(200);
    expect(await findPost(postId)).toMatchObject({ comments: [], replies: [] });
  });
});

describe('user HTML', () => {
  const dirty = '<p>Hi<img src="x" onerror="alert(1)"></p><script>1</script>';
  const unsafe = /onerror|<script/;

  it('is sanitized when it is saved', async () => {
    const id = await createPost(alice, { description: dirty });
    await request(app)
      .patch(`/api/posts/${id}/interact`)
      .set(bob.auth)
      .send({ comments: { comment: dirty } });

    const stored = JSON.stringify(await findPost(id));
    expect(stored).toContain('<p>Hi');
    expect(stored).not.toMatch(unsafe);
  });

  it('is sanitized when older content is read', async () => {
    const commentId = '64b000000000000000000001';
    await Post.create({
      user: alice.id,
      category: 'tip',
      description: dirty,
      comments: [{ _id: commentId, userId: bob.id, comment: dirty }],
      replies: [{ commentId, userId: bob.id, reply: dirty }],
    });

    for (const path of ['', '/my-post', `/${alice.id}`]) {
      const res = await request(app).get(`/api/posts${path}`).set(alice.auth);
      const text = JSON.stringify(res.body.data);
      expect(text).toContain('<p>Hi');
      expect(text).not.toMatch(unsafe);
      expect(res.body.data[0].replies[0].userId.name).toBe('bob');
    }
  });
});
