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
exports.AuthServices = void 0;
const bcrypt_1 = __importDefault(require("bcrypt"));
const user_model_1 = require("../user/user.model");
const config_1 = __importDefault(require("../../config"));
const AppError_1 = __importDefault(require("../../errors/AppError"));
const http_status_codes_1 = require("http-status-codes");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const mongoose_1 = require("mongoose");
const sendEmail_1 = require("../../utils/sendEmail");
const RESET_TOKEN_LIFETIME = '15m';
const createAccessToken = (user) => jsonwebtoken_1.default.sign({ role: user.role, email: user.email }, config_1.default.access_token_secret, { expiresIn: config_1.default.access_token_expires_in });
const savePassword = (userId, newPassword) => __awaiter(void 0, void 0, void 0, function* () {
    const password = yield bcrypt_1.default.hash(newPassword, Number(config_1.default.bcrypt_salt_rounds));
    yield user_model_1.User.findByIdAndUpdate(userId, { password });
});
const changeUserPasswordIntoDB = (userId, payload) => __awaiter(void 0, void 0, void 0, function* () {
    const user = yield user_model_1.User.findById(userId).select('+password');
    if (!user) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, 'User not found');
    }
    const isPasswordMatched = yield bcrypt_1.default.compare(payload.oldPassword, user.password);
    if (!isPasswordMatched) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.BAD_REQUEST, 'Old Password not matched');
    }
    yield savePassword(user._id, payload.newPassword);
});
// The current password hash is part of the secret, so a link stops working once
// the password changes, and a reset token is never valid as an access token.
const resetTokenSecret = (passwordHash) => `${config_1.default.access_token_secret}:reset:${passwordHash}`;
const sendLinkToEmail = (email) => __awaiter(void 0, void 0, void 0, function* () {
    //  check if user exists
    const user = yield user_model_1.User.findOne({ email }).select('+password');
    if (!user) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, 'User not found');
    }
    const token = jsonwebtoken_1.default.sign({ userId: String(user._id) }, resetTokenSecret(user.password), { expiresIn: RESET_TOKEN_LIFETIME });
    const resetLink = new URL('/reset-password', config_1.default.client_url);
    resetLink.searchParams.set('token', token);
    try {
        // Vercel may stop the function after the response, so wait for the email.
        yield (0, sendEmail_1.sendEmail)(user.email, resetLink.href);
    }
    catch (error) {
        // The mail server's message can contain the address, so log only the codes.
        const { code, responseCode } = error;
        // eslint-disable-next-line no-console
        console.error('Password reset email failed:', { code, responseCode });
        throw new AppError_1.default(http_status_codes_1.StatusCodes.BAD_GATEWAY, 'The email could not be sent. Please try again later');
    }
});
const setForgottenPasswordIntoDB = (payload) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const invalidLink = new AppError_1.default(http_status_codes_1.StatusCodes.BAD_REQUEST, 'This reset link is invalid or has expired');
    // Not verified yet: the id is only used to find the secret to verify with.
    const userId = (_a = jsonwebtoken_1.default.decode(payload.token)) === null || _a === void 0 ? void 0 : _a.userId;
    if (typeof userId !== 'string' || !(0, mongoose_1.isValidObjectId)(userId)) {
        throw invalidLink;
    }
    const user = yield user_model_1.User.findById(userId).select('+password');
    if (!user) {
        throw invalidLink;
    }
    try {
        jsonwebtoken_1.default.verify(payload.token, resetTokenSecret(user.password));
    }
    catch (_b) {
        throw invalidLink;
    }
    yield savePassword(user._id, payload.newPassword);
});
const renewAccessToken = (refreshToken) => __awaiter(void 0, void 0, void 0, function* () {
    if (!refreshToken) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.UNAUTHORIZED, 'You are not authorized');
    }
    const { email } = jsonwebtoken_1.default.verify(refreshToken, config_1.default.refresh_token_secret);
    const user = yield user_model_1.User.findOne({ email });
    if (!user) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.UNAUTHORIZED, 'You are not authorized');
    }
    return createAccessToken(user);
});
const createUserIntoDB = (payload) => __awaiter(void 0, void 0, void 0, function* () {
    const newUser = payload;
    newUser.role = 'user';
    const hashedPassword = yield bcrypt_1.default.hash(newUser.password, Number(config_1.default.bcrypt_salt_rounds));
    newUser.password = hashedPassword;
    const result = yield user_model_1.User.create(newUser);
    return result;
});
const loginAuth = (payload) => __awaiter(void 0, void 0, void 0, function* () {
    //  check if user exists
    const user = yield user_model_1.User.findOne({ email: payload.email }).select('+password');
    if (!user) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, 'User not found');
    }
    const isPasswordMatched = yield bcrypt_1.default.compare(payload.password, user.password);
    if (!isPasswordMatched) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.BAD_REQUEST, 'Password not matched');
    }
    const jwtPayload = {
        role: user.role,
        email: user.email,
    };
    const token = createAccessToken(user);
    const refreshToken = jsonwebtoken_1.default.sign(jwtPayload, config_1.default.refresh_token_secret, { expiresIn: config_1.default.refresh_token_expires_in });
    return { user, token, refreshToken };
});
exports.AuthServices = {
    createUserIntoDB,
    loginAuth,
    changeUserPasswordIntoDB,
    setForgottenPasswordIntoDB,
    sendLinkToEmail,
    renewAccessToken,
};
