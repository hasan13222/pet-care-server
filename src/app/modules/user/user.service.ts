import { StatusCodes } from 'http-status-codes';
import AppError from '../../errors/AppError';
import { User } from '../user/user.model';
import { TUser } from './user.interface';
import {
  PUBLIC_PROFILE_FIELDS,
  PUBLIC_USER_FIELDS,
  WITHOUT_CONTACT_FIELDS,
} from './user.contsts';

const getUserFromDB = async (email: string) => {
  const result = await User.findOne({ email: email }).select('+').populate({path: 'following', select: 'name profile_picture _id'});
  return result;
};
const getOtherUserFromDB = async (userId: string) => {
  const result = await User.findById(userId).select(PUBLIC_PROFILE_FIELDS).populate({path: 'following', select: 'name profile_picture _id'});
  return result;
};

const getAllUserFromDB = async () => {
  const result = await User.find().select(PUBLIC_USER_FIELDS);
  return result;
};

const updateUserIntoDB = async (
  email: string,
  payload: Pick<TUser, 'name' | 'address' | 'phone' | 'profile_picture'>,
) => {
  const result = await User.findOneAndUpdate({ email: email }, payload, {
    returnDocument: 'after',
  });
  return result;
};

const followUserIntoDB = async (id: string, following: string) => {
  if (String(id) === following) {
    throw new AppError(StatusCodes.BAD_REQUEST, 'You can not follow yourself');
  }
  const result = await User.findByIdAndUpdate(
    id,
    { $addToSet: { following } },
    { returnDocument: 'after' },
  );
  return result;
};

const unfollowUserIntoDB = async (id: string, following: string) => {
  const result = await User.findByIdAndUpdate(
    id,
    { $pull: { following } },
    { returnDocument: 'after' },
  );
  return result;
};

const deleteUserFromDB = async (id: string) => {
  const result = await User.findByIdAndDelete(id).select(
    WITHOUT_CONTACT_FIELDS,
  );
  return result;
};

const promoterUserToAdmin = async (id: string) => {
  const result = await User.findByIdAndUpdate(id, { role: 'admin' }).select(
    WITHOUT_CONTACT_FIELDS,
  );
  return result;
};

const getUserFollowersFromDB = async (userId: string) => {
  const result = await User.find({following: {$in: [userId]}}).select(PUBLIC_USER_FIELDS);
  return result;
};

export const UserServices = {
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
