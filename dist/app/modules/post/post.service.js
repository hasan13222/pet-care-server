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
const post_consts_1 = require("./post.consts");
const post_model_1 = require("./post.model");
const post_utils_1 = require("./post.utils");
// Every post in a response goes through here. It hides premium content from
// viewers who have not paid, and sanitizes HTML saved before that was done on save.
const toSafePost = (post, viewer) => {
    var _a, _b, _c;
    const data = post.toObject();
    const isLocked = !(0, post_utils_1.canReadFullPost)(data, viewer);
    if (data.description) {
        data.description = (0, sanitizeUserHtml_1.sanitizeUserHtml)(data.description);
    }
    (_a = data.comments) === null || _a === void 0 ? void 0 : _a.forEach((item) => {
        item.comment = (0, sanitizeUserHtml_1.sanitizeUserHtml)(item.comment);
    });
    (_b = data.replies) === null || _b === void 0 ? void 0 : _b.forEach((item) => {
        item.reply = (0, sanitizeUserHtml_1.sanitizeUserHtml)(item.reply);
    });
    if (isLocked) {
        data.description = (0, post_utils_1.getPreview)((_c = data.description) !== null && _c !== void 0 ? _c : '');
        data.image_attachments = [];
    }
    return Object.assign(Object.assign({}, data), { isLocked });
};
const withSafeDescription = (payload) => payload.description === undefined
    ? payload
    : Object.assign(Object.assign({}, payload), { description: (0, sanitizeUserHtml_1.sanitizeUserHtml)(payload.description) });
const findPosts = (viewer_1, filter_1, ...args_1) => __awaiter(void 0, [viewer_1, filter_1, ...args_1], void 0, function* (viewer, filter, limit = 0) {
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
        // Newest first. Ids start with the creation time and, unlike dates, are
        // unique, so a page can start exactly after the last one.
        .sort('-_id')
        .limit(limit);
    return result.map((post) => toSafePost(post, viewer));
});
const createPostIntoDB = (user, payload) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield post_model_1.Post.create(withSafeDescription(Object.assign(Object.assign({}, payload), { user: user._id })));
    return toSafePost(result, user);
});
const getMyPostFromDB = (viewer) => findPosts(viewer, { user: viewer._id });
const getUserPostFromDB = (viewer, userId) => findPosts(viewer, { user: userId });
/** `before` is the id of the last post on the previous page. No limit: all posts. */
const getAllPostFromDB = (viewer, limit, before) => findPosts(viewer, before ? { _id: { $lt: before } } : {}, limit > 0 ? Math.min(Math.ceil(limit), post_consts_1.MAX_PAGE_SIZE) : 0);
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
const updateMatchingPost = (user_1, filter_1, update_1, ...args_1) => __awaiter(void 0, [user_1, filter_1, update_1, ...args_1], void 0, function* (user, filter, update, notFoundMessage = 'Post not found') {
    const result = yield post_model_1.Post.findOneAndUpdate(filter, update, { new: true });
    if (!result) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, notFoundMessage);
    }
    return toSafePost(result, user);
});
const updatePostIntoDB = (id, user, payload) => __awaiter(void 0, void 0, void 0, function* () {
    yield checkCanModifyPost(id, user);
    return updateMatchingPost(user, { _id: id }, withSafeDescription(payload));
});
const requireText = (html) => {
    const text = (0, sanitizeUserHtml_1.sanitizeUserHtml)(html !== null && html !== void 0 ? html : '').trim();
    if (!text) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.BAD_REQUEST, 'The text can not be empty');
    }
    return text;
};
const interactWithComment = (postId, user, { _id, comment }, action) => {
    const userId = user._id;
    const ownComment = {
        _id: postId,
        comments: { $elemMatch: { _id, userId } },
    };
    if (action === 'edit') {
        return updateMatchingPost(user, ownComment, { $set: { 'comments.$.comment': requireText(comment) } }, 'Comment not found');
    }
    if (action === 'delete') {
        return updateMatchingPost(user, ownComment, { $pull: { comments: { _id, userId } } }, 'Comment not found');
    }
    return updateMatchingPost(user, { _id: postId }, { $push: { comments: { userId, comment: requireText(comment) } } });
};
const interactWithReply = (postId, user, { _id, commentId, reply }, action) => {
    const userId = user._id;
    const ownReply = { _id: postId, replies: { $elemMatch: { _id, userId } } };
    if (action === 'edit') {
        return updateMatchingPost(user, ownReply, { $set: { 'replies.$.reply': requireText(reply) } }, 'Reply not found');
    }
    if (action === 'delete') {
        return updateMatchingPost(user, ownReply, { $pull: { replies: { _id, userId } } }, 'Reply not found');
    }
    return updateMatchingPost(user, { _id: postId, comments: { $elemMatch: { _id: commentId } } }, { $push: { replies: { userId, commentId, reply: requireText(reply) } } }, 'Comment not found');
};
const interactPostIntoDB = (id, user, payload, query) => __awaiter(void 0, void 0, void 0, function* () {
    const userId = user._id;
    if (payload.comments) {
        return interactWithComment(id, user, payload.comments, query.updateComment);
    }
    if (payload.replies) {
        return interactWithReply(id, user, payload.replies, query.updateReply);
    }
    return updateMatchingPost(user, { _id: id }, payload.upvote !== undefined
        ? { $addToSet: { upvote: userId }, $pull: { downvote: userId } }
        : { $addToSet: { downvote: userId }, $pull: { upvote: userId } });
});
const deletePostFromDB = (id, user) => __awaiter(void 0, void 0, void 0, function* () {
    yield checkCanModifyPost(id, user);
    const result = yield post_model_1.Post.findByIdAndDelete(id);
    return result && toSafePost(result, user);
});
exports.PostServices = {
    createPostIntoDB,
    getAllPostFromDB,
    updatePostIntoDB,
    deletePostFromDB,
    // getSingleFromDB,
    getMyPostFromDB,
    interactPostIntoDB,
    getUserPostFromDB,
    getPostsSummaryFromDB,
};
