import { z } from 'zod';

const newPassword = z
  .string()
  .min(4, { message: 'Password must be at least 4 characters' });

const changePasswordValidationSchema = z.object({
  body: z.object({
    oldPassword: z.string(),
    newPassword,
  }),
});

const forgetPasswordValidationSchema = z.object({
  body: z.object({
    email: z.string().email(),
  }),
});

const resetPasswordValidationSchema = z.object({
  body: z.object({
    token: z.string(),
    newPassword,
  }),
});

export const AuthValidations = {
  changePasswordValidationSchema,
  forgetPasswordValidationSchema,
  resetPasswordValidationSchema
};
