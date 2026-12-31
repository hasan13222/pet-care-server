import { Request, Response } from 'express';
import { catchAsync } from '../../utils/catchAsync';
import { sendAuthResponse, sendResponse } from '../../utils/sendResponse';
import { AuthServices } from './auth.services';
import { StatusCodes } from 'http-status-codes';
import { HydratedDocument } from 'mongoose';
import { TUser } from '../user/user.interface';

// create() and select('+password') both return the hash.
const withoutPassword = (user: HydratedDocument<TUser>) => {
  const data: Partial<TUser> = user.toObject();
  delete data.password;
  return data;
};

const signup = catchAsync(async (req: Request, res: Response) => {
  const result = await AuthServices.createUserIntoDB(req.body);
  return sendResponse(res, {
    status: StatusCodes.CREATED,
    message: 'User registered successfully',
    data: withoutPassword(result),
  });
});

const changePassword = catchAsync(async (req: Request, res: Response) => {
  await AuthServices.changeUserPasswordIntoDB(req.user._id, req.body);
  return sendResponse(res, {
    status: StatusCodes.OK,
    message: 'Password changed successfully',
    data: {},
  });
});

const forgetPassword = catchAsync(async (req: Request, res: Response) => {
  await AuthServices.sendLinkToEmail(req.body.email);
  return sendResponse(res, {
    status: StatusCodes.OK,
    message: 'Password reset link sent successfully',
    data: {},
  });
});

const resetPassword = catchAsync(async (req: Request, res: Response) => {
  await AuthServices.setForgottenPasswordIntoDB(req.body);
  return sendResponse(res, {
    status: StatusCodes.OK,
    message: 'Password changed successfully',
    data: {},
  });
});

const login = catchAsync(async (req: Request, res: Response) => {
  const result = await AuthServices.loginAuth(req.body);
  const { token, user, refreshToken } = result;
  // res.cookie('token', token, {
  //   secure: config.node_env === 'Production',
  //   httpOnly: true,
  //   sameSite: config.node_env === 'Production' ? 'none' : 'lax',
  //   maxAge: 90 * 24 * 60 * 60 * 1000,
  // });
  return sendAuthResponse(res, {
    status: StatusCodes.OK,
    token,
    refreshToken,
    message: 'User Logged In successfully',
    data: withoutPassword(user),
  });
});

const checkLogin = () => (req: Request, res: Response) => {
  return sendResponse(res, {
    status: StatusCodes.OK,
    message: 'User Logged In successfully',
    data: req?.user,
  });
};

const logout = () => (req: Request, res: Response) => {
  // res.clearCookie('token', {
  //   secure: config.node_env === 'Production',
  //   httpOnly: true,
  //   sameSite: config.node_env === 'Production' ? 'none' : 'lax',
  // });
  return sendResponse(res, {
    status: StatusCodes.OK,
    message: 'User Logged out successfully',
    data: {},
  });
};

const refreshToken = catchAsync(async (req: Request, res: Response) => {
  const token = await AuthServices.renewAccessToken(req.cookies.refreshToken);
  return sendResponse(res, {
    status: StatusCodes.OK,
    message: 'Access token has been sent successfully',
    data: { token },
  });
});

export const AuthControllers = {
  signup,
  login,
  checkLogin,
  logout,
  changePassword,
  forgetPassword,
  resetPassword,
  refreshToken,
};
