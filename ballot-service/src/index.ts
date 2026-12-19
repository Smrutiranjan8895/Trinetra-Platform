import { pathToFileURL } from 'node:url';
import { parseBzEnv } from './config/env.js';
import { createBallotApp } from './app.js';

export function bootstrap(): void {
  const env = parseBzEnv();
  const ctx = createBallotApp({ env });

  ctx.server.listen(env.BZ_PORT, () => {
    console.log(`[ballot-service] Listening on :${env.BZ_PORT} (${env.NODE_ENV})`);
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
