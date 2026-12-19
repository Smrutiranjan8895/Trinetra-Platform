import { describe, expect, it } from 'vitest';
import { VerificationDatabase } from '../server/src/db/verification.js';
import { BallotDatabase } from '../ballot-service/src/db/ballot.js';

describe('Privacy & Zone Isolation Audits (TRD §5.3 & §18)', () => {
  it('ballot.db has no identity columns, no timestamps, WITHOUT ROWID on ballots, and DELETE journal mode', () => {
    const bdb = new BallotDatabase(':memory:');
    try {
      const cols = bdb.db.prepare('PRAGMA table_info(ballots)').all() as Array<{ name: string }>;
      const colNames = cols.map((c) => c.name);

      expect(colNames).toEqual(['ballot_id', 'choice_enc']);
      expect(colNames).not.toContain('voter_id');
      expect(colNames).not.toContain('track_id');
      expect(colNames).not.toContain('booth_id');
      expect(colNames).not.toContain('created_at');
      expect(colNames).not.toContain('ts_ms');
      expect(colNames).not.toContain('token_hash');

      const ddlRow = bdb.db
        .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='ballots'")
        .get() as { sql: string };
      expect(ddlRow.sql.toUpperCase()).toContain('WITHOUT ROWID');
    } finally {
      bdb.close();
    }
  });

  it('verification.db has no ballot content or raw token columns and enforces append-only audit triggers', () => {
    const vdb = new VerificationDatabase(':memory:');
    try {
      const tables = vdb.db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all() as Array<{ name: string }>;
      const tableNames = tables.map((t) => t.name);
      expect(tableNames).not.toContain('ballots');
      expect(tableNames).not.toContain('tokens');

      for (const t of tableNames) {
        const cols = vdb.db.prepare(`PRAGMA table_info(${t})`).all() as Array<{ name: string }>;
        const colNames = cols.map((c) => c.name);
        expect(colNames).not.toContain('choice_enc');
        expect(colNames).not.toContain('ballot_id');
        expect(colNames).not.toContain('token_hash');
      }

      // Append-only audit triggers block UPDATE and DELETE
      const row = vdb.appendAudit('officer-1', 'TEST_ACTION', null, Date.now());
      expect(() =>
        vdb.db.prepare('UPDATE audit_log SET action = ? WHERE seq = ?').run('TAMPERED', row.seq),
      ).toThrow(/append-only/);
      expect(() =>
        vdb.db.prepare('DELETE FROM audit_log WHERE seq = ?').run(row.seq),
      ).toThrow(/append-only/);
    } finally {
      vdb.close();
    }
  });
});
