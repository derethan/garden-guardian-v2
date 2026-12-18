import { getEnv } from './config/env.js';
import { closeDb } from './db/index.js';
import { createApp } from './app.js';

const env = getEnv();
const app = createApp();

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(
    `Garden Guardian v2 listening on http://${env.HOST}:${env.PORT} (${env.NODE_ENV}, serveWeb=${env.SERVE_WEB_DIST})`,
  );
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
