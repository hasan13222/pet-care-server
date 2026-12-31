import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { MIN_PASSWORD_LENGTH, USER_ROLE } from './user.contsts';

// Only for passwords that are being set. Logins accept older, shorter ones.
export const newPasswordSchema = z.string().min(MIN_PASSWORD_LENGTH, {
  message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
});

const createUserValidationSchema = z.object({
  body: z.object({
    name: z.string(),
    email: z.string().email({ message: 'Invalid email address' }),
    password: newPasswordSchema,
    phone: z.string().optional(),
    address: z.string().optional(),
    profile_picture: z.string().optional(),
    role: z.enum(Object.values(USER_ROLE) as [string, ...string[]]).optional(),
  }),
});

const loginUserValidationSchema = z.object({
  body: z.object({
    email: z.string().email({ message: 'Invalid email address' }),
    password: z.string(),
  }),
});

const updateUserValidationSchema = z.object({
  body: z.object({
    name: z.string().optional(),
    phone: z.string().optional(),
    address: z.string().optional(),
    profile_picture: z.string().optional()
  }),
});

const followUserValidationSchema = z.object({
  body: z.object({
    following: z.string().refine(isValidObjectId, 'Invalid user id'),
  }),
});

export const UserValidations = {
  createUserValidationSchema,
  loginUserValidationSchema,
  updateUserValidationSchema,
  followUserValidationSchema,
};
