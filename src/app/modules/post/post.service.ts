import { StatusCodes } from 'http-status-codes';
import { JwtPayload } from 'jsonwebtoken';
import { QueryFilter, HydratedDocument, UpdateQuery } from 'mongoose';
import AppError from '../../errors/AppError';
import { sanitizeUserHtml } from '../../utils/sanitizeUserHtml';
import { USER_ROLE, PUBLIC_USER_FIELDS } from '../user/user.contsts';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from './post.consts';
import { TPost, TPostInteraction } from './post.interface';
import { Post } from './post.model';
import { canReadFullPost, getPreview, visibleTo } from './post.utils';

// Every post in a response goes through here. It hides premium content from
// viewers who have not paid, and sanitizes HTML saved before that was done on save.
const toSafePost = (post: HydratedDocument<TPost>, viewer: JwtPayload) => {
  // Who else paid is nobody's business, so it never leaves the server.
  const { accessUser, ...data } = post.toObject();
  const isLocked = !canReadFullPost({ ...data, accessUser }, viewer);
  if (data.description) {
    data.description = sanitizeUserHtml(data.description);
  }
  data.comments?.forEach((item) => {
    item.comment = sanitizeUserHtml(item.comment);
  });
  data.replies?.forEach((item) => {
    item.reply = sanitizeUserHtml(item.reply);
  });
  if (isLocked) {
    data.description = getPreview(data.description ?? '');
    data.image_attachments = [];
  }
  return { ...data, isLocked };
};

const withSafeDescription = <T extends Partial<TPost>>(payload: T): T =>
  payload.description === undefined
    ? payload
    : { ...payload, description: sanitizeUserHtml(payload.description) };

const findPosts = async (
  viewer: JwtPayload,
  filter: QueryFilter<TPost>,
  limit = 0, // 0 is no limit
) => {
  const result = await Post.find({ ...filter, ...visibleTo(viewer) })
    .populate('user', PUBLIC_USER_FIELDS)
    .populate({
      path: 'comments.userId',
      model: 'User',
      select: PUBLIC_USER_FIELDS,
    })
    .populate({
      path: 'replies.userId',
      model: 'User',
      select: PUBLIC_USER_FIELDS,
    })
    // Newest first. Ids start with the creation time and, unlike dates, are
    // unique, so a page can start exactly after the last one.
    .sort('-_id')
    .limit(limit);
  return result.map((post) => toSafePost(post, viewer));
};

const createPostIntoDB = async (user: JwtPayload, payload: TPost) => {
  const result = await Post.create(
    withSafeDescription({ ...payload, user: user._id }),
  );
  return toSafePost(result, user);
};

const getMyPostFromDB = (viewer: JwtPayload) =>
  findPosts(viewer, { user: viewer._id });

const getUserPostFromDB = (viewer: JwtPayload, userId: string) =>
  findPosts(viewer, { user: userId });

/** `before` is the id of the last post on the previous page. */
const getAllPostFromDB = (
  viewer: JwtPayload,
  limit: number,
  before?: unknown,
) =>
  findPosts(
    viewer,
    before ? { _id: { $lt: before } } : {},
    limit > 0 ? Math.min(Math.ceil(limit), MAX_PAGE_SIZE) : DEFAULT_PAGE_SIZE,
  );

const getPostsSummaryFromDB = async () => {
  const posts = await Post.estimatedDocumentCount();
  const premiumPosts = await Post.countDocuments({ type: 'premium' });
  const tips = await Post.countDocuments({ category: 'tip' });
  return { posts, premiumPosts, tips };
};

const checkCanModifyPost = async (id: string, user: JwtPayload) => {
  const post = await Post.findById(id);
  if (!post) {
    throw new AppError(StatusCodes.NOT_FOUND, 'Post not found');
  }
  if (!post.user.equals(user._id) && user.role !== USER_ROLE.admin) {
    throw new AppError(
      StatusCodes.FORBIDDEN,
      'You can only change your own posts',
    );
  }
};

const updateMatchingPost = async (
  user: JwtPayload,
  filter: QueryFilter<TPost>,
  update: UpdateQuery<TPost>,
  notFoundMessage = 'Post not found',
) => {
  const result = await Post.findOneAndUpdate(
    { ...filter, ...visibleTo(user) },
    update,
    { returnDocument: 'after' },
  );
  if (!result) {
    throw new AppError(StatusCodes.NOT_FOUND, notFoundMessage);
  }
  return toSafePost(result, user);
};

const updatePostIntoDB = async (
  id: string,
  user: JwtPayload,
  payload: Partial<TPost>,
) => {
  await checkCanModifyPost(id, user);
  if (payload.status !== undefined && user.role !== USER_ROLE.admin) {
    throw new AppError(
      StatusCodes.FORBIDDEN,
      'Only admins can block or unblock a post',
    );
  }
  return updateMatchingPost(user, { _id: id }, withSafeDescription(payload));
};

const requireText = (html: string | undefined) => {
  const text = sanitizeUserHtml(html ?? '').trim();
  if (!text) {
    throw new AppError(StatusCodes.BAD_REQUEST, 'The text can not be empty');
  }
  return text;
};

const interactWithComment = (
  postId: string,
  user: JwtPayload,
  { _id, comment }: NonNullable<TPostInteraction['comments']>,
  action: unknown,
) => {
  const userId = user._id;
  const ownComment = {
    _id: postId,
    comments: { $elemMatch: { _id, userId } },
  };
  if (action === 'edit') {
    return updateMatchingPost(
      user,
      ownComment,
      { $set: { 'comments.$.comment': requireText(comment) } },
      'Comment not found',
    );
  }
  if (action === 'delete') {
    return updateMatchingPost(
      user,
      ownComment,
      { $pull: { comments: { _id, userId } } },
      'Comment not found',
    );
  }
  return updateMatchingPost(
    user,
    { _id: postId },
    { $push: { comments: { userId, comment: requireText(comment) } } },
  );
};

const interactWithReply = (
  postId: string,
  user: JwtPayload,
  { _id, commentId, reply }: NonNullable<TPostInteraction['replies']>,
  action: unknown,
) => {
  const userId = user._id;
  const ownReply = { _id: postId, replies: { $elemMatch: { _id, userId } } };
  if (action === 'edit') {
    return updateMatchingPost(
      user,
      ownReply,
      { $set: { 'replies.$.reply': requireText(reply) } },
      'Reply not found',
    );
  }
  if (action === 'delete') {
    return updateMatchingPost(
      user,
      ownReply,
      { $pull: { replies: { _id, userId } } },
      'Reply not found',
    );
  }
  return updateMatchingPost(
    user,
    { _id: postId, comments: { $elemMatch: { _id: commentId } } },
    { $push: { replies: { userId, commentId, reply: requireText(reply) } } },
    'Comment not found',
  );
};

const interactPostIntoDB = async (
  id: string,
  user: JwtPayload,
  payload: TPostInteraction,
  query: { updateComment?: unknown; updateReply?: unknown },
) => {
  const userId = user._id;
  if (payload.comments) {
    return interactWithComment(id, user, payload.comments, query.updateComment);
  }
  if (payload.replies) {
    return interactWithReply(id, user, payload.replies, query.updateReply);
  }
  return updateMatchingPost(
    user,
    { _id: id },
    payload.upvote !== undefined
      ? { $addToSet: { upvote: userId }, $pull: { downvote: userId } }
      : { $addToSet: { downvote: userId }, $pull: { upvote: userId } },
  );
};

const deletePostFromDB = async (id: string, user: JwtPayload) => {
  await checkCanModifyPost(id, user);
  const result = await Post.findByIdAndDelete(id);
  return result && toSafePost(result, user);
};

export const PostServices = {
  createPostIntoDB,
  getAllPostFromDB,
  updatePostIntoDB,
  deletePostFromDB,
  getMyPostFromDB,
  interactPostIntoDB,
  getUserPostFromDB,
  getPostsSummaryFromDB,
};
