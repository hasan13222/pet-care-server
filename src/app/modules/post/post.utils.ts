import { JwtPayload } from 'jsonwebtoken';
import { QueryFilter } from 'mongoose';
import { htmlToText } from '../../utils/sanitizeUserHtml';
import { USER_ROLE } from '../user/user.contsts';
import { POST_TYPE } from './post.consts';
import { TPost } from './post.interface';

const PREVIEW_MAX_LENGTH = 300;

export const canReadFullPost = (
  post: Pick<TPost, 'type' | 'user' | 'accessUser'>,
  viewer: JwtPayload,
) => {
  const viewerId = String(viewer._id);
  return (
    post.type !== POST_TYPE.premium ||
    viewer.role === USER_ROLE.admin ||
    // `user` is an id, a populated user, or null when the account is deleted.
    String(post.user?._id) === viewerId ||
    !!post.accessUser?.some((id) => String(id) === viewerId)
  );
};

/** Matches the posts a viewer may see: blocked ones only if they wrote them. */
export const visibleTo = (viewer: JwtPayload): QueryFilter<TPost> =>
  viewer.role === USER_ROLE.admin
    ? {}
    : { $or: [{ status: { $ne: 'blocked' } }, { user: viewer._id }] };

/** The first third of the text, without formatting or images. */
export const getPreview = (html: string) => {
  const characters = Array.from(htmlToText(html));
  const length = Math.min(
    Math.floor(characters.length / 3),
    PREVIEW_MAX_LENGTH,
  );
  // Drop an HTML entity, such as &amp;, that the cut left incomplete.
  return characters
    .slice(0, length)
    .join('')
    .replace(/&[^;\s]*$/, '');
};
