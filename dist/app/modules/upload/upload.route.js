"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UploadRoutes = void 0;
const express_1 = __importDefault(require("express"));
const auth_1 = require("../../middleware/auth");
const upload_consts_1 = require("./upload.consts");
const upload_controller_1 = require("./upload.controller");
const router = express_1.default.Router();
// The body is the image itself. It is read only after the login check.
router.post('/', (0, auth_1.verifyToken)(), express_1.default.raw({ type: 'image/*', limit: upload_consts_1.MAX_IMAGE_SIZE }), upload_controller_1.UploadControllers.uploadImage);
exports.UploadRoutes = router;
