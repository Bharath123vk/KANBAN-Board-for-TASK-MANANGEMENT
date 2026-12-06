import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { db } from './db/client.js';
import { healthRouter } from './routes/health.js';

import { taskRouter } from './routes/tasks.js';
import { accessRouter } from './routes/access.js';
import { handleError } from './middleware/errors.js';

export function createApp(database = db) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: env.CORS_ORIGIN || false }));
  app.use(express.json({ limit: '128kb' }));
  app.use('/api', healthRouter(database));
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, taskRouter(database));
  app.use('/api', accessRouter(database));
  app.use((_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resource not found' } }));
  app.use(handleError);
  return app;
}
