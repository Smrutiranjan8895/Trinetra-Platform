import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Client Booth Zone Isolation & UI Contracts', () => {
  it('BoothPage and boothApi never import or reference Verification Zone endpoints', () => {
    const boothApiSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/lib/boothApi.ts'),
      'utf-8',
    );
    const boothPageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/pages/BoothPage.tsx'),
      'utf-8',
    );

    for (const src of [boothApiSrc, boothPageSrc]) {
      expect(src).not.toContain('verificationApi');
      expect(src).not.toContain('VZ_API_URL');
      expect(src).not.toContain('VZ_WS_URL');
      expect(src).not.toContain('useTrinetraStore');
      expect(src).not.toContain('voter_id');
      expect(src).not.toContain('track_id');
    }
  });

  it('KioskPage displays no identity or biometric score fields', () => {
    const kioskSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/pages/KioskPage.tsx'),
      'utf-8',
    );
    expect(kioskSrc).not.toContain('voter_id');
    expect(kioskSrc).not.toContain('face_score');
    expect(kioskSrc).not.toContain('duplicate_candidates');
  });
});
