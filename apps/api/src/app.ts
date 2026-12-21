import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { config } from './config.js';
import { errorHandler } from './lib/errors.js';
import { authRouter } from './routes/auth.js';
import { publicRouter } from './routes/public.js';
import { accountRouter } from './routes/account.js';
import { adminRouter } from './routes/admin/index.js';
import { partnerRouter } from './routes/partner.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  // Shows whether MongoDB is connected: database is 'connected' when the username and password work.
  app.get('/health', (_req, res) => res.json({ ok: true, database: ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] ?? 'unknown' }));
  app.use('/v1/auth', authRouter);
  app.use('/v1', publicRouter);
  app.use('/v1/me', accountRouter);
  app.use('/v1/admin', adminRouter);
  app.use('/v1/partner', partnerRouter);

  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler);
  return app;
}
