"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.globalErrorHandler = void 0;
const http_status_codes_1 = require("http-status-codes");
const jsonwebtoken_1 = require("jsonwebtoken");
const zod_1 = require("zod");
const config_1 = __importDefault(require("../config"));
const handleZodError_1 = __importDefault(require("../errors/handleZodError"));
const handleValidationError_1 = __importDefault(require("../errors/handleValidationError"));
const handleCastError_1 = __importDefault(require("../errors/handleCastError"));
const globalErrorHandler = (err, req, res, next) => {
    var _a, _b, _c;
    if (err) {
        let statusCode = err.statusCode || http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR;
        let message = err.message || 'Something went wrong';
        let errorSources = [
            {
                path: '',
                message: 'Something went wrong',
            },
        ];
        if (err instanceof zod_1.ZodError) {
            errorSources = (0, handleZodError_1.default)(err);
            message = 'Validation Error';
            statusCode = http_status_codes_1.StatusCodes.BAD_REQUEST;
        }
        if ((err === null || err === void 0 ? void 0 : err.name) === 'ValidationError') {
            errorSources = (0, handleValidationError_1.default)(err);
            message = 'Validation Error';
            statusCode = http_status_codes_1.StatusCodes.BAD_REQUEST;
        }
        if ((err === null || err === void 0 ? void 0 : err.name) === 'CastError') {
            errorSources = (0, handleCastError_1.default)(err);
            message = 'Invalid Id';
            statusCode = http_status_codes_1.StatusCodes.BAD_REQUEST;
        }
        // Also covers expired tokens: TokenExpiredError extends JsonWebTokenError.
        if (err instanceof jsonwebtoken_1.JsonWebTokenError) {
            message = 'Your session is invalid or has expired';
            errorSources = [{ path: '', message }];
            statusCode = http_status_codes_1.StatusCodes.UNAUTHORIZED;
        }
        if ((err === null || err === void 0 ? void 0 : err.type) === 'entity.too.large') {
            message = 'This is too large to send';
            errorSources = [{ path: '', message }];
        }
        // MongoDB's own message contains the duplicate value, such as an email.
        if ((err === null || err === void 0 ? void 0 : err.code) === 11000) {
            const path = (_b = Object.keys((_a = err.keyPattern) !== null && _a !== void 0 ? _a : {})[0]) !== null && _b !== void 0 ? _b : '';
            message = `This ${path || 'value'} is already in use`;
            errorSources = [{ path, message }];
            statusCode = http_status_codes_1.StatusCodes.CONFLICT;
        }
        if (statusCode >= http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR) {
            // eslint-disable-next-line no-console
            console.error((_c = err.stack) !== null && _c !== void 0 ? _c : err);
        }
        return res.status(statusCode).json({
            success: false,
            message,
            errorSources,
            stack: config_1.default.node_env === 'Development' ? err.stack : null,
        });
    }
    else {
        next();
    }
};
exports.globalErrorHandler = globalErrorHandler;
