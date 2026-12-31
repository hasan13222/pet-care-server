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
exports.PaymentServices = void 0;
const http_status_codes_1 = require("http-status-codes");
const stripe_1 = __importDefault(require("stripe"));
const config_1 = __importDefault(require("../../config"));
const AppError_1 = __importDefault(require("../../errors/AppError"));
const post_consts_1 = require("../post/post.consts");
const post_model_1 = require("../post/post.model");
const post_utils_1 = require("../post/post.utils");
const payment_consts_1 = require("./payment.consts");
const payment_model_1 = require("./payment.model");
const stripe = new stripe_1.default(config_1.default.stripe_secret);
const findPremiumPost = (postId) => __awaiter(void 0, void 0, void 0, function* () {
    const post = yield post_model_1.Post.findById(postId);
    if (!post) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.NOT_FOUND, 'Post not found');
    }
    if (post.type !== post_consts_1.POST_TYPE.premium) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.BAD_REQUEST, 'This post is free to read');
    }
    return post;
});
const giveAccess = (postId, userId) => __awaiter(void 0, void 0, void 0, function* () {
    yield post_model_1.Post.updateOne({ _id: postId }, { $addToSet: { accessUser: userId } });
    return { hasAccess: true };
});
const createPaymentIntent = (postId, user) => stripe.paymentIntents.create(Object.assign(Object.assign({}, payment_consts_1.PREMIUM_POST_PRICE), { payment_method_types: ['card'], description: 'Premium post', metadata: { postId, userId: String(user._id) }, shipping: {
        name: user.name,
        address: {
            line1: '510 Townsend St',
            postal_code: '98140',
            city: 'San Francisco',
            state: 'CA',
            country: 'US',
        },
    } }));
// Reuses the user's earlier payment for this post. One that was paid but never
// confirmed, such as when the tab was closed, then unlocks the post for free.
const getPaymentIntent = (postId, user) => __awaiter(void 0, void 0, void 0, function* () {
    const key = { user: user._id, post: postId };
    const existing = yield payment_model_1.Payment.findOne(key);
    if (existing) {
        const intent = yield stripe.paymentIntents.retrieve(existing.paymentIntentId);
        if (intent.status !== 'canceled') {
            return intent;
        }
        yield payment_model_1.Payment.deleteOne({ _id: existing._id });
    }
    const created = yield createPaymentIntent(postId, user);
    const saved = yield payment_model_1.Payment.findOneAndUpdate(key, { $setOnInsert: { paymentIntentId: created.id } }, { upsert: true, returnDocument: 'after' });
    // A simultaneous request may have saved its payment first: use that one.
    return saved.paymentIntentId === created.id
        ? created
        : stripe.paymentIntents.retrieve(saved.paymentIntentId);
});
const startPremiumPayment = (postId, user) => __awaiter(void 0, void 0, void 0, function* () {
    const post = yield findPremiumPost(postId);
    if ((0, post_utils_1.canReadFullPost)(post, user)) {
        return { hasAccess: true };
    }
    const intent = yield getPaymentIntent(postId, user);
    if (intent.status === 'succeeded') {
        return giveAccess(postId, user._id);
    }
    return { hasAccess: false, clientSecret: intent.client_secret };
});
const confirmPremiumPayment = (postId, user) => __awaiter(void 0, void 0, void 0, function* () {
    const post = yield findPremiumPost(postId);
    if ((0, post_utils_1.canReadFullPost)(post, user)) {
        return { hasAccess: true };
    }
    const payment = yield payment_model_1.Payment.findOne({ user: user._id, post: postId });
    const intent = payment && (yield stripe.paymentIntents.retrieve(payment.paymentIntentId));
    if ((intent === null || intent === void 0 ? void 0 : intent.status) !== 'succeeded') {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.PAYMENT_REQUIRED, 'The payment is not completed');
    }
    return giveAccess(postId, user._id);
});
exports.PaymentServices = {
    startPremiumPayment,
    confirmPremiumPayment,
};
