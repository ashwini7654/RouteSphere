import { Router, Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../lib/envelope';
import { AuthenticatedUser, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import {
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
} from './auth.schemas';
import {
  getUserProfile,
  loginUser,
  logoutUser,
  refreshUserSession,
  registerUser,
} from './auth.service';

export const authRouter = Router();

authRouter.post(
  '/register',
  validateBody(registerSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await registerUser(req.body);
      sendSuccess(res, 201, result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/login',
  validateBody(loginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await loginUser(req.body);
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/refresh',
  validateBody(refreshSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = refreshUserSession(req.body.refreshToken);
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/logout',
  validateBody(logoutSchema),
  (req: Request, res: Response) => {
    logoutUser(req.body.refreshToken);
    sendSuccess(res, 200, { loggedOut: true });
  }
);

authRouter.get('/me', requireAuth, (_req: Request, res: Response, next: NextFunction) => {
  try {
    const authUser = res.locals.user as AuthenticatedUser;
    const profile = getUserProfile(authUser.sub);
    sendSuccess(res, 200, profile);
  } catch (err) {
    next(err);
  }
});
