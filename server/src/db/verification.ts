import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import type {
  AlertLevel,
  AlertStatus,
  BoothAssignmentStatus,
  CameraSource,
  CameraStatus,
  CameraZone,
  TrackState,
  UserRole,
} from '@trinetra/shared';

export interface VoterRow {
  voter_id: string;
  full_name: string;
  face_template_enc: Buffer | null;
  webauthn_cred_id: string | null;
  voted: number;
  version: number;
}

export interface WebAuthnCredentialRow {
  cred_id: string;
  voter_id: string;
  public_key: Buffer;
  counter: number;
  transports: string | null;
}

export interface TrackRow {
  track_id: string;
  embedding_mean_enc: Buffer | null;
  state: TrackState;
  last_camera_id: string | null;
  last_seen_ms: number | null;
  version: number;
}

export interface TrackVoterLinkRow {
  track_id: string;
  voter_id: string;
  linked_at_ms: number;
}

export interface BoothAssignmentRow {
  booth_id: string;
  voter_id: string;
  status: BoothAssignmentStatus;
}

export interface CameraRow {
  camera_id: string;
  source: CameraSource;
  zone: CameraZone;
  status: CameraStatus;
}

export interface EventRow {
  seq: number;
  event_id: string;
  type: string;
  payload: string;
  server_ts_ms: number;
}

export interface AlertRow {
  alert_id: string;
  level: AlertLevel;
  kind: string;
  track_id: string | null;
  status: AlertStatus;
  resolved_by: string | null;
  created_ms: number;
}

export interface AlertEvidenceRow {
  alert_id: string;
  frame_ref: string | null;
  score: number | null;
  camera_id: string | null;
}

export interface AuditRow {
  seq: number;
  actor: string;
  action: string;
  detail: string | null;
  ts_ms: number;
}

export interface UserRow {
  user_id: string;
  role: UserRole;
  password_hash: string;
}

export type SessionStatus =
  | 'ACTIVE'
  | 'AWAITING_FALLBACK'
  | 'APPROVED'
  | 'DENIED'
  | 'COMPLETED';

export interface SessionRow {
  session_id: string;
  voter_id: string;
  track_id: string | null;
  camera_id: string | null;
  face_score: number | null;
  liveness: string | null;
  duplicate_score: number | null;
  fp_passed: number | null;
  fp_method: string | null;
  retries_face: number;
  retries_fp: number;
  status: SessionStatus;
  fallback_reason: string | null;
  requested_by: string | null;
  approved_by: string | null;
  created_ms: number;
  updated_ms: number;
}

/**
 * Isolated data access layer for verification.db.
 * ESLint restricts better-sqlite3 imports in server/ to this file only.
 */
export class VerificationDatabase {
  public readonly db: Database.Database;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }
    this.db = new Database(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS voters (
        voter_id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        face_template_enc BLOB,
        webauthn_cred_id TEXT,
        voted INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS tracks (
        track_id TEXT PRIMARY KEY,
        embedding_mean_enc BLOB,
        state TEXT NOT NULL CHECK (state IN ('QUEUE','VERIFIED','INSIDE','VOTED','EXITED','FLAGGED')),
        last_camera_id TEXT,
        last_seen_ms INTEGER,
        version INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS track_voter_link (
        track_id TEXT PRIMARY KEY REFERENCES tracks(track_id) ON DELETE CASCADE,
        voter_id TEXT NOT NULL REFERENCES voters(voter_id),
        linked_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS booth_assignments (
        booth_id TEXT PRIMARY KEY,
        voter_id TEXT NOT NULL REFERENCES voters(voter_id),
        status TEXT NOT NULL CHECK (status IN ('ARMED','CAST','RESET'))
      );

      CREATE TABLE IF NOT EXISTS cameras (
        camera_id TEXT PRIMARY KEY,
        source TEXT NOT NULL CHECK (source IN ('browser','usb','rtsp')),
        zone TEXT NOT NULL CHECK (zone IN ('ENTRY','QUEUE','PRE_VERIFICATION','FACE_STATION','VOTING_ENTRY','EXIT','UNASSIGNED')),
        status TEXT NOT NULL CHECK (status IN ('online','offline','paused'))
      );

      CREATE TABLE IF NOT EXISTS events (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id TEXT UNIQUE NOT NULL,
        type TEXT NOT NULL,
        payload TEXT NOT NULL,
        server_ts_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS alerts (
        alert_id TEXT PRIMARY KEY,
        level TEXT NOT NULL CHECK (level IN ('INFO','REVIEW','ALERT')),
        kind TEXT NOT NULL,
        track_id TEXT,
        status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ACKED','RESOLVED','ESCALATED')),
        resolved_by TEXT,
        created_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS alert_evidence (
        alert_id TEXT REFERENCES alerts(alert_id) ON DELETE CASCADE,
        frame_ref TEXT,
        score REAL,
        camera_id TEXT
      );

      CREATE TABLE IF NOT EXISTS audit_log (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        detail TEXT,
        ts_ms INTEGER NOT NULL
      );

      CREATE TRIGGER IF NOT EXISTS audit_no_update
      BEFORE UPDATE ON audit_log
      BEGIN
        SELECT RAISE(ABORT, 'append-only');
      END;

      CREATE TRIGGER IF NOT EXISTS audit_no_delete
      BEFORE DELETE ON audit_log
      BEGIN
        SELECT RAISE(ABORT, 'append-only');
      END;

      CREATE TABLE IF NOT EXISTS users (
        user_id TEXT PRIMARY KEY,
        role TEXT NOT NULL CHECK (role IN ('polling_officer','presiding_officer')),
        password_hash TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        session_id TEXT PRIMARY KEY,
        voter_id TEXT NOT NULL REFERENCES voters(voter_id),
        track_id TEXT,
        camera_id TEXT,
        face_score REAL,
        liveness TEXT,
        duplicate_score REAL,
        fp_passed INTEGER,
        fp_method TEXT,
        retries_face INTEGER NOT NULL DEFAULT 0,
        retries_fp INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (status IN ('ACTIVE','AWAITING_FALLBACK','APPROVED','DENIED','COMPLETED')),
        fallback_reason TEXT,
        requested_by TEXT,
        approved_by TEXT,
        created_ms INTEGER NOT NULL,
        updated_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cast_batches (
        batch_id TEXT PRIMARY KEY,
        applied_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS webauthn_credentials (
        cred_id TEXT PRIMARY KEY,
        voter_id TEXT NOT NULL REFERENCES voters(voter_id) ON DELETE CASCADE,
        public_key BLOB NOT NULL,
        counter INTEGER NOT NULL DEFAULT 0,
        transports TEXT
      );
    `);
  }

  // --- Users ---
  upsertUser(userId: string, role: UserRole, passwordHash: string): void {
    this.db
      .prepare(
        `INSERT INTO users (user_id, role, password_hash) VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET role = excluded.role, password_hash = excluded.password_hash`,
      )
      .run(userId, role, passwordHash);
  }

  getUser(userId: string): UserRow | undefined {
    return this.db
      .prepare('SELECT user_id, role, password_hash FROM users WHERE user_id = ?')
      .get(userId) as UserRow | undefined;
  }

  // --- Voters ---
  upsertVoter(voterId: string, fullName: string, faceTemplateEnc: Buffer | null = null): void {
    this.db
      .prepare(
        `INSERT INTO voters (voter_id, full_name, face_template_enc) VALUES (?, ?, ?)
         ON CONFLICT(voter_id) DO UPDATE SET full_name = excluded.full_name,
         face_template_enc = COALESCE(excluded.face_template_enc, voters.face_template_enc)`,
      )
      .run(voterId, fullName, faceTemplateEnc);
  }

  getVoter(voterId: string): VoterRow | undefined {
    return this.db
      .prepare(
        'SELECT voter_id, full_name, face_template_enc, webauthn_cred_id, voted, version FROM voters WHERE voter_id = ?',
      )
      .get(voterId) as VoterRow | undefined;
  }

  listVoters(): Array<
    Pick<VoterRow, 'voter_id' | 'full_name' | 'voted' | 'version'> & {
      has_face_template: boolean;
      has_webauthn: boolean;
    }
  > {
    const rows = this.db
      .prepare(
        'SELECT voter_id, full_name, voted, version, (face_template_enc IS NOT NULL) AS has_face, (webauthn_cred_id IS NOT NULL) AS has_webauthn FROM voters ORDER BY voter_id',
      )
      .all() as Array<
      Pick<VoterRow, 'voter_id' | 'full_name' | 'voted' | 'version'> & {
        has_face: number;
        has_webauthn: number;
      }
    >;
    return rows.map((r) => ({
      voter_id: r.voter_id,
      full_name: r.full_name,
      voted: r.voted,
      version: r.version,
      has_face_template: r.has_face === 1,
      has_webauthn: r.has_webauthn === 1,
    }));
  }

  saveWebAuthnCredential(row: WebAuthnCredentialRow): void {
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO webauthn_credentials (cred_id, voter_id, public_key, counter, transports)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(cred_id) DO UPDATE SET
             public_key = excluded.public_key,
             counter = excluded.counter,
             transports = excluded.transports`,
        )
        .run(row.cred_id, row.voter_id, row.public_key, row.counter, row.transports);
      this.db
        .prepare('UPDATE voters SET webauthn_cred_id = ?, version = version + 1 WHERE voter_id = ?')
        .run(row.cred_id, row.voter_id);
    });
    tx();
  }

  listWebAuthnCredentialsForVoter(voterId: string): WebAuthnCredentialRow[] {
    return this.db
      .prepare(
        'SELECT cred_id, voter_id, public_key, counter, transports FROM webauthn_credentials WHERE voter_id = ?',
      )
      .all(voterId) as WebAuthnCredentialRow[];
  }

  getWebAuthnCredential(credId: string): WebAuthnCredentialRow | undefined {
    return this.db
      .prepare(
        'SELECT cred_id, voter_id, public_key, counter, transports FROM webauthn_credentials WHERE cred_id = ?',
      )
      .get(credId) as WebAuthnCredentialRow | undefined;
  }

  updateWebAuthnCounter(credId: string, newCounter: number): void {
    this.db
      .prepare('UPDATE webauthn_credentials SET counter = ? WHERE cred_id = ?')
      .run(newCounter, credId);
  }

  listEnrolledFaceTemplates(): Array<{ voter_id: string; face_template_enc: Buffer }> {
    return this.db
      .prepare(
        'SELECT voter_id, face_template_enc FROM voters WHERE face_template_enc IS NOT NULL ORDER BY voter_id',
      )
      .all() as Array<{ voter_id: string; face_template_enc: Buffer }>;
  }

  updateVoterFaceTemplate(voterId: string, faceTemplateEnc: Buffer): void {
    this.db
      .prepare(
        'UPDATE voters SET face_template_enc = ?, version = version + 1 WHERE voter_id = ?',
      )
      .run(faceTemplateEnc, voterId);
  }

  markVoterVoted(voterId: string): boolean {
    const info = this.db
      .prepare('UPDATE voters SET voted = 1, version = version + 1 WHERE voter_id = ? AND voted = 0')
      .run(voterId);
    return info.changes === 1;
  }

  // --- Tracks & Links ---
  getTrack(trackId: string): TrackRow | undefined {
    return this.db
      .prepare(
        'SELECT track_id, embedding_mean_enc, state, last_camera_id, last_seen_ms, version FROM tracks WHERE track_id = ?',
      )
      .get(trackId) as TrackRow | undefined;
  }

  listTracks(): TrackRow[] {
    return this.db
      .prepare(
        'SELECT track_id, embedding_mean_enc, state, last_camera_id, last_seen_ms, version FROM tracks ORDER BY last_seen_ms DESC',
      )
      .all() as TrackRow[];
  }

  createTrackIfNotExists(
    trackId: string,
    cameraId: string | null,
    seenMs: number,
    initialState: TrackState = 'QUEUE',
  ): TrackRow {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO tracks (track_id, state, last_camera_id, last_seen_ms, version)
         VALUES (?, ?, ?, ?, 0)`,
      )
      .run(trackId, initialState, cameraId, seenMs);
    return this.getTrack(trackId)!;
  }

  updateTrackStateOptimistic(
    trackId: string,
    expectedVersion: number,
    nextState: TrackState,
    cameraId: string | null,
    seenMs: number,
  ): TrackRow | null {
    const info = this.db
      .prepare(
        `UPDATE tracks
         SET state = ?, last_camera_id = COALESCE(?, last_camera_id), last_seen_ms = ?, version = version + 1
         WHERE track_id = ? AND version = ?`,
      )
      .run(nextState, cameraId, seenMs, trackId, expectedVersion);
    if (info.changes !== 1) return null;
    return this.getTrack(trackId) ?? null;
  }

  linkTrackToVoter(trackId: string, voterId: string, linkedAtMs: number): void {
    this.db
      .prepare(
        `INSERT INTO track_voter_link (track_id, voter_id, linked_at_ms) VALUES (?, ?, ?)
         ON CONFLICT(track_id) DO UPDATE SET voter_id = excluded.voter_id, linked_at_ms = excluded.linked_at_ms`,
      )
      .run(trackId, voterId, linkedAtMs);
  }

  getLinkByTrack(trackId: string): TrackVoterLinkRow | undefined {
    return this.db
      .prepare('SELECT track_id, voter_id, linked_at_ms FROM track_voter_link WHERE track_id = ?')
      .get(trackId) as TrackVoterLinkRow | undefined;
  }

  getLinkByVoter(voterId: string): TrackVoterLinkRow | undefined {
    return this.db
      .prepare('SELECT track_id, voter_id, linked_at_ms FROM track_voter_link WHERE voter_id = ?')
      .get(voterId) as TrackVoterLinkRow | undefined;
  }

  // --- Booth Assignments ---
  upsertBoothAssignment(boothId: string, voterId: string, status: BoothAssignmentStatus): void {
    this.db
      .prepare(
        `INSERT INTO booth_assignments (booth_id, voter_id, status) VALUES (?, ?, ?)
         ON CONFLICT(booth_id) DO UPDATE SET voter_id = excluded.voter_id, status = excluded.status`,
      )
      .run(boothId, voterId, status);
  }

  getBoothAssignment(boothId: string): BoothAssignmentRow | undefined {
    return this.db
      .prepare('SELECT booth_id, voter_id, status FROM booth_assignments WHERE booth_id = ?')
      .get(boothId) as BoothAssignmentRow | undefined;
  }

  getBoothAssignmentByVoter(voterId: string): BoothAssignmentRow | undefined {
    return this.db
      .prepare('SELECT booth_id, voter_id, status FROM booth_assignments WHERE voter_id = ?')
      .get(voterId) as BoothAssignmentRow | undefined;
  }

  listBoothAssignments(): BoothAssignmentRow[] {
    return this.db
      .prepare('SELECT booth_id, voter_id, status FROM booth_assignments ORDER BY booth_id')
      .all() as BoothAssignmentRow[];
  }

  findFreeBooth(allBoothIds: string[]): string | null {
    const active = new Set(
      (
        this.db
          .prepare("SELECT booth_id FROM booth_assignments WHERE status = 'ARMED'")
          .all() as Array<{ booth_id: string }>
      ).map((r) => r.booth_id),
    );
    for (const id of allBoothIds) {
      if (!active.has(id)) return id;
    }
    return null;
  }

  // --- Cameras ---
  upsertCamera(cameraId: string, source: CameraSource, zone: CameraZone, status: CameraStatus): void {
    this.db
      .prepare(
        `INSERT INTO cameras (camera_id, source, zone, status) VALUES (?, ?, ?, ?)
         ON CONFLICT(camera_id) DO UPDATE SET source = excluded.source, zone = excluded.zone, status = excluded.status`,
      )
      .run(cameraId, source, zone, status);
  }

  getCamera(cameraId: string): CameraRow | undefined {
    return this.db
      .prepare('SELECT camera_id, source, zone, status FROM cameras WHERE camera_id = ?')
      .get(cameraId) as CameraRow | undefined;
  }

  listCameras(): CameraRow[] {
    return this.db
      .prepare('SELECT camera_id, source, zone, status FROM cameras ORDER BY camera_id')
      .all() as CameraRow[];
  }

  // --- Events (idempotent, sequence-numbered) ---
  hasEventId(eventId: string): boolean {
    const row = this.db.prepare('SELECT 1 FROM events WHERE event_id = ?').get(eventId);
    return row !== undefined;
  }

  appendEvent(eventId: string, type: string, payload: unknown, serverTsMs: number): EventRow | null {
    const info = this.db
      .prepare(
        `INSERT OR IGNORE INTO events (event_id, type, payload, server_ts_ms)
         VALUES (?, ?, ?, ?)`,
      )
      .run(eventId, type, JSON.stringify(payload), serverTsMs);
    if (info.changes === 0) return null;
    return this.db
      .prepare('SELECT seq, event_id, type, payload, server_ts_ms FROM events WHERE event_id = ?')
      .get(eventId) as EventRow;
  }

  getEventsAfter(afterSeq: number, limit = 500): EventRow[] {
    return this.db
      .prepare(
        'SELECT seq, event_id, type, payload, server_ts_ms FROM events WHERE seq > ? ORDER BY seq ASC LIMIT ?',
      )
      .all(afterSeq, limit) as EventRow[];
  }

  getLatestSeq(): number {
    const row = this.db.prepare('SELECT COALESCE(MAX(seq), 0) AS max_seq FROM events').get() as {
      max_seq: number;
    };
    return row.max_seq;
  }

  // --- Alerts ---
  createAlert(
    alertId: string,
    level: AlertLevel,
    kind: string,
    trackId: string | null,
    createdMs: number,
    evidence: Array<{ frame_ref?: string; score?: number; camera_id?: string }> = [],
  ): AlertRow {
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO alerts (alert_id, level, kind, track_id, status, created_ms)
           VALUES (?, ?, ?, ?, 'OPEN', ?)`,
        )
        .run(alertId, level, kind, trackId, createdMs);
      const evStmt = this.db.prepare(
        'INSERT INTO alert_evidence (alert_id, frame_ref, score, camera_id) VALUES (?, ?, ?, ?)',
      );
      for (const item of evidence) {
        evStmt.run(alertId, item.frame_ref ?? null, item.score ?? null, item.camera_id ?? null);
      }
    });
    tx();
    return this.getAlert(alertId)!;
  }

  getAlert(alertId: string): AlertRow | undefined {
    return this.db
      .prepare(
        'SELECT alert_id, level, kind, track_id, status, resolved_by, created_ms FROM alerts WHERE alert_id = ?',
      )
      .get(alertId) as AlertRow | undefined;
  }

  updateAlertStatus(alertId: string, status: AlertStatus, actor: string | null): AlertRow | undefined {
    const resolvedBy = status === 'RESOLVED' ? actor : null;
    this.db
      .prepare(
        'UPDATE alerts SET status = ?, resolved_by = COALESCE(?, resolved_by) WHERE alert_id = ?',
      )
      .run(status, resolvedBy, alertId);
    return this.getAlert(alertId);
  }

  listAlerts(): Array<AlertRow & { evidence: AlertEvidenceRow[] }> {
    const alerts = this.db
      .prepare(
        'SELECT alert_id, level, kind, track_id, status, resolved_by, created_ms FROM alerts ORDER BY created_ms DESC',
      )
      .all() as AlertRow[];
    const evStmt = this.db.prepare(
      'SELECT alert_id, frame_ref, score, camera_id FROM alert_evidence WHERE alert_id = ?',
    );
    return alerts.map((a) => ({
      ...a,
      evidence: evStmt.all(a.alert_id) as AlertEvidenceRow[],
    }));
  }

  // --- Audit Log ---
  appendAudit(actor: string, action: string, detail: string | null, tsMs: number): AuditRow {
    const info = this.db
      .prepare('INSERT INTO audit_log (actor, action, detail, ts_ms) VALUES (?, ?, ?, ?)')
      .run(actor, action, detail, tsMs);
    return this.db
      .prepare('SELECT seq, actor, action, detail, ts_ms FROM audit_log WHERE seq = ?')
      .get(info.lastInsertRowid) as AuditRow;
  }

  listAudit(limit = 500): AuditRow[] {
    return this.db
      .prepare('SELECT seq, actor, action, detail, ts_ms FROM audit_log ORDER BY seq DESC LIMIT ?')
      .all(limit) as AuditRow[];
  }

  // --- Sessions ---
  createSession(row: SessionRow): void {
    this.db
      .prepare(
        `INSERT INTO sessions (
          session_id, voter_id, track_id, camera_id, face_score, liveness, duplicate_score,
          fp_passed, fp_method, retries_face, retries_fp, status, fallback_reason,
          requested_by, approved_by, created_ms, updated_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        row.session_id,
        row.voter_id,
        row.track_id,
        row.camera_id,
        row.face_score,
        row.liveness,
        row.duplicate_score,
        row.fp_passed,
        row.fp_method,
        row.retries_face,
        row.retries_fp,
        row.status,
        row.fallback_reason,
        row.requested_by,
        row.approved_by,
        row.created_ms,
        row.updated_ms,
      );
  }

  getSession(sessionId: string): SessionRow | undefined {
    return this.db.prepare('SELECT * FROM sessions WHERE session_id = ?').get(sessionId) as
      | SessionRow
      | undefined;
  }

  listSessions(limit = 50): SessionRow[] {
    return this.db
      .prepare('SELECT * FROM sessions ORDER BY updated_ms DESC LIMIT ?')
      .all(limit) as SessionRow[];
  }

  updateSession(sessionId: string, fields: Partial<SessionRow>): SessionRow | undefined {
    const current = this.getSession(sessionId);
    if (!current) return undefined;
    const merged: SessionRow = { ...current, ...fields };
    this.db
      .prepare(
        `UPDATE sessions SET
          track_id = ?, camera_id = ?, face_score = ?, liveness = ?, duplicate_score = ?,
          fp_passed = ?, fp_method = ?, retries_face = ?, retries_fp = ?, status = ?,
          fallback_reason = ?, requested_by = ?, approved_by = ?, updated_ms = ?
         WHERE session_id = ?`,
      )
      .run(
        merged.track_id,
        merged.camera_id,
        merged.face_score,
        merged.liveness,
        merged.duplicate_score,
        merged.fp_passed,
        merged.fp_method,
        merged.retries_face,
        merged.retries_fp,
        merged.status,
        merged.fallback_reason,
        merged.requested_by,
        merged.approved_by,
        merged.updated_ms,
        sessionId,
      );
    return this.getSession(sessionId);
  }

  // --- Cast Batch Idempotency ---
  recordCastBatchIfNew(batchId: string, appliedMs: number): boolean {
    const info = this.db
      .prepare('INSERT OR IGNORE INTO cast_batches (batch_id, applied_ms) VALUES (?, ?)')
      .run(batchId, appliedMs);
    return info.changes === 1;
  }

  // --- End of Day Wipe (PRD S10 / TRD §13) ---
  wipeEndOfDay(): void {
    const tx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM track_voter_link').run();
      this.db.prepare('DELETE FROM booth_assignments').run();
      this.db.prepare('DELETE FROM sessions').run();
      this.db.prepare('DELETE FROM alert_evidence').run();
      this.db.prepare('DELETE FROM alerts').run();
      this.db.prepare('DELETE FROM events').run();
      this.db.prepare('DELETE FROM tracks').run();
      this.db.prepare('DELETE FROM cast_batches').run();
      this.db.prepare('DELETE FROM webauthn_credentials').run();
      this.db.prepare('UPDATE voters SET face_template_enc = NULL, webauthn_cred_id = NULL').run();
    });
    tx();
    this.db.exec('VACUUM;');
  }

  runInTransaction<T>(fn: () => T): T {
    return this.db.transaction(fn)();
  }

  close(): void {
    this.db.close();
  }
}
