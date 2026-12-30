"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PUBLIC_PROFILE_FIELDS = exports.PUBLIC_USER_FIELDS = exports.USER_ROLE = void 0;
exports.USER_ROLE = {
    admin: 'admin',
    user: 'user',
};
// What other people may see. Never add email or role here.
exports.PUBLIC_USER_FIELDS = 'name profile_picture createdAt';
exports.PUBLIC_PROFILE_FIELDS = `${exports.PUBLIC_USER_FIELDS} phone address following`;
