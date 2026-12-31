import { Buffer } from 'buffer';
import { StatusCodes } from 'http-status-codes';
import config from '../../config';
import AppError from '../../errors/AppError';
import { isSupportedImage } from './upload.utils';

const UPLOAD_TIMEOUT_MS = 20_000;

// Never log the request or its URL: they contain the API key.
const uploadFailed = (reason: unknown) => {
  // eslint-disable-next-line no-console
  console.error('Image upload failed:', reason);
  return new AppError(
    StatusCodes.BAD_GATEWAY,
    'The image could not be uploaded. Please try again later',
  );
};

const sendToImgbb = async (image: Buffer) => {
  const form = new FormData();
  form.append('image', image.toString('base64'));
  const response = await fetch(
    `https://api.imgbb.com/1/upload?key=${config.imgbb_api_key}`,
    {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    },
  );
  if (!response.ok) {
    throw new Error(`imgbb answered ${response.status}`);
  }
  const { data } = (await response.json()) as {
    data?: { display_url?: string };
  };
  if (!data?.display_url) {
    throw new Error('imgbb sent no image address');
  }
  return data.display_url;
};

/** `image` is the request body, which is a Buffer only for image requests. */
const uploadImage = async (image: unknown) => {
  if (!Buffer.isBuffer(image) || !isSupportedImage(image)) {
    throw new AppError(
      StatusCodes.BAD_REQUEST,
      'Please choose a JPEG, PNG, GIF or WebP image',
    );
  }
  if (!config.imgbb_api_key) {
    throw uploadFailed('IMGBB_API_KEY is not set');
  }
  try {
    return { url: await sendToImgbb(image) };
  } catch (error) {
    throw uploadFailed((error as Error).message);
  }
};

export const UploadServices = { uploadImage };
