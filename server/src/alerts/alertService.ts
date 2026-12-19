import crypto from 'node:crypto';
import type { AlertLevel, AlertStatus } from '@trinetra/shared';
import type { AlertEvidenceRow, AlertRow, VerificationDatabase } from '../db/verification.js';
import type { AuditService } from '../audit/auditService.js';

export type AlertWithEvidence = AlertRow & { evidence: AlertEvidenceRow[] };

export class AlertService {
  constructor(
    private readonly db: VerificationDatabase,
    private readonly audit: AuditService,
  ) {}

  create(params: {
    level: AlertLevel;
    kind: string;
    trackId?: string | null;
    evidence?: Array<{ frame_ref?: string; score?: number; camera_id?: string }>;
  }): AlertRow {
    const alertId = `alt_${crypto.randomUUID()}`;
    return this.db.createAlert(
      alertId,
      params.level,
      params.kind,
      params.trackId ?? null,
      Date.now(),
      params.evidence ?? [],
    );
  }

  list(): AlertWithEvidence[] {
    return this.db.listAlerts();
  }

  updateStatus(
    alertId: string,
    status: Extract<AlertStatus, 'ACKED' | 'RESOLVED' | 'ESCALATED'>,
    actor: string,
  ): AlertRow | null {
    const existing = this.db.getAlert(alertId);
    if (!existing) return null;
    const updated = this.db.updateAlertStatus(alertId, status, actor);
    this.audit.log(actor, `ALERT_${status}`, { alert_id: alertId, kind: existing.kind });
    return updated ?? null;
  }
}
