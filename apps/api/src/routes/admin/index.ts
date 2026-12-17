import { Router } from 'express';
import { requireAuth, requireType } from '../../lib/auth.js';
import { catalogRouter } from './catalog.js';
import { packagesRouter } from './packages.js';
import { operationsRouter } from './operations.js';
import { settingsRouter } from './settings.js';
import { documentsRouter } from './documents.js';
import { vendorsRouter } from './vendors.js';
import { reportsRouter } from './reports.js';
import { peopleRouter } from './people.js';
import path from 'node:path';
import { config } from '../../config.js';
import { requireStaff } from '../../lib/auth.js';
import { notFound } from '../../lib/errors.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireType('staff'));
adminRouter.use('/catalog', catalogRouter);
adminRouter.use('/packages', packagesRouter);
adminRouter.use('/', operationsRouter);
adminRouter.use('/', settingsRouter);
adminRouter.use('/', documentsRouter);
adminRouter.use('/', vendorsRouter);
adminRouter.use('/', peopleRouter);
adminRouter.use('/', reportsRouter);

/** Private uploads (receipts, passports, agent documents), opened only by staff. */
adminRouter.get('/files/:folder/:name', requireStaff('bookings'), (req, res, next) => {
  const folder = String(req.params.folder);
  const name = String(req.params.name);
  if (!['receipts', 'agents', 'hajj', 'passports', 'documents', 'vendors', 'content'].includes(folder) || !/^[\w-]+\.[a-z0-9]{2,5}$/i.test(name)) return next(notFound('File'));
  res.sendFile(path.resolve(config.uploadDir, folder, name), (err) => err && next(notFound('File')));
});
