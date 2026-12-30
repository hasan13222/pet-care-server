import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { POST_CATEGORY, POST_TYPE } from './post.consts';

const createPostValidationSchema = z.object({
  body: z.object({
    description: z.string().optional(),
    image_attachments: z.array(z.string()).optional(),
    type: z.nativeEnum(POST_TYPE).optional(),
    category: z.nativeEnum(POST_CATEGORY),
    status: z.enum(['active', 'blocked']).optional(),
  }),
});

const updatePostValidationSchema = z.object({
  body: z.object({
    description: z.string().optional(),
    image_attachments: z.array(z.string()).optional(),
    type: z.nativeEnum(POST_TYPE).optional(),
    category: z.nativeEnum(POST_CATEGORY).optional(),
    status: z.enum(['active', 'blocked']).optional(),
  }),
});

const objectId = z.string().refine(isValidObjectId, 'Invalid id');

// The user is always taken from the token, so ids of users are not read here.
const interactPostValidationSchema = z.object({
  body: z
    .object({
      upvote: z.string().optional(),
      downvote: z.string().optional(),
      comments: z
        .object({ _id: objectId.optional(), comment: z.string().optional() })
        .optional(),
      replies: z
        .object({
          _id: objectId.optional(),
          commentId: objectId.optional(),
          reply: z.string().optional(),
        })
        .optional(),
    })
    .refine((body) => Object.keys(body).length === 1, {
      message: 'Send exactly one of upvote, downvote, comments or replies',
    }),
});

export const PostValidations = {
  createPostValidationSchema,
  updatePostValidationSchema,
  interactPostValidationSchema,
};
