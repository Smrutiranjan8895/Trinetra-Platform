import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const envPath = path.join(rootDir, '.env');
const envExamplePath = path.join(rootDir, '.env.example');

if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
  fs.copyFileSync(envExamplePath, envPath);
  console.log('[dev] Created .env from .env.example');
}

// Parse .env into child process env without external dependencies
const fileEnv = {};
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      fileEnv[trimmed.slice(0, eqIdx).trim()] = trimmed.slice(eqIdx + 1).trim();
    }
  }
}

const mergedEnv = {
  ...process.env,
  ...fileEnv,
  VZ_DB_PATH: path.resolve(rootDir, fileEnv.VZ_DB_PATH || './data/verification.db'),
  BZ_DB_PATH: path.resolve(rootDir, fileEnv.BZ_DB_PATH || './data/ballot.db'),
};

function runStep(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: rootDir,
      env: mergedEnv,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with ${code}`));
    });
  });
}

async function main() {
  console.log('[dev] Seeding verification.db...');
  await runStep('npm', ['run', 'seed']);

  console.log('[dev] Starting Ballot Service (:4001), Verification Server (:4000), and Vite (:5173)...');
  const services = [
    ['npm', ['run', 'dev', '--workspace=@trinetra/ballot-service']],
    ['npm', ['run', 'dev', '--workspace=@trinetra/server']],
    ['npm', ['run', 'dev', '--workspace=@trinetra/client']],
  ];

  const children = services.map(([cmd, args]) =>
    spawn(cmd, [...args], {
      cwd: rootDir,
      env: mergedEnv,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    }),
  );

  const shutdown = () => {
    for (const c of children) {
      c.kill();
    }
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void main();
