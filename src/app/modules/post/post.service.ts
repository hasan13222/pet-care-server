import { StatusCodes } from 'http-status-codes';
import { JwtPayload } from 'jsonwebtoken';
import { FilterQuery, HydratedDocument, UpdateQuery } from 'mongoose';
import AppError from '../../errors/AppError';
import { sanitizeUserHtml } from '../../utils/sanitizeUserHtml';
import { USER_ROLE, PUBLIC_USER_FIELDS } from '../user/user.contsts';
import { TPost, TPostInteraction } from './post.interface';
import { Post } from './post.model';

// Posts saved before HTML was sanitized on save still need it when they are read.
const toSafePost = (post: HydratedDocument<TPost>) => {
  const data = post.toObject();
  if (data.description) {
    data.description = sanitizeUserHtml(data.description);
  }
  data.comments?.forEach((item) => {
    item.comment = sanitizeUserHtml(item.comment);
  });
  data.replies?.forEach((item) => {
    item.reply = sanitizeUserHtml(item.reply);
  });
  return data;
};

const withSafeDescription = <T extends Partial<TPost>>(payload: T): T =>
  payload.description === undefined
    ? payload
    : { ...payload, description: sanitizeUserHtml(payload.description) };

const findPosts = async (filter: FilterQuery<TPost>, limit = 0) => {
  const result = await Post.find(filter)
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
    .sort('-createdAt')
    .limit(limit);
  return result.map(toSafePost);
};

const createPostIntoDB = async (payload: TPost) => {
  const result = await Post.create(withSafeDescription(payload));
  return toSafePost(result);
};

const getMyPostFromDB = (userId: string) => findPosts({ user: userId });

const getUserPostFromDB = (userId: string) => findPosts({ user: userId });

const getAllPostFromDB = (limit: number) => findPosts({}, limit || 0);

const getPostsSummaryFromDB = async () => {
  const posts = await Post.estimatedDocumentCount();
  const premiumPosts = await Post.countDocuments({ type: 'premium' });
  const tips = await Post.countDocuments({ category: 'tip' });
  return { posts, premiumPosts, tips };
};

// const getSingleFromDB = async (id: string) => {
//   const result = await Post.findById(id);
//   return result;
// };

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
  filter: FilterQuery<TPost>,
  update: UpdateQuery<TPost>,
  notFoundMessage = 'Post not found',
) => {
  const result = await Post.findOneAndUpdate(filter, update, { new: true });
  if (!result) {
    throw new AppError(StatusCodes.NOT_FOUND, notFoundMessage);
  }
  return toSafePost(result);
};

const updatePostIntoDB = async (
  id: string,
  user: JwtPayload,
  payload: Partial<TPost>,
) => {
  await checkCanModifyPost(id, user);
  return updateMatchingPost({ _id: id }, withSafeDescription(payload));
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
  userId: string,
  { _id, comment }: NonNullable<TPostInteraction['comments']>,
  action: unknown,
) => {
  const ownComment = {
    _id: postId,
    comments: { $elemMatch: { _id, userId } },
  };
  if (action === 'edit') {
    return updateMatchingPost(
      ownComment,
      { $set: { 'comments.$.comment': requireText(comment) } },
      'Comment not found',
    );
  }
  if (action === 'delete') {
    return updateMatchingPost(
      ownComment,
      { $pull: { comments: { _id, userId } } },
      'Comment not found',
    );
  }
  return updateMatchingPost(
    { _id: postId },
    { $push: { comments: { userId, comment: requireText(comment) } } },
  );
};

const interactWithReply = (
  postId: string,
  userId: string,
  { _id, commentId, reply }: NonNullable<TPostInteraction['replies']>,
  action: unknown,
) => {
  const ownReply = { _id: postId, replies: { $elemMatch: { _id, userId } } };
  if (action === 'edit') {
    return updateMatchingPost(
      ownReply,
      { $set: { 'replies.$.reply': requireText(reply) } },
      'Reply not found',
    );
  }
  if (action === 'delete') {
    return updateMatchingPost(
      ownReply,
      { $pull: { replies: { _id, userId } } },
      'Reply not found',
    );
  }
  return updateMatchingPost(
    { _id: postId, comments: { $elemMatch: { _id: commentId } } },
    { $push: { replies: { userId, commentId, reply: requireText(reply) } } },
    'Comment not found',
  );
};

const interactPostIntoDB = async (
  id: string,
  userId: string,
  payload: TPostInteraction,
  query: { updateComment?: unknown; updateReply?: unknown },
) => {
  if (payload.comments) {
    return interactWithComment(
      id,
      userId,
      payload.comments,
      query.updateComment,
    );
  }
  if (payload.replies) {
    return interactWithReply(id, userId, payload.replies, query.updateReply);
  }
  return updateMatchingPost(
    { _id: id },
    payload.upvote !== undefined
      ? { $addToSet: { upvote: userId }, $pull: { downvote: userId } }
      : { $addToSet: { downvote: userId }, $pull: { upvote: userId } },
  );
};

const accessUserForPremiumPostIntoDB = (id: string, userId: string) =>
  updateMatchingPost({ _id: id }, { $addToSet: { accessUser: userId } });

const deletePostFromDB = async (id: string, user: JwtPayload) => {
  await checkCanModifyPost(id, user);
  const result = await Post.findByIdAndDelete(id);
  return result && toSafePost(result);
};

export const PostServices = {
  createPostIntoDB,
  getAllPostFromDB,
  updatePostIntoDB,
  deletePostFromDB,
  // getSingleFromDB,
  getMyPostFromDB,
  interactPostIntoDB,
  accessUserForPremiumPostIntoDB,
  getUserPostFromDB,
  getPostsSummaryFromDB,
};
