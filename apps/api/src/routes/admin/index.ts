import { Router } from 'express';
import { requireAuth, requireType } from '../../lib/auth.js';
import { catalogRouter } from './catalog.js';
import { packagesRouter } from './packages.js';
import { operationsRouter } from './operations.js';
import { settingsRouter } from './settings.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireType('staff'));
adminRouter.use('/catalog', catalogRouter);
adminRouter.use('/packages', packagesRouter);
adminRouter.use('/', operationsRouter);
adminRouter.use('/', settingsRouter);
