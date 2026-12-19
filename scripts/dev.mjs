import { spawn } from 'node:child_process';

const services = [
  { name: 'api', cmd: 'npm run dev --workspace=apps/api' },
  { name: 'web', cmd: 'npm run dev --workspace=apps/web' },
];

const children = services.map((svc) => {
  const child = spawn(svc.cmd, {
    stdio: ['ignore', 'inherit', 'inherit'],
    shell: true,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      SERVE_WEB_DIST: 'false',
    },
  });

  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${svc.name}] exited with code ${code}`);
    }
  });

  return child;
});

function shutdown() {
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGINT');
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
