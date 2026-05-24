import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.string().url(),
  DATABASE_MIGRATION_URL: z.string().url().optional(),
  JWT_SECRET: z.string().min(32),
  JWT_COOKIE_NAME: z.string().min(1),
  JWT_EXPIRY: z.string().optional(),
  JWT_REFRESH_EXPIRY: z.string().optional(),
  KMS_PROVIDER: z.enum(['localstack', 'aws']),
  KMS_KEY_ARN: z.string().optional(),
  KMS_ENDPOINT: z.string().optional(),
  KMS_REGION: z.string().optional(),
  ASAAS_MODE: z.enum(['disabled', 'sandbox', 'production']),
  REDIS_URL: z.string().url(),
  COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SECURE: z.coerce.boolean().optional(),
  ASAAS_API_KEY: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  FEATURE_CLINICAL_NOTES: z.coerce.boolean().optional(),
  FEATURE_ASAAS_BILLING: z.coerce.boolean().optional(),
});

export type Env = z.infer<typeof envSchema>;
