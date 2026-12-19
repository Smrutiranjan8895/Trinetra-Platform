import { parseBzEnv } from './config/env.js';

/** Phase 0 bootstrap entry point (Ballot HTTP/WS routes wired in Phase 1). */
export function bootstrap(): void {
  const env = parseBzEnv();
  console.log(`[ballot-service] Config validated for port ${env.BZ_PORT} (${env.NODE_ENV})`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  bootstrap();
}
