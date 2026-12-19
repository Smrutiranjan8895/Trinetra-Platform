import { pathToFileURL } from 'node:url';
import { parseVzEnv } from './config/env.js';
import { createVerificationApp } from './app.js';

export function bootstrap(): void {
  const env = parseVzEnv();
  const ctx = createVerificationApp({ env });

  ctx.server.listen(env.VZ_PORT, () => {
    console.log(`[verification-server] Listening on :${env.VZ_PORT} (${env.NODE_ENV})`);
  });

  const shutdown = (): void => {
    void ctx.close().then(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  bootstrap();
}
