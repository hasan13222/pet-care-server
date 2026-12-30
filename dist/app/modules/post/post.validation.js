"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PostValidations = void 0;
const mongoose_1 = require("mongoose");
const zod_1 = require("zod");
const post_consts_1 = require("./post.consts");
const createPostValidationSchema = zod_1.z.object({
    body: zod_1.z.object({
        description: zod_1.z.string().optional(),
        image_attachments: zod_1.z.array(zod_1.z.string()).optional(),
        type: zod_1.z.nativeEnum(post_consts_1.POST_TYPE).optional(),
        category: zod_1.z.nativeEnum(post_consts_1.POST_CATEGORY),
        status: zod_1.z.enum(['active', 'blocked']).optional(),
    }),
});
const updatePostValidationSchema = zod_1.z.object({
    body: zod_1.z.object({
        description: zod_1.z.string().optional(),
        image_attachments: zod_1.z.array(zod_1.z.string()).optional(),
        type: zod_1.z.nativeEnum(post_consts_1.POST_TYPE).optional(),
        category: zod_1.z.nativeEnum(post_consts_1.POST_CATEGORY).optional(),
        status: zod_1.z.enum(['active', 'blocked']).optional(),
    }),
});
const objectId = zod_1.z.string().refine(mongoose_1.isValidObjectId, 'Invalid id');
// The user is always taken from the token, so ids of users are not read here.
const interactPostValidationSchema = zod_1.z.object({
    body: zod_1.z
        .object({
        upvote: zod_1.z.string().optional(),
        downvote: zod_1.z.string().optional(),
        comments: zod_1.z
            .object({ _id: objectId.optional(), comment: zod_1.z.string().optional() })
            .optional(),
        replies: zod_1.z
            .object({
            _id: objectId.optional(),
            commentId: objectId.optional(),
            reply: zod_1.z.string().optional(),
        })
            .optional(),
    })
        .refine((body) => Object.keys(body).length === 1, {
        message: 'Send exactly one of upvote, downvote, comments or replies',
    }),
});
exports.PostValidations = {
    createPostValidationSchema,
    updatePostValidationSchema,
    interactPostValidationSchema,
};
