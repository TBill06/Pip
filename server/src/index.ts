import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import type { HealthResponse } from '@nav/shared';
import { env } from './env';
import { checkDatabaseConnection } from './db/pool';
import { mapsRouter } from './routes/maps.routes';
import { agentRouter } from './routes/agent.routes';
import { tripsRouter } from './routes/trips.routes';
import { preferencesRouter } from './routes/preferences.routes';
import { navigationRouter } from './routes/navigation.routes';
import { voiceRouter } from './routes/voice.routes';

const app = express();

// Core security controls
app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_ORIGIN,
    credentials: true,
  })
);
app.use('/api/voice', voiceRouter);
app.use(express.json({ limit: '1mb' }));

// Global rate limit
app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests, please try again later." }
  })
);

// Health endpoint verifying server + live PostgreSQL connection
app.get('/api/health', async (_req: Request, res: Response<HealthResponse>) => {
  const dbOk = await checkDatabaseConnection();
  res.status(dbOk ? 200 : 503).json({
    status: dbOk ? 'ok' : 'degraded',
    service: 'nav-api',
    timestamp: new Date().toISOString(),
    database: dbOk ? 'connected' : 'disconnected',
    environment: env.NODE_ENV
  });
});

app.use('/api/maps', mapsRouter);
app.use('/api/agent', agentRouter);
app.use('/api/trips', tripsRouter);
app.use('/api/preferences', preferencesRouter);
app.use('/api', navigationRouter);

// 404 handler for unknown API routes
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found' });
});

// Centralized error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
  });
});

app.listen(env.PORT, () => {
  console.log(`🚀 API running at http://localhost:${env.PORT}`);
});