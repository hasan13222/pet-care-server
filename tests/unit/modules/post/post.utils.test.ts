import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  canReadFullPost,
  getPreview,
} from '../../../../src/app/modules/post/post.utils';

describe('getPreview', () => {
  it('returns the first third as plain text', () => {
    expect(getPreview('<p><b>one</b></p><p>two</p><img src="x">12345')).toBe(
      'one ',
    );
  });

  it('is at most 300 characters', () => {
    expect(getPreview('a'.repeat(3000))).toHaveLength(300);
  });

  it('does not cut an entity or an emoji in half', () => {
    expect(getPreview('<p>a&amp;bcdefg</p>')).toBe('a');
    expect(getPreview('🐶🐱🐰')).toBe('🐶');
  });

  it('handles an empty post', () => {
    expect(getPreview('')).toBe('');
  });
});

describe('canReadFullPost', () => {
  const viewer = { _id: new Types.ObjectId(), role: 'user' };
  const post = { type: 'premium', user: new Types.ObjectId() } as const;

  it('locks a premium post whose author was deleted', () => {
    const orphan = { ...post, user: null as unknown as Types.ObjectId };
    expect(canReadFullPost(orphan, viewer)).toBe(false);
  });

  it('opens regular posts, own posts and paid posts', () => {
    expect(canReadFullPost(post, viewer)).toBe(false);
    expect(canReadFullPost({ ...post, type: 'regular' }, viewer)).toBe(true);
    expect(canReadFullPost({ ...post, user: viewer._id }, viewer)).toBe(true);
    expect(canReadFullPost({ ...post, accessUser: [viewer._id] }, viewer)).toBe(
      true,
    );
  });
});
