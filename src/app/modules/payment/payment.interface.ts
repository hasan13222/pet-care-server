import { Types } from 'mongoose';

export interface TPayment {
  user: Types.ObjectId;
  post: Types.ObjectId;
  paymentIntentId: string;
}
