import type { AuditRow, VerificationDatabase } from '../db/verification.js';

/** Append-only audit writer and CSV exporter. */
export class AuditService {
  constructor(private readonly db: VerificationDatabase) {}

  log(actor: string, action: string, detail?: Record<string, unknown> | string): AuditRow {
    const serialized =
      detail === undefined
        ? null
        : typeof detail === 'string'
          ? detail
          : JSON.stringify(detail);
    return this.db.appendAudit(actor, action, serialized, Date.now());
  }

  list(limit = 500): AuditRow[] {
    return this.db.listAudit(limit);
  }

  toCsv(rows: AuditRow[]): string {
    const header = 'seq,actor,action,detail,ts_ms';
    const escape = (val: string | number | null): string => {
      if (val === null) return '';
      const str = String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const lines = rows.map((r) =>
      [r.seq, r.actor, r.action, r.detail, r.ts_ms].map(escape).join(','),
    );
    return [header, ...lines].join('\n');
  }
}
