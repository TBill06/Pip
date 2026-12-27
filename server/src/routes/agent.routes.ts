import { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AgentPlanRequestSchema, ModifyTripRequestSchema } from '@nav/shared';
import { planTripWithAgent } from '../services/orchestrator';
import { proposeMidTripChange } from '../services/modifier';

export const agentRouter = Router();

// Tighter per-minute limit on AI endpoints to protect API budget & prevent abuse
agentRouter.use(
  rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'AI planner rate limit exceeded. Wait a moment and retry.' },
  }),
);

agentRouter.post('/plan', async (req: Request, res: Response) => {
  const parsed = AgentPlanRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid trip request payload',
      details: parsed.error.flatten(),
    });
    return;
  }

  const response = await planTripWithAgent(parsed.data);
  res.json(response);
});

agentRouter.post('/modify', async (req: Request, res: Response) => {
  const parsed = ModifyTripRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid mid-trip modification payload', details: parsed.error.flatten() });
    return;
  }
  try {
    const result = await proposeMidTripChange(parsed.data);
    res.json(result);
  } catch (err) {
    console.error('Mid-trip modify failed:', err);
    res.status(502).json({ error: err instanceof Error ? err.message : 'Modify failed' });
  }
});