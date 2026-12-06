import { getEnv } from './config/env.js';
import { closeDb } from './db/index.js';
import { createApp } from './app.js';

const env = getEnv();
const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`Garden Guardian v2 API listening on port ${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(signal: string): void {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
