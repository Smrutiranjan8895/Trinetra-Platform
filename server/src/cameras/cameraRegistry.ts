import crypto from 'node:crypto';
import type { CameraSource, CameraStatus, CameraZone } from '@trinetra/shared';
import type { CameraRow, VerificationDatabase } from '../db/verification.js';
import type { AuditService } from '../audit/auditService.js';

export interface PendingPairing {
  code: string;
  label: string;
  source: CameraSource;
  createdAtMs: number;
}

export class CameraRegistry {
  private readonly pendingPairings = new Map<string, PendingPairing>();

  constructor(
    private readonly db: VerificationDatabase,
    private readonly audit: AuditService,
  ) {}

  requestPairing(label: string, source: CameraSource = 'browser'): PendingPairing {
    const code = crypto.randomInt(100000, 999999).toString();
    const entry: PendingPairing = {
      code,
      label,
      source,
      createdAtMs: Date.now(),
    };
    this.pendingPairings.set(code, entry);
    return entry;
  }

  listPendingPairings(): PendingPairing[] {
    return [...this.pendingPairings.values()];
  }

  approvePairing(
    code: string,
    cameraId: string,
    zone: CameraZone,
    actor: string,
  ): CameraRow | null {
    const pending = this.pendingPairings.get(code);
    if (!pending) return null;
    this.pendingPairings.delete(code);
    this.db.upsertCamera(cameraId, pending.source, zone, 'online');
    this.audit.log(actor, 'CAMERA_PAIR_APPROVED', { camera_id: cameraId, zone, code });
    return this.db.getCamera(cameraId) ?? null;
  }

  upsertCamera(
    cameraId: string,
    source: CameraSource,
    zone: CameraZone,
    status: CameraStatus,
    actor: string,
  ): CameraRow {
    this.db.upsertCamera(cameraId, source, zone, status);
    this.audit.log(actor, 'CAMERA_UPDATED', { camera_id: cameraId, source, zone, status });
    return this.db.getCamera(cameraId)!;
  }

  setStatus(cameraId: string, status: CameraStatus): CameraRow | null {
    const existing = this.db.getCamera(cameraId);
    if (!existing) return null;
    this.db.upsertCamera(cameraId, existing.source, existing.zone, status);
    return this.db.getCamera(cameraId) ?? null;
  }

  getCamera(cameraId: string): CameraRow | undefined {
    return this.db.getCamera(cameraId);
  }

  listCameras(): CameraRow[] {
    return this.db.listCameras();
  }
}
