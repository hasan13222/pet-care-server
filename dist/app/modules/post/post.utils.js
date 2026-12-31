"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPreview = exports.canReadFullPost = void 0;
const sanitizeUserHtml_1 = require("../../utils/sanitizeUserHtml");
const user_contsts_1 = require("../user/user.contsts");
const post_consts_1 = require("./post.consts");
const PREVIEW_MAX_LENGTH = 300;
const canReadFullPost = (post, viewer) => {
    var _a, _b;
    const viewerId = String(viewer._id);
    return (post.type !== post_consts_1.POST_TYPE.premium ||
        viewer.role === user_contsts_1.USER_ROLE.admin ||
        // `user` is an id, a populated user, or null when the account is deleted.
        String((_a = post.user) === null || _a === void 0 ? void 0 : _a._id) === viewerId ||
        !!((_b = post.accessUser) === null || _b === void 0 ? void 0 : _b.some((id) => String(id) === viewerId)));
};
exports.canReadFullPost = canReadFullPost;
/** The first third of the text, without formatting or images. */
const getPreview = (html) => {
    const characters = Array.from((0, sanitizeUserHtml_1.htmlToText)(html));
    const length = Math.min(Math.floor(characters.length / 3), PREVIEW_MAX_LENGTH);
    // Drop an HTML entity, such as &amp;, that the cut left incomplete.
    return characters
        .slice(0, length)
        .join('')
        .replace(/&[^;\s]*$/, '');
};
exports.getPreview = getPreview;
