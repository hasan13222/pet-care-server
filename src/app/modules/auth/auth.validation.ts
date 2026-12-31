import { z } from 'zod';
import { newPasswordSchema } from '../user/user.validation';

const changePasswordValidationSchema = z.object({
  body: z.object({
    oldPassword: z.string(),
    newPassword: newPasswordSchema,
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
    newPassword: newPasswordSchema,
  }),
});

export const AuthValidations = {
  changePasswordValidationSchema,
  forgetPasswordValidationSchema,
  resetPasswordValidationSchema
};
