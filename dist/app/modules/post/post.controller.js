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
exports.PostControllers = void 0;
const catchAsync_1 = require("../../utils/catchAsync");
const sendResponse_1 = require("../../utils/sendResponse");
const http_status_codes_1 = require("http-status-codes");
const post_service_1 = require("./post.service");
const payment_service_1 = require("../payment/payment.service");
const createPost = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield post_service_1.PostServices.createPostIntoDB(req.user, req.body);
    return (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.CREATED,
        message: 'Post Added successfully',
        data: result,
    });
}));
const getMyPosts = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield post_service_1.PostServices.getMyPostFromDB(req.user);
    if (result.length === 0) {
        return (0, sendResponse_1.sendResponse)(res, {
            success: false,
            status: http_status_codes_1.StatusCodes.OK,
            message: 'No Data found',
            data: result,
        });
    }
    (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'All Posts retrieved successfully',
        data: result,
    });
}));
const getUserPosts = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const userId = req.params.userId;
    const result = yield post_service_1.PostServices.getUserPostFromDB(req.user, userId);
    if (result.length === 0) {
        return (0, sendResponse_1.sendResponse)(res, {
            success: false,
            status: http_status_codes_1.StatusCodes.NOT_FOUND,
            message: 'No Data found',
            data: result,
        });
    }
    (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'All Posts retrieved successfully',
        data: result,
    });
}));
const getAllPosts = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const limit = Number(req.query.limit);
    const result = yield post_service_1.PostServices.getAllPostFromDB(req.user, limit);
    if (result.length === 0) {
        return (0, sendResponse_1.sendResponse)(res, {
            success: false,
            status: http_status_codes_1.StatusCodes.NOT_FOUND,
            message: 'No Data found',
            data: result,
        });
    }
    (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'All Posts retrieved successfully',
        data: result,
    });
}));
// const getSinglePost = catchAsync(async (req: Request, res: Response) => {
//   const PostId = req.params.id;
//   const result = await PostServices.getSingleFromDB(PostId);
//   sendResponse(res, {
//     status: StatusCodes.OK,
//     message: 'Single Post retrieved successfully',
//     data: result,
//   });
// });
const updatePost = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const PostId = req.params.id;
    const result = yield post_service_1.PostServices.updatePostIntoDB(PostId, req.user, req.body);
    (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'Post updated successfully',
        data: result,
    });
}));
const interactPost = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const PostId = req.params.id;
    const queryObj = req.query;
    const result = yield post_service_1.PostServices.interactPostIntoDB(PostId, req.user, req.body, queryObj);
    (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'Post updated successfully',
        data: result,
    });
}));
const paymentForPremiumPost = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield payment_service_1.PaymentServices.startPremiumPayment(req.params.id, req.user);
    (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: result.hasAccess ? 'You already have access to this post' : 'Payment started successfully',
        data: result,
    });
}));
const confirmPremiumPostPayment = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield payment_service_1.PaymentServices.confirmPremiumPayment(req.params.id, req.user);
    (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'Payment confirmed successfully',
        data: result,
    });
}));
const deletePost = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const PostId = req.params.id;
    const result = yield post_service_1.PostServices.deletePostFromDB(PostId, req.user);
    (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'Post deleted successfully',
        data: result,
    });
}));
const getPostsSummary = (0, catchAsync_1.catchAsync)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield post_service_1.PostServices.getPostsSummaryFromDB();
    (0, sendResponse_1.sendResponse)(res, {
        status: http_status_codes_1.StatusCodes.OK,
        message: 'Post Summary Retrieved successfully',
        data: result,
    });
}));
exports.PostControllers = {
    createPost,
    getAllPosts,
    updatePost,
    deletePost,
    // getSinglePost,
    getMyPosts,
    interactPost,
    paymentForPremiumPost,
    confirmPremiumPostPayment,
    getUserPosts,
    getPostsSummary
};
