import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { sendSuccess } from '../../lib/envelope';
import { AuthenticatedUser, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import {
  approveAndResumeWorkflow,
  getWorkflowRun,
  startDelayRecoveryWorkflow,
} from '../../services/agent/workflow';

export const agentRouter = Router();
agentRouter.use(requireAuth);

const startWorkflowSchema = z.object({
  shipmentId: z.string().min(1),
  idempotencyKey: z.string().min(1),
  maxIterations: z.number().int().min(1).max(20).optional(),
});

const approveWorkflowSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
});

agentRouter.post(
  '/workflows/delay-recovery',
  validateBody(startWorkflowSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const run = startDelayRecoveryWorkflow(user, req.body);
      sendSuccess(res, 201, run);
    } catch (err) {
      next(err);
    }
  }
);

agentRouter.get(
  '/workflows/:runId',
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const run = getWorkflowRun(user, String(req.params.runId));
      sendSuccess(res, 200, run);
    } catch (err) {
      next(err);
    }
  }
);

agentRouter.post(
  '/workflows/:runId/approve',
  validateBody(approveWorkflowSchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const run = approveAndResumeWorkflow(
        user,
        String(req.params.runId),
        req.body.decision
      );
      sendSuccess(res, 200, run);
    } catch (err) {
      next(err);
    }
  }
);
