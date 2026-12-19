import { z } from 'zod';

const hexKeySchema = z
  .string()
  .regex(/^[0-9a-fA-F]{64}$/, 'Must be a 64-character hex string (32 bytes for AES-256-GCM)');

export const BzEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  BZ_PORT: z.coerce.number().int().min(1).max(65535).default(4001),
  BZ_DB_PATH: z.string().min(1).default('./data/ballot.db'),
  BZ_KEY: hexKeySchema,
  VZ_INTERNAL_URL: z.string().url().default('http://localhost:4000'),
  SERVICE_SECRET: z.string().min(16, 'SERVICE_SECRET must be at least 16 characters'),
  TOKEN_TTL_MS: z.coerce.number().int().min(10_000).default(600_000),
  BALLOT_FLUSH_N: z.coerce.number().int().min(1).default(5),
  BALLOT_FLUSH_MS: z.coerce.number().int().min(1_000).default(20_000),
  CAST_BATCH_MIN_MS: z.coerce.number().int().min(500).default(5_000),
  CAST_BATCH_MAX_MS: z.coerce.number().int().min(500).default(15_000),
  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:4001,http://localhost:5173')
    .transform((val) =>
      val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
});

export type BzEnv = z.infer<typeof BzEnvSchema>;

/** Validate Ballot Zone configuration from environment variables at startup. */
export function parseBzEnv(raw: NodeJS.ProcessEnv = process.env): BzEnv {
  const result = BzEnvSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid Ballot Service configuration: ${issues}`);
  }
  if (result.data.CAST_BATCH_MIN_MS > result.data.CAST_BATCH_MAX_MS) {
    throw new Error(
      'Invalid Ballot Service configuration: CAST_BATCH_MIN_MS must be <= CAST_BATCH_MAX_MS',
    );
  }
  return result.data;
}
