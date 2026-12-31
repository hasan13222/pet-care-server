"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSupportedImage = void 0;
/** Checks the first bytes, because the content type is chosen by the sender. */
const isSupportedImage = (data) => {
    const startsWith = (text, offset = 0) => data.toString('latin1', offset, offset + text.length) === text;
    return (startsWith('\xff\xd8\xff') || // JPEG
        startsWith('\x89PNG\r\n\x1a\n') ||
        startsWith('GIF87a') ||
        startsWith('GIF89a') ||
        (startsWith('RIFF') && startsWith('WEBP', 8)));
};
exports.isSupportedImage = isSupportedImage;
