import { Schema, model } from 'mongoose';
import { TPayment } from './payment.interface';

const paymentSchema = new Schema<TPayment>(
  {
    user: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: 'User',
    },
    post: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: 'Post',
    },
    paymentIntentId: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

// One payment per user and post, so nobody can pay twice for the same post.
paymentSchema.index({ user: 1, post: 1 }, { unique: true });

export const Payment = model<TPayment>('Payment', paymentSchema);
