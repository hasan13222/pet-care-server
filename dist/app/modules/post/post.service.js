"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PostServices = void 0;
const http_status_codes_1 = require("http-status-codes");
const AppError_1 = __importDefault(require("../../errors/AppError"));
const sanitizeUserHtml_1 = require("../../utils/sanitizeUserHtml");
const user_contsts_1 = require("../user/user.contsts");
const post_model_1 = require("./post.model");
// Posts saved before HTML was sanitized on save still need it when they are read.
const toSafePost = (post) => {
    var _a, _b;
    const data = post.toObject();
    if (data.description) {
        data.description = (0, sanitizeUserHtml_1.sanitizeUserHtml)(data.description);
    }
    (_a = data.comments) === null || _a === void 0 ? void 0 : _a.forEach((item) => {
        item.comment = (0, sanitizeUserHtml_1.sanitizeUserHtml)(item.comment);
    });
    (_b = data.replies) === null || _b === void 0 ? void 0 : _b.forEach((item) => {
        item.reply = (0, sanitizeUserHtml_1.sanitizeUserHtml)(item.reply);
    });
    return data;
};
const withSafeDescription = (payload) => payload.description === undefined
    ? payload
    : Object.assign(Object.assign({}, payload), { description: (0, sanitizeUserHtml_1.sanitizeUserHtml)(payload.description) });
const findPosts = (filter_1, ...args_1) => __awaiter(void 0, [filter_1, ...args_1], void 0, function* (filter, limit = 0) {
    const result = yield post_model_1.Post.find(filter)
        .populate('user', user_contsts_1.PUBLIC_USER_FIELDS)
        .populate({
        path: 'comments.userId',
        model: 'User',
        select: user_contsts_1.PUBLIC_USER_FIELDS,
    })
        .populate({
        path: 'replies.userId',
        model: 'User',
        select: user_contsts_1.PUBLIC_USER_FIELDS,
    })
        .sort('-createdAt')
        .limit(limit);
    return result.map(toSafePost);
});
const createPostIntoDB = (payload) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield post_model_1.Post.create(withSafeDescription(payload));
    return toSafePost(result);
});
const getMyPostFromDB = (userId) => findPosts({ user: userId });
const getUserPostFromDB = (userId) => findPosts({ user: userId });
const getAllPostFromDB = (limit) => findPosts({}, limit || 0);
const getPostsSummaryFromDB = () => __awaiter(void 0, void 0, void 0, function* () {
    const posts = yield post_model_1.Post.estimatedDocumentCount();
    const premiumPosts = yield post_model_1.Post.countDocuments({ type: 'premium' });
    const tips = yield post_model_1.Post.countDocuments({ category: 'tip' });
    return { posts, premiumPosts, tips };
});
// const getSingleFromDB = async (id: string) => {
//   const result = await Post.findById(id);
//   return result;
// };
const checkCanModifyPost = (id, user) => __awaiter(void 0, void 0, void 0, function* () {
    const post = yield post_model_1.Post.findById(id);
    if (!post) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, 'Post not found');
    }
    if (!post.user.equals(user._id) && user.role !== user_contsts_1.USER_ROLE.admin) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.FORBIDDEN, 'You can only change your own posts');
    }
});
const updateMatchingPost = (filter_1, update_1, ...args_1) => __awaiter(void 0, [filter_1, update_1, ...args_1], void 0, function* (filter, update, notFoundMessage = 'Post not found') {
    const result = yield post_model_1.Post.findOneAndUpdate(filter, update, { new: true });
    if (!result) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, notFoundMessage);
    }
    return toSafePost(result);
});
const updatePostIntoDB = (id, user, payload) => __awaiter(void 0, void 0, void 0, function* () {
    yield checkCanModifyPost(id, user);
    return updateMatchingPost({ _id: id }, withSafeDescription(payload));
});
const requireText = (html) => {
    const text = (0, sanitizeUserHtml_1.sanitizeUserHtml)(html !== null && html !== void 0 ? html : '').trim();
    if (!text) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.BAD_REQUEST, 'The text can not be empty');
    }
    return text;
};
const interactWithComment = (postId, userId, { _id, comment }, action) => {
    const ownComment = {
        _id: postId,
        comments: { $elemMatch: { _id, userId } },
    };
    if (action === 'edit') {
        return updateMatchingPost(ownComment, { $set: { 'comments.$.comment': requireText(comment) } }, 'Comment not found');
    }
    if (action === 'delete') {
        return updateMatchingPost(ownComment, { $pull: { comments: { _id, userId } } }, 'Comment not found');
    }
    return updateMatchingPost({ _id: postId }, { $push: { comments: { userId, comment: requireText(comment) } } });
};
const interactWithReply = (postId, userId, { _id, commentId, reply }, action) => {
    const ownReply = { _id: postId, replies: { $elemMatch: { _id, userId } } };
    if (action === 'edit') {
        return updateMatchingPost(ownReply, { $set: { 'replies.$.reply': requireText(reply) } }, 'Reply not found');
    }
    if (action === 'delete') {
        return updateMatchingPost(ownReply, { $pull: { replies: { _id, userId } } }, 'Reply not found');
    }
    return updateMatchingPost({ _id: postId, comments: { $elemMatch: { _id: commentId } } }, { $push: { replies: { userId, commentId, reply: requireText(reply) } } }, 'Comment not found');
};
const interactPostIntoDB = (id, userId, payload, query) => __awaiter(void 0, void 0, void 0, function* () {
    if (payload.comments) {
        return interactWithComment(id, userId, payload.comments, query.updateComment);
    }
    if (payload.replies) {
        return interactWithReply(id, userId, payload.replies, query.updateReply);
    }
    return updateMatchingPost({ _id: id }, payload.upvote !== undefined
        ? { $addToSet: { upvote: userId }, $pull: { downvote: userId } }
        : { $addToSet: { downvote: userId }, $pull: { upvote: userId } });
});
const accessUserForPremiumPostIntoDB = (id, userId) => updateMatchingPost({ _id: id }, { $addToSet: { accessUser: userId } });
const deletePostFromDB = (id, user) => __awaiter(void 0, void 0, void 0, function* () {
    yield checkCanModifyPost(id, user);
    const result = yield post_model_1.Post.findByIdAndDelete(id);
    return result && toSafePost(result);
});
exports.PostServices = {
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
