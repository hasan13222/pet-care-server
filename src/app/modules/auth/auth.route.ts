import express, { Request } from 'express';
import { validateRequest } from '../../middleware/validateRequest';
import { UserValidations } from '../user/user.validation';
import { AuthControllers } from './auth.controller';
import { verifyCookieToken, verifyToken } from '../../middleware/auth';
import { AuthValidations } from './auth.validation';
import { limitRate } from '../../middleware/limitRate';
const router = express.Router();

const getEmail = (req: Request): string => req.body.email;

router.post(
  '/signup',
  validateRequest(UserValidations.createUserValidationSchema),
  AuthControllers.signup,
);
router.post(
  '/login',
  validateRequest(UserValidations.loginUserValidationSchema),
  limitRate('login', getEmail),
  AuthControllers.login,
);

router.get('/check-login', verifyCookieToken(), AuthControllers.checkLogin());
router.get('/logout', AuthControllers.logout())
router.post('/change-password', verifyToken(), validateRequest(AuthValidations.changePasswordValidationSchema), AuthControllers.changePassword)
router.post('/forget-password', validateRequest(AuthValidations.forgetPasswordValidationSchema), limitRate('passwordReset', getEmail), AuthControllers.forgetPassword)
router.post('/reset-password', validateRequest(AuthValidations.resetPasswordValidationSchema), AuthControllers.resetPassword)
router.post('/refresh-token', AuthControllers.refreshToken)

export const AuthRoutes = router;
