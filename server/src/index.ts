import { parseVzEnv } from './config/env.js';

/** Phase 0 bootstrap entry point (HTTP/WS routes wired in Phase 1). */
export function bootstrap(): void {
  const env = parseVzEnv();
  console.log(`[verification-server] Config validated for port ${env.VZ_PORT} (${env.NODE_ENV})`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  bootstrap();
}
