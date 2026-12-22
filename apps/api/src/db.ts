import mongoose from 'mongoose';
import { config } from './config.js';
import { connectSql, disconnectSql } from './sqlstore/driver.js';

/** True when DATABASE_URL / MONGODB_URI points at MariaDB or MySQL instead of MongoDB. */
export const isSql = (uri: string) => /^(mysql|mariadb):\/\//i.test(uri);

export async function connectDb(uri = config.mongoUri) {
  mongoose.set('strictQuery', true);
  if (isSql(uri)) return connectSql(uri);
  await mongoose.connect(uri);
  return mongoose.connection;
}

export async function disconnectDb() {
  if (isSql(config.mongoUri) || (mongoose.connection as unknown as { client?: { store?: unknown } }).client?.store) return disconnectSql();
  await mongoose.disconnect();
}
