import crypto from 'node:crypto';
import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

function resolveJwtSecret(envName: string): string {
  const val = process.env[envName];
  if (val && val.length >= 32) {
    return val;
  }
  if (isProd) {
    throw new Error(`${envName} must be set (min 32 characters) in production`);
  }
  return crypto.randomBytes(32).toString('hex');
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 4000),
  mongodbUri: process.env.MONGODB_URI || '',
  allowedOrigins: (process.env.ALLOWED_ORIGINS || 'https://app.vastraflow.com')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jwtAccessSecret: resolveJwtSecret('JWT_ACCESS_SECRET'),
  jwtRefreshSecret: resolveJwtSecret('JWT_REFRESH_SECRET'),
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresDays: Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 14),
  expoAccessToken: process.env.EXPO_ACCESS_TOKEN || '',
};
