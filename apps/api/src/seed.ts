/**
 * First-time setup: settings, the Default agent price level, the airlines list,
 * and the Super Admin account. Run once: npm run seed -w @umrah/api
 * Needs ADMIN_MOBILE, ADMIN_NAME and ADMIN_PASSWORD in the environment.
 */
import bcrypt from 'bcryptjs';
import { connectDb, disconnectDb } from './db.js';
import { AirlineModel, PriceLevelModel, UserModel } from './models/index.js';
import { getSettings } from './models/settings.js';
import { normaliseMobile } from './lib/refs.js';

const AIRLINES = [
  ['Saudia', 'SV'], ['PIA', 'PK'], ['Airblue', 'PA'], ['Serene Air', 'ER'], ['AirSial', 'PF'], ['Fly Jinnah', '9P'], ['flynas', 'XY'],
] as const;

await connectDb();
try {
  await getSettings();
  await PriceLevelModel.updateOne({ name: 'Default' }, { $setOnInsert: { name: 'Default', isDefault: true } }, { upsert: true });
  for (const [name, code] of AIRLINES) await AirlineModel.updateOne({ name }, { $setOnInsert: { name, code } }, { upsert: true });

  const { ADMIN_MOBILE, ADMIN_NAME, ADMIN_PASSWORD } = process.env;
  if (ADMIN_MOBILE && ADMIN_PASSWORD) {
    if (ADMIN_PASSWORD.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters');
    const mobile = normaliseMobile(ADMIN_MOBILE);
    await UserModel.updateOne(
      { mobile },
      { $set: { name: ADMIN_NAME ?? 'Super Admin', type: 'staff', role: 'super_admin', status: 'active', passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10) } },
      { upsert: true },
    );
    console.log(`Super Admin ready: ${mobile}`);
  } else {
    console.log('Skipped Super Admin: set ADMIN_MOBILE and ADMIN_PASSWORD to create one');
  }
  console.log('Seed done');
} finally {
  await disconnectDb();
}
