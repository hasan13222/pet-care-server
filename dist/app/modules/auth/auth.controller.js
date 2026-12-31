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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthControllers = void 0;
const catchAsync_1 = require("../../utils/catchAsync");
const sendResponse_1 = require("../../utils/sendResponse");
const auth_services_1 = require("./auth.services");
const http_status_codes_1 = require("http-status-codes");
// create() and select('+password') both return the hash.
const withoutPassword = (user) => {
    const data = user.toObject();
    delete data.password;
    return data;
};
const signup = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield auth_services_1.AuthServices.createUserIntoDB(req.body);
    return (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.CREATED,
        message: 'User registered successfully',
        data: withoutPassword(result),
    });
}));
const changePassword = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    yield auth_services_1.AuthServices.changeUserPasswordIntoDB(req.user._id, req.body);
    return (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'Password changed successfully',
        data: {},
    });
}));
const forgetPassword = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    yield auth_services_1.AuthServices.sendLinkToEmail(req.body.email);
    return (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'Password reset link sent successfully',
        data: {},
    });
}));
const resetPassword = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    yield auth_services_1.AuthServices.setForgottenPasswordIntoDB(req.body);
    return (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'Password changed successfully',
        data: {},
    });
}));
const login = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield auth_services_1.AuthServices.loginAuth(req.body);
    const { token, user, refreshToken } = result;
    // res.cookie('token', token, {
    //   secure: config.node_env === 'Production',
    //   httpOnly: true,
    //   sameSite: config.node_env === 'Production' ? 'none' : 'lax',
    //   maxAge: 90 * 24 * 60 * 60 * 1000,
    // });
    return (0, sendResponse_1.sendAuthResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        token,
        refreshToken,
        message: 'User Logged In successfully',
        data: withoutPassword(user),
    });
}));
const checkLogin = () => (req, res) => {
    return (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'User Logged In successfully',
        data: req === null || req === void 0 ? void 0 : req.user,
    });
};
const logout = () => (req, res) => {
    // res.clearCookie('token', {
    //   secure: config.node_env === 'Production',
    //   httpOnly: true,
    //   sameSite: config.node_env === 'Production' ? 'none' : 'lax',
    // });
    return (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'User Logged out successfully',
        data: {},
    });
};
const refreshToken = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const token = yield auth_services_1.AuthServices.renewAccessToken(req.cookies.refreshToken);
    return (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'Access token has been sent successfully',
        data: { token },
    });
}));
exports.AuthControllers = {
    signup,
    login,
    checkLogin,
    logout,
    changePassword,
    forgetPassword,
    resetPassword,
    refreshToken,
};
