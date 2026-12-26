import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { sendSuccess } from '../../lib/envelope';
import { AuthenticatedUser, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { invokeMcpTool, listMcpTools } from '../../services/mcp/registry';

export const mcpRouter = Router();
mcpRouter.use(requireAuth);

const callToolSchema = z.object({
  toolName: z.string().min(1),
  arguments: z.record(z.unknown()).default({}),
  userApproved: z.boolean().optional(),
  idempotencyKey: z.string().min(1).optional(),
});

mcpRouter.get('/tools', (_req: Request, res: Response) => {
  sendSuccess(res, 200, listMcpTools());
});

mcpRouter.post(
  '/tools/call',
  validateBody(callToolSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = res.locals.user as AuthenticatedUser;
      const result = await invokeMcpTool({
        user,
        toolName: req.body.toolName,
        arguments: req.body.arguments,
        userApproved: req.body.userApproved,
        idempotencyKey: req.body.idempotencyKey,
      });
      sendSuccess(res, 200, result);
    } catch (err) {
      next(err);
    }
  }
);
