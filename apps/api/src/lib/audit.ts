import type { Request } from 'express';
import { ActivityLogModel } from '../models/index.js';

/** Every staff action is saved in the activity log. */
export async function audit(req: Request, action: string, record: string, recordId?: unknown | string, before?: unknown, after?: unknown) {
  await ActivityLogModel.create({ staff: req.user?.id, action, record, recordId: recordId ? String(recordId) : undefined, before, after });
}
