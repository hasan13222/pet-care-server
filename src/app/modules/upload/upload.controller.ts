import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { catchAsync } from '../../utils/catchAsync';
import { sendResponse } from '../../utils/sendResponse';
import { UploadServices } from './upload.service';

const uploadImage = catchAsync(async (req: Request, res: Response) => {
  const result = await UploadServices.uploadImage(req.body);
  sendResponse(res, {
    status: StatusCodes.CREATED,
    message: 'Image uploaded successfully',
    data: result,
  });
});

export const UploadControllers = { uploadImage };
