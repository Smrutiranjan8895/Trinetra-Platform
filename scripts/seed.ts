/**
 * Seed definitions for simulated polling-station users, booths, and volunteer voters.
 * Phase 1 wires this directly into verification.db.
 */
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

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(
    `[seed] Loaded ${SEED_USERS.length} officers, ${SEED_BOOTHS.length} booths, ${SEED_VOTERS.length} volunteer templates (DB seeding activates in Phase 1).`,
  );
}
