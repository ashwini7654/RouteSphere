import { Router, Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../lib/envelope';
import { AuthenticatedUser, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { getAiStatus, runLogisticsAssist } from '../../services/ai/ai.service';
import { aiAssistRequestSchema } from '../../services/ai/types';

export const aiRouter = Router();

aiRouter.get('/status', requireAuth, (_req: Request, res: Response) => {
  sendSuccess(res, 200, getAiStatus());
});

aiRouter.post(
  '/assist',
  requireAuth,
  validateBody(aiAssistRequestSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const result = await runLogisticsAssist({
        input: req.body,
        userRole: user.role,
        requestId: res.locals.requestId,
      });
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);
