import { StatusCodes } from 'http-status-codes';
import { JwtPayload } from 'jsonwebtoken';
import { QueryFilter } from 'mongoose';
import Stripe from 'stripe';
import config from '../../config';
import AppError from '../../errors/AppError';
import { POST_TYPE } from '../post/post.consts';
import { TPost } from '../post/post.interface';
import { Post } from '../post/post.model';
import { canReadFullPost, visibleTo } from '../post/post.utils';
import { PREMIUM_POST_PRICE } from './payment.consts';
import { Payment } from './payment.model';

const stripe = new Stripe(config.stripe_secret as string);

const findPremiumPost = async (
  postId: string,
  filter: QueryFilter<TPost> = {},
) => {
  const post = await Post.findOne({ _id: postId, ...filter });
  if (!post) {
    throw new AppError(StatusCodes.NOT_FOUND, 'Post not found');
  }
  if (post.type !== POST_TYPE.premium) {
    throw new AppError(StatusCodes.BAD_REQUEST, 'This post is free to read');
  }
  return post;
};

const giveAccess = async (postId: string, userId: string) => {
  await Post.updateOne({ _id: postId }, { $addToSet: { accessUser: userId } });
  return { hasAccess: true };
};

const createPaymentIntent = (postId: string, user: JwtPayload) =>
  stripe.paymentIntents.create({
    ...PREMIUM_POST_PRICE,
    payment_method_types: ['card'],
    description: 'Premium post',
    metadata: { postId, userId: String(user._id) },
    shipping: {
      name: user.name,
      address: {
        line1: '510 Townsend St',
        postal_code: '98140',
        city: 'San Francisco',
        state: 'CA',
        country: 'US',
      },
    },
  });

// Reuses the user's earlier payment for this post. One that was paid but never
// confirmed, such as when the tab was closed, then unlocks the post for free.
const getPaymentIntent = async (postId: string, user: JwtPayload) => {
  const key = { user: user._id, post: postId };
  const existing = await Payment.findOne(key);
  if (existing) {
    const intent = await stripe.paymentIntents.retrieve(
      existing.paymentIntentId,
    );
    if (intent.status !== 'canceled') {
      return intent;
    }
    await Payment.deleteOne({ _id: existing._id });
  }

  const created = await createPaymentIntent(postId, user);
  const saved = await Payment.findOneAndUpdate(
    key,
    { $setOnInsert: { paymentIntentId: created.id } },
    { upsert: true, returnDocument: 'after' },
  );
  // A simultaneous request may have saved its payment first: use that one.
  return saved.paymentIntentId === created.id
    ? created
    : stripe.paymentIntents.retrieve(saved.paymentIntentId);
};

const startPremiumPayment = async (postId: string, user: JwtPayload) => {
  // Nobody can start to pay for a blocked post that they can not see.
  const post = await findPremiumPost(postId, visibleTo(user));
  if (canReadFullPost(post, user)) {
    return { hasAccess: true };
  }
  const intent = await getPaymentIntent(postId, user);
  if (intent.status === 'succeeded') {
    return giveAccess(postId, user._id);
  }
  return { hasAccess: false, clientSecret: intent.client_secret };
};

const confirmPremiumPayment = async (postId: string, user: JwtPayload) => {
  const post = await findPremiumPost(postId);
  if (canReadFullPost(post, user)) {
    return { hasAccess: true };
  }
  const payment = await Payment.findOne({ user: user._id, post: postId });
  const intent =
    payment && (await stripe.paymentIntents.retrieve(payment.paymentIntentId));
  if (intent?.status !== 'succeeded') {
    throw new AppError(
      StatusCodes.PAYMENT_REQUIRED,
      'The payment is not completed',
    );
  }
  return giveAccess(postId, user._id);
};

export const PaymentServices = {
  startPremiumPayment,
  confirmPremiumPayment,
};
