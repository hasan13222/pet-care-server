"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.htmlToText = exports.sanitizeUserHtml = void 0;
const sanitize_html_1 = __importDefault(require("sanitize-html"));
const COLOR = [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^[a-z]+$/i];
// Allows what the post editor (Quill) produces and drops everything else.
const options = {
    allowedTags: [
        ...['p', 'br', 'span', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup'],
        ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ol', 'ul', 'li'],
        ...['blockquote', 'pre', 'code', 'a', 'img'],
    ],
    allowedAttributes: {
        a: ['href', 'target', 'rel'],
        img: ['src', 'alt', 'width', 'height'],
        '*': ['style'],
    },
    allowedClasses: { '*': ['ql-*'] },
    allowedStyles: {
        '*': {
            color: COLOR,
            'background-color': COLOR,
            'text-align': [/^(left|right|center|justify)$/],
        },
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'] },
    transformTags: {
        a: sanitize_html_1.default.simpleTransform('a', { rel: 'noopener noreferrer' }),
    },
};
const sanitizeUserHtml = (html) => (0, sanitize_html_1.default)(html, options);
exports.sanitizeUserHtml = sanitizeUserHtml;
/** Text only, still HTML-escaped. Blocks and line breaks become spaces. */
const htmlToText = (html) => (0, sanitize_html_1.default)(html.replace(/<br\s*\/?>|<\/(p|h[1-6]|li|blockquote|pre)>/gi, ' $&'), {
    allowedTags: [],
    allowedAttributes: {},
})
    .replace(/\s+/g, ' ')
    .trim();
exports.htmlToText = htmlToText;
