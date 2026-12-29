import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const bool = (v: string | undefined, d: boolean) => (v === undefined ? d : v === 'true' || v === '1');

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT ?? 4010),
  publicUrl: process.env.PUBLIC_URL ?? process.env.RENDER_EXTERNAL_URL ?? `http://localhost:${process.env.PORT ?? 4010}`,
  webUrl: process.env.WEB_URL ?? 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL?.trim() || '',
  embedded: {
    dir: process.env.EMBEDDED_PG_DIR ?? path.resolve(__dirname, '../.data/pg'),
    port: Number(process.env.EMBEDDED_PG_PORT ?? 54329),
    user: 'postgres',
    password: 'postgres',
    database: 'voiceplay',
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-me',
    refreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-change-me',
    accessTtl: process.env.ACCESS_TOKEN_TTL ?? '30m',
    refreshTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30),
  },
  otpDevCode: process.env.OTP_DEV_CODE ?? '123456',
  mail: {
    provider: process.env.MAIL_PROVIDER ?? (process.env.SMTP_URL ? 'smtp' : 'log'),
    smtpUrl: process.env.SMTP_URL ?? '',
    from: process.env.MAIL_FROM ?? 'no-reply@voiceplay.app',
  },
  sms: {
    provider: process.env.SMS_PROVIDER ?? 'log',
    twilioSid: process.env.TWILIO_ACCOUNT_SID ?? '',
    twilioToken: process.env.TWILIO_AUTH_TOKEN ?? '',
    twilioFrom: process.env.TWILIO_FROM_NUMBER ?? '',
  },
  social: {
    googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
    facebookAppId: process.env.FACEBOOK_APP_ID ?? '',
    facebookAppSecret: process.env.FACEBOOK_APP_SECRET ?? '',
  },
  zego: {
    appId: Number(process.env.ZEGO_APP_ID ?? 0),
    serverSecret: process.env.ZEGO_SERVER_SECRET ?? '',
  },
  uploadsDir: path.resolve(__dirname, '../uploads'),
  migrationsDir: path.resolve(__dirname, '../migrations'),
  platformCommission: Number(process.env.PLATFORM_COMMISSION ?? 0.3),
};

export type AppConfig = typeof config;
