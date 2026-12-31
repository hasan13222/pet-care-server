"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthValidations = void 0;
const zod_1 = require("zod");
const newPassword = zod_1.z
    .string()
    .min(4, { message: 'Password must be at least 4 characters' });
const changePasswordValidationSchema = zod_1.z.object({
    body: zod_1.z.object({
        oldPassword: zod_1.z.string(),
        newPassword,
    }),
});
const forgetPasswordValidationSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string().email(),
    }),
});
const resetPasswordValidationSchema = zod_1.z.object({
    body: zod_1.z.object({
        token: zod_1.z.string(),
        newPassword,
    }),
});
exports.AuthValidations = {
    changePasswordValidationSchema,
    forgetPasswordValidationSchema,
    resetPasswordValidationSchema
};
