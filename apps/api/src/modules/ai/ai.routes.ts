import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@routesphere/shared';
import { sendSuccess } from '../../lib/envelope';
import { AuthenticatedUser, requireAuth, requireRole } from '../../middleware/auth';
import { createRateLimiter } from '../../middleware/rate-limit';
import { validateBody } from '../../middleware/validate';
import {
  createApprovalProposal,
  decideApprovalProposal,
  getAiStatus,
  listApprovalProposals,
  runLogisticsAssist,
} from '../../services/ai/ai.service';
import {
  aiAssistRequestSchema,
  aiProposalCreateSchema,
  aiProposalDecisionSchema,
} from '../../services/ai/types';

export const aiRouter = Router();

const aiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: Number(process.env.AI_RATE_LIMIT_MAX) || 30,
  keyPrefix: 'ai-assist',
});

aiRouter.get('/status', requireAuth, (_req: Request, res: Response) => {
  sendSuccess(res, 200, getAiStatus());
});

aiRouter.post(
  '/assist',
  requireAuth,
  aiRateLimiter,
  validateBody(aiAssistRequestSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const result = await runLogisticsAssist({
        input: req.body,
        user,
        requestId: res.locals.requestId,
      });
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);

aiRouter.get('/proposals', requireAuth, (_req: Request, res: Response) => {
  const user = res.locals.user as AuthenticatedUser;
  sendSuccess(res, 200, listApprovalProposals(user));
});

aiRouter.post(
  '/proposals',
  requireAuth,
  validateBody(aiProposalCreateSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const created = createApprovalProposal(user, req.body);
      sendSuccess(res, 201, created);
    } catch (err) {
      next(err);
    }
  }
);

aiRouter.post(
  '/proposals/:id/approve',
  requireAuth,
  requireRole(UserRole.DISPATCHER, UserRole.FLEET_ADMIN),
  validateBody(aiProposalDecisionSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const updated = decideApprovalProposal(
        user,
        String(req.params.id),
        req.body.decision
      );
      sendSuccess(res, 200, updated);
    } catch (err) {
      next(err);
    }
  }
);
