import { Buffer } from 'buffer';
/** Checks the first bytes, because the content type is chosen by the sender. */
export const isSupportedImage = (data: Buffer) => {
  const startsWith = (text: string, offset = 0) =>
    data.toString('latin1', offset, offset + text.length) === text;
  return (
    startsWith('\xff\xd8\xff') || // JPEG
    startsWith('\x89PNG\r\n\x1a\n') ||
    startsWith('GIF87a') ||
    startsWith('GIF89a') ||
    (startsWith('RIFF') && startsWith('WEBP', 8))
  );
};
