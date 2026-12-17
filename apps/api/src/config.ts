import 'dotenv/config';

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Missing environment variable ${name}`);
  return v;
}

const env = process.env.NODE_ENV ?? 'development';

export const config = {
  env,
  isProd: env === 'production',
  port: Number(process.env.PORT ?? 4000),
  mongoUri: required('MONGODB_URI', env === 'production' ? undefined : 'mongodb://localhost:27017/umrahbooking?replicaSet=rs0'),
  jwtSecret: required('JWT_SECRET', env === 'production' ? undefined : 'dev-only-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000,http://localhost:5173').split(',').map((s) => s.trim()),
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  publicSiteUrl: process.env.PUBLIC_SITE_URL ?? 'http://localhost:3000',
  otpTtlMinutes: 10,
};
