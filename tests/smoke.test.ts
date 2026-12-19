import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, TrackStateSchema, CameraZoneSchema } from '../shared/src/index.js';
import { parseVzEnv } from '../server/src/config/env.js';
import { parseBzEnv } from '../ballot-service/src/config/env.js';

const VALID_HEX_KEY_A = '0123456789abcdef'.repeat(4);
const VALID_HEX_KEY_B = 'fedcba9876543210'.repeat(4);

describe('Phase 0 smoke checks', () => {
  it('exposes shared protocol constants and enums', () => {
    expect(PROTOCOL_VERSION).toBe(1);
    expect(TrackStateSchema.options).toEqual([
      'QUEUE',
      'VERIFIED',
      'INSIDE',
      'VOTED',
      'EXITED',
      'FLAGGED',
    ]);
    expect(CameraZoneSchema.options).toContain('FACE_STATION');
  });

  it('validates Verification Server env and rejects T_LOW >= T_HIGH', () => {
    const valid = parseVzEnv({
      VZ_KEY: VALID_HEX_KEY_A,
      JWT_SECRET: 'super-secret-jwt-token',
      SERVICE_SECRET: 'super-secret-service-key',
      ML_WORKER_SECRET: 'super-secret-ml-worker-key',
      T_LOW: '0.35',
      T_HIGH: '0.45',
    });
    expect(valid.VZ_PORT).toBe(4000);

    expect(() =>
      parseVzEnv({
        VZ_KEY: VALID_HEX_KEY_A,
        JWT_SECRET: 'super-secret-jwt-token',
        SERVICE_SECRET: 'super-secret-service-key',
        ML_WORKER_SECRET: 'super-secret-ml-worker-key',
        T_LOW: '0.60',
        T_HIGH: '0.45',
      }),
    ).toThrow(/T_LOW must be < T_HIGH/);
  });

  it('validates Ballot Service env and rejects malformed keys', () => {
    const valid = parseBzEnv({
      BZ_KEY: VALID_HEX_KEY_B,
      SERVICE_SECRET: 'super-secret-service-key',
    });
    expect(valid.BZ_PORT).toBe(4001);

    expect(() =>
      parseBzEnv({
        BZ_KEY: 'too-short',
        SERVICE_SECRET: 'super-secret-service-key',
      }),
    ).toThrow(/64-character hex string/);
  });
});
