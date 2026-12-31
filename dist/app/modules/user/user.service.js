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
exports.UserServices = void 0;
const http_status_codes_1 = require("http-status-codes");
const AppError_1 = __importDefault(require("../../errors/AppError"));
const user_model_1 = require("../user/user.model");
const user_contsts_1 = require("./user.contsts");
const getUserFromDB = (email) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield user_model_1.User.findOne({ email: email }).select('+').populate({ path: 'following', select: 'name profile_picture _id' });
    return result;
});
const getOtherUserFromDB = (userId) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield user_model_1.User.findById(userId).select(user_contsts_1.PUBLIC_PROFILE_FIELDS).populate({ path: 'following', select: 'name profile_picture _id' });
    return result;
});
const getAllUserFromDB = () => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield user_model_1.User.find().select(user_contsts_1.PUBLIC_USER_FIELDS);
    return result;
});
const updateUserIntoDB = (email, payload) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield user_model_1.User.findOneAndUpdate({ email: email }, payload, {
        returnDocument: 'after',
    });
    return result;
});
const followUserIntoDB = (id, following) => __awaiter(void 0, void 0, void 0, function* () {
    if (String(id) === following) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.BAD_REQUEST, 'You can not follow yourself');
    }
    const result = yield user_model_1.User.findByIdAndUpdate(id, { $addToSet: { following } }, { returnDocument: 'after' });
    return result;
});
const unfollowUserIntoDB = (id, following) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield user_model_1.User.findByIdAndUpdate(id, { $pull: { following } }, { returnDocument: 'after' });
    return result;
});
const deleteUserFromDB = (id) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield user_model_1.User.findByIdAndDelete(id);
    return result;
});
const promoterUserToAdmin = (id) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield user_model_1.User.findByIdAndUpdate(id, { role: 'admin' });
    return result;
});
const getUserFollowersFromDB = (userId) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield user_model_1.User.find({ following: { $in: [userId] } }).select(user_contsts_1.PUBLIC_USER_FIELDS);
    return result;
});
exports.UserServices = {
    getUserFromDB,
    updateUserIntoDB,
    getAllUserFromDB,
    deleteUserFromDB,
    promoterUserToAdmin,
    getOtherUserFromDB,
    followUserIntoDB,
    unfollowUserIntoDB,
    getUserFollowersFromDB
};
