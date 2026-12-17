/**
 * Run by a Plesk scheduled task every minute: does the jobs that are due and exits,
 * so jobs keep running even when Plesk puts an idle app to sleep.
 */
import { connectDb, disconnectDb } from '../db.js';
import { expireHolds } from '../services/bookings.js';
import { balanceReminders, completeTrips, sendQueued } from '../services/notifications.js';

await connectDb();
try {
  const expired = await expireHolds();
  const now = new Date();
  // Reminders and trip completion once an hour is plenty.
  const hourly = now.getUTCMinutes() === 0;
  const reminders = hourly ? await balanceReminders() : 0;
  const completed = hourly ? await completeTrips() : 0;
  const sent = await sendQueued();
  console.log(JSON.stringify({ at: now.toISOString(), expired, reminders, completed, ...sent }));
} finally {
  await disconnectDb();
}
