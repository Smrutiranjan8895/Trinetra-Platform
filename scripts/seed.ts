import { pathToFileURL } from 'node:url';
import { parseVzEnv } from '../server/src/config/env.js';
import { VerificationDatabase } from '../server/src/db/verification.js';
import { hashPassword } from '../server/src/auth/authService.js';

export interface SeedUser {
  userId: string;
  role: 'polling_officer' | 'presiding_officer';
  defaultPassword: string;
}

export interface SeedVoter {
  voterId: string;
  fullName: string;
}

export const SEED_USERS: SeedUser[] = [
  { userId: 'officer-1', role: 'polling_officer', defaultPassword: 'ChangeMeOfficer1!' },
  { userId: 'presiding-1', role: 'presiding_officer', defaultPassword: 'ChangeMePresiding1!' },
];

export const SEED_BOOTHS: string[] = ['booth-1', 'booth-2'];

export const SEED_VOTERS: SeedVoter[] = [
  { voterId: 'V1001', fullName: 'Volunteer Alpha' },
  { voterId: 'V1002', fullName: 'Volunteer Beta' },
  { voterId: 'V1003', fullName: 'Volunteer Gamma' },
];

export async function runSeed(dbPath: string): Promise<void> {
  const db = new VerificationDatabase(dbPath);
  try {
    for (const u of SEED_USERS) {
      const hash = await hashPassword(u.defaultPassword);
      db.upsertUser(u.userId, u.role, hash);
    }
    for (const v of SEED_VOTERS) {
      db.upsertVoter(v.voterId, v.fullName);
    }
    db.upsertCamera('cam-entry', 'browser', 'ENTRY', 'offline');
    db.upsertCamera('cam-face', 'browser', 'FACE_STATION', 'offline');
    db.upsertCamera('cam-voting-entry', 'browser', 'VOTING_ENTRY', 'offline');
    db.upsertCamera('cam-exit', 'browser', 'EXIT', 'offline');
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = parseVzEnv();
  void runSeed(env.VZ_DB_PATH).then(() => {
    console.log(
      `[seed] Seeded ${SEED_USERS.length} officers, ${SEED_VOTERS.length} voters, and 4 default cameras into ${env.VZ_DB_PATH}`,
    );
  });
}
