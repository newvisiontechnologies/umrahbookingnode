/**
 * Run by a Plesk scheduled task every minute: does the jobs that are due and exits,
 * so jobs keep running even when Plesk puts an idle app to sleep.
 */
import { connectDb, disconnectDb } from '../db.js';
import { expireHolds } from '../services/bookings.js';
import { NotificationModel } from '../models/index.js';

await connectDb();
try {
  const expired = await expireHolds();
  // Sending through WhatsApp, SMS and email providers is added once accounts are set up.
  const queued = await NotificationModel.countDocuments({ status: 'queued' });
  console.log(JSON.stringify({ at: new Date().toISOString(), expired, queuedNotifications: queued }));
} finally {
  await disconnectDb();
}
