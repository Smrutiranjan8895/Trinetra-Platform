import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export interface EncryptedBallotRow {
  ballotId: string;
  choiceEnc: Buffer;
}

export interface TokenRow {
  token_hash: string;
  booth_id: string;
  expires_at_ms: number;
}

/**
 * Isolated data access layer for ballot.db.
 * ESLint restricts better-sqlite3 imports in ballot-service to this file only.
 */
export class BallotDatabase {
  public readonly db: Database.Database;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }
    this.db = new Database(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    // DELETE journal mode avoids a WAL file that could expose write timing order.
    this.db.pragma('journal_mode = DELETE');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS tokens (
        token_hash TEXT PRIMARY KEY,
        booth_id TEXT NOT NULL,
        expires_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ballots (
        ballot_id TEXT PRIMARY KEY,
        choice_enc BLOB NOT NULL
      ) WITHOUT ROWID;
    `);
  }

  upsertBoothToken(tokenHash: string, boothId: string, expiresAtMs: number): void {
    const tx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM tokens WHERE booth_id = ?').run(boothId);
      this.db
        .prepare('INSERT INTO tokens (token_hash, booth_id, expires_at_ms) VALUES (?, ?, ?)')
        .run(tokenHash, boothId, expiresAtMs);
    });
    tx();
  }

  deleteTokensByBooth(boothId: string): number {
    const info = this.db.prepare('DELETE FROM tokens WHERE booth_id = ?').run(boothId);
    return info.changes;
  }

  consumeTokenAtomically(
    tokenHash: string,
    boothId: string,
    nowMs: number,
  ): 'OK' | 'NOT_FOUND' | 'EXPIRED' | 'BOOTH_MISMATCH' {
    const tx = this.db.transaction(() => {
      const row = this.db
        .prepare('SELECT token_hash, booth_id, expires_at_ms FROM tokens WHERE token_hash = ?')
        .get(tokenHash) as TokenRow | undefined;

      if (!row) {
        return 'NOT_FOUND' as const;
      }
      if (row.booth_id !== boothId) {
        return 'BOOTH_MISMATCH' as const;
      }
      if (row.expires_at_ms <= nowMs) {
        this.db.prepare('DELETE FROM tokens WHERE token_hash = ?').run(tokenHash);
        return 'EXPIRED' as const;
      }
      const del = this.db
        .prepare('DELETE FROM tokens WHERE token_hash = ? AND booth_id = ?')
        .run(tokenHash, boothId);
      return del.changes === 1 ? ('OK' as const) : ('NOT_FOUND' as const);
    });
    return tx();
  }

  popExpiredTokens(nowMs: number): TokenRow[] {
    const tx = this.db.transaction(() => {
      const rows = this.db
        .prepare('SELECT token_hash, booth_id, expires_at_ms FROM tokens WHERE expires_at_ms <= ?')
        .all(nowMs) as TokenRow[];
      if (rows.length > 0) {
        this.db.prepare('DELETE FROM tokens WHERE expires_at_ms <= ?').run(nowMs);
      }
      return rows;
    });
    return tx();
  }

  insertBallotsBatch(rows: EncryptedBallotRow[]): void {
    if (rows.length === 0) return;
    const stmt = this.db.prepare('INSERT INTO ballots (ballot_id, choice_enc) VALUES (?, ?)');
    const tx = this.db.transaction((items: EncryptedBallotRow[]) => {
      for (const item of items) {
        stmt.run(item.ballotId, item.choiceEnc);
      }
    });
    tx(rows);
  }

  countBallots(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM ballots').get() as { cnt: number };
    return row.cnt;
  }

  getAllBallots(): Array<{ ballot_id: string; choice_enc: Buffer }> {
    return this.db.prepare('SELECT ballot_id, choice_enc FROM ballots').all() as Array<{
      ballot_id: string;
      choice_enc: Buffer;
    }>;
  }

  close(): void {
    this.db.close();
  }
}
