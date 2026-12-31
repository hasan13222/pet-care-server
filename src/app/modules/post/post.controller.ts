import { Request, Response } from 'express';
import { catchAsync } from '../../utils/catchAsync';
import { sendResponse } from '../../utils/sendResponse';
import { StatusCodes } from 'http-status-codes';
import { PostServices } from './post.service';
import { PaymentServices } from '../payment/payment.service';

const createPost = catchAsync(async (req: Request, res: Response) => {
  const result = await PostServices.createPostIntoDB(req.user, req.body);
  return sendResponse(res, {
    status: StatusCodes.CREATED,
    message: 'Post Added successfully',
    data: result,
  });
});


const getMyPosts = catchAsync(async (req: Request, res: Response) => {
  const result = await PostServices.getMyPostFromDB(req.user);
  if (result.length === 0) {
    return sendResponse(res, {
      success: false,
      status: StatusCodes.OK,
      message: 'No Data found',
      data: result,
    });
  }
  sendResponse(res, {
    status: StatusCodes.OK,
    message: 'All Posts retrieved successfully',
    data: result,
  });
});

const getUserPosts = catchAsync(async (req: Request, res: Response) => {
  const userId = req.params.userId;
  const result = await PostServices.getUserPostFromDB(req.user, userId);
  if (result.length === 0) {
    return sendResponse(res, {
      success: false,
      status: StatusCodes.NOT_FOUND,
      message: 'No Data found',
      data: result,
    });
    
  }
  sendResponse(res, {
    status: StatusCodes.OK,
    message: 'All Posts retrieved successfully',
    data: result,
  });
});

const getAllPosts = catchAsync(async (req: Request, res: Response) => {
  const limit = Number(req.query.limit);
  const result = await PostServices.getAllPostFromDB(req.user, limit);
  if (result.length === 0) {
    return sendResponse(res, {
      success: false,
      status: StatusCodes.NOT_FOUND,
      message: 'No Data found',
      data: result,
    });
  }
  sendResponse(res, {
    status: StatusCodes.OK,
    message: 'All Posts retrieved successfully',
    data: result,
  });
});

// const getSinglePost = catchAsync(async (req: Request, res: Response) => {
//   const PostId = req.params.id;
//   const result = await PostServices.getSingleFromDB(PostId);

//   sendResponse(res, {
//     status: StatusCodes.OK,
//     message: 'Single Post retrieved successfully',
//     data: result,
//   });
// });

const updatePost = catchAsync(async (req: Request, res: Response) => {
  const PostId = req.params.id;
  const result = await PostServices.updatePostIntoDB(PostId, req.user, req.body);
  sendResponse(res, {
    status: StatusCodes.OK,
    message: 'Post updated successfully',
    data: result,
  });
});

const interactPost = catchAsync(async (req: Request, res: Response) => {
  const PostId = req.params.id;
  const queryObj = req.query;
  const result = await PostServices.interactPostIntoDB(PostId, req.user, req.body, queryObj);
  sendResponse(res, {
    status: StatusCodes.OK,
    message: 'Post updated successfully',
    data: result,
  });
});

const paymentForPremiumPost = catchAsync(async (req: Request, res: Response) => {
  const result = await PaymentServices.startPremiumPayment(req.params.id, req.user);
  sendResponse(res, {
    status: StatusCodes.OK,
    message: result.hasAccess ? 'You already have access to this post' : 'Payment started successfully',
    data: result,
  });
});

const confirmPremiumPostPayment = catchAsync(async (req: Request, res: Response) => {
  const result = await PaymentServices.confirmPremiumPayment(req.params.id, req.user);
  sendResponse(res, {
    status: StatusCodes.OK,
    message: 'Payment confirmed successfully',
    data: result,
  });
});

const deletePost = catchAsync(async (req: Request, res: Response) => {
  const PostId = req.params.id;
  const result = await PostServices.deletePostFromDB(PostId, req.user);
  sendResponse(res, {
    status: StatusCodes.OK,
    message: 'Post deleted successfully',
    data: result,
  });
});

const getPostsSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await PostServices.getPostsSummaryFromDB();
  sendResponse(res, {
    status: StatusCodes.OK,
    message: 'Post Summary Retrieved successfully',
    data: result,
  });
});

export const PostControllers = {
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
