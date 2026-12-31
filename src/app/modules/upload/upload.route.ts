import express from 'express';
import { verifyToken } from '../../middleware/auth';
import { limitRate } from '../../middleware/limitRate';
import { MAX_IMAGE_SIZE } from './upload.consts';
import { UploadControllers } from './upload.controller';
const router = express.Router();

// The body is the image itself. It is read only after the login check.
router.post(
  '/',
  verifyToken(),
  limitRate('upload', (req) => String(req.user._id)),
  express.raw({ type: 'image/*', limit: MAX_IMAGE_SIZE }),
  UploadControllers.uploadImage,
);

export const UploadRoutes = router;
