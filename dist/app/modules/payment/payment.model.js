"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Payment = void 0;
const mongoose_1 = require("mongoose");
const paymentSchema = new mongoose_1.Schema({
    user: {
        type: mongoose_1.Schema.Types.ObjectId,
        required: true,
        ref: 'User',
    },
    post: {
        type: mongoose_1.Schema.Types.ObjectId,
        required: true,
        ref: 'Post',
    },
    paymentIntentId: {
        type: String,
        required: true,
    },
}, {
    timestamps: true,
});
// One payment per user and post, so nobody can pay twice for the same post.
paymentSchema.index({ user: 1, post: 1 }, { unique: true });
exports.Payment = (0, mongoose_1.model)('Payment', paymentSchema);
