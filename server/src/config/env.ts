import { z } from 'zod';

const hexKeySchema = z
  .string()
  .regex(/^[0-9a-fA-F]{64}$/, 'Must be a 64-character hex string (32 bytes for AES-256-GCM)');

export const VzEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  VZ_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  VZ_DB_PATH: z.string().min(1).default('./data/verification.db'),
  VZ_KEY: hexKeySchema,
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  BZ_INTERNAL_URL: z.string().url().default('http://localhost:4001'),
  SERVICE_SECRET: z.string().min(16, 'SERVICE_SECRET must be at least 16 characters'),
  ML_WORKER_SECRET: z.string().min(16, 'ML_WORKER_SECRET must be at least 16 characters'),
  T_HIGH: z.coerce.number().min(0).max(1).default(0.45),
  T_LOW: z.coerce.number().min(0).max(1).default(0.35),
  T_DUP: z.coerce.number().min(0).max(1).default(0.55),
  MAX_RETRIES: z.coerce.number().int().min(1).max(10).default(3),
  WEBAUTHN_RP_ID: z.string().min(1).default('localhost'),
  WEBAUTHN_RP_NAME: z.string().min(1).default('Trinetra Voting Prototype'),
  WEBAUTHN_ORIGIN: z.string().url().default('http://localhost:5173'),
  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://localhost:4000')
    .transform((val) =>
      val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
});

export type VzEnv = z.infer<typeof VzEnvSchema>;

/** Validate Verification Zone configuration from environment variables at startup. */
export function parseVzEnv(raw: NodeJS.ProcessEnv = process.env): VzEnv {
  const result = VzEnvSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid Verification Server configuration: ${issues}`);
  }
  if (result.data.T_LOW >= result.data.T_HIGH) {
    throw new Error('Invalid Verification Server configuration: T_LOW must be < T_HIGH');
  }
  return result.data;
}
