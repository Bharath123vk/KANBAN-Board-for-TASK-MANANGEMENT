import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { db } from './db/client.js';
import { healthRouter } from './routes/health.js';

export function createApp(database = db) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: env.CORS_ORIGIN || false }));
  app.use(express.json({ limit: '128kb' }));
  app.use('/api', healthRouter(database));
  app.use((_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resource not found' } }));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    return res.status(status).json({ error: {
      code: status === 500 ? 'INTERNAL_ERROR' : 'INVALID_REQUEST',
      message: status === 500 ? 'Internal server error' : 'Invalid request'
    } });
  });
  return app;
}
