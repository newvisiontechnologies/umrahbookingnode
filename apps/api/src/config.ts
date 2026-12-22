import 'dotenv/config';

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Missing environment variable ${name}`);
  return v;
}

const env = process.env.NODE_ENV ?? 'development';

/**
 * Database address. MariaDB/MySQL (Plesk, cPanel): set DB_HOST, DB_PORT, DB_NAME, DB_USER and
 * DB_PASSWORD, or DATABASE_URL=mysql://user:password@host:3306/name. MongoDB: MONGODB_URI.
 */
function databaseUri() {
  const e = process.env;
  if (e.DB_NAME) {
    const auth = `${encodeURIComponent(e.DB_USER ?? '')}:${encodeURIComponent(e.DB_PASSWORD ?? '')}`;
    return `mysql://${auth}@${e.DB_HOST || 'localhost'}:${e.DB_PORT || 3306}/${encodeURIComponent(e.DB_NAME)}`;
  }
  return e.DATABASE_URL || required('MONGODB_URI', env === 'production' ? undefined : 'mongodb://localhost:27017/umrahbooking?replicaSet=rs0');
}

export const config = {
  env,
  isProd: env === 'production',
  port: Number(process.env.PORT ?? 4000),
  mongoUri: databaseUri(),
  jwtSecret: required('JWT_SECRET', env === 'production' ? undefined : 'dev-only-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000,http://localhost:5173').split(',').map((s) => s.trim()),
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  publicSiteUrl: process.env.PUBLIC_SITE_URL ?? 'http://localhost:3000',
  otpTtlMinutes: 10,
};
