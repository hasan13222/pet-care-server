"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UploadServices = void 0;
const buffer_1 = require("buffer");
const http_status_codes_1 = require("http-status-codes");
const config_1 = __importDefault(require("../../config"));
const AppError_1 = __importDefault(require("../../errors/AppError"));
const upload_utils_1 = require("./upload.utils");
const UPLOAD_TIMEOUT_MS = 20000;
// Never log the request or its URL: they contain the API key.
const uploadFailed = (reason) => {
    // eslint-disable-next-line no-console
    console.error('Image upload failed:', reason);
    return new AppError_1.default(http_status_codes_1.StatusCodes.BAD_GATEWAY, 'The image could not be uploaded. Please try again later');
};
const sendToImgbb = (image) => __awaiter(void 0, void 0, void 0, function* () {
    const form = new FormData();
    form.append('image', image.toString('base64'));
    const response = yield fetch(`https://api.imgbb.com/1/upload?key=${config_1.default.imgbb_api_key}`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    });
    if (!response.ok) {
        throw new Error(`imgbb answered ${response.status}`);
    }
    const { data } = (yield response.json());
    if (!(data === null || data === void 0 ? void 0 : data.display_url)) {
        throw new Error('imgbb sent no image address');
    }
    return data.display_url;
});
/** `image` is the request body, which is a Buffer only for image requests. */
const uploadImage = (image) => __awaiter(void 0, void 0, void 0, function* () {
    if (!buffer_1.Buffer.isBuffer(image) || !(0, upload_utils_1.isSupportedImage)(image)) {
        throw new AppError_1.default(http_status_codes_1.StatusCodes.BAD_REQUEST, 'Please choose a JPEG, PNG, GIF or WebP image');
    }
    if (!config_1.default.imgbb_api_key) {
        throw uploadFailed('IMGBB_API_KEY is not set');
    }
    try {
        return { url: yield sendToImgbb(image) };
    }
    catch (error) {
        throw uploadFailed(error.message);
    }
});
exports.UploadServices = { uploadImage };
