import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { getEnv, shouldUseSecureCookies } from './config/env.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { accountRouter } from './modules/account/account.router.js';
import { adminRouter } from './modules/admin/admin.router.js';
import { authRouter } from './modules/auth/auth.router.js';
import { eventsRouter } from './modules/events/events.router.js';
import { geneticsRouter } from './modules/genetics/genetics.router.js';
import { photosRouter } from './modules/photos/photos.router.js';
import { plantsRouter } from './modules/plants/plants.router.js';
import { presetsRouter } from './modules/presets/presets.router.js';
import { runsRouter } from './modules/runs/runs.router.js';
import { spacesRouter } from './modules/spaces/spaces.router.js';
import { tagsRouter } from './modules/tags/tags.router.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp(): Express {
  const env = getEnv();
  const app = express();
  const secureCookies = shouldUseSecureCookies();

  app.set('trust proxy', 1);
  app.use(
    helmet(
      secureCookies
        ? {
            crossOriginResourcePolicy: { policy: 'same-origin' },
          }
        : {
            // Plain-HTTP LAN mode: avoid upgrade-insecure-requests & HTTPS-only origin headers
            contentSecurityPolicy: false,
            crossOriginOpenerPolicy: false,
            originAgentCluster: false,
            crossOriginResourcePolicy: { policy: 'same-origin' },
          },
    ),
  );

  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
      },
      credentials: true,
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  // Public health & auth endpoints (no public registration route)
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'garden-guardian-v2-api' });
  });
  app.use('/api/auth', authRouter);

  // All remaining /api/* routes require cryptographically verified JWT authentication
  app.use('/api', requireAuth);
  app.use('/api/account', accountRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', spacesRouter);
  app.use('/api/grow-runs', runsRouter);
  app.use('/api', geneticsRouter);
  app.use('/api/plants', plantsRouter);
  app.use('/api/tags', tagsRouter);
  app.use('/api/feed-presets', presetsRouter);
  app.use('/api/events', eventsRouter);
  app.use('/api/photos', photosRouter);

  // 404 fallback for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'API route not found' });
  });

  // Optionally serve the built Vite PWA directly for single-process LAN/self-hosting
  if (env.SERVE_WEB_DIST === 'true') {
    const webDistDir = path.resolve(__dirname, '..', '..', 'web', 'dist');
    const indexHtml = path.join(webDistDir, 'index.html');
    if (existsSync(indexHtml)) {
      app.use(express.static(webDistDir));
      app.get('*', (_req, res) => {
        res.sendFile(indexHtml);
      });
    } else {
      console.warn(
        `SERVE_WEB_DIST=true but ${indexHtml} was not found. Run "npm run build" first.`,
      );
    }
  }

  app.use(errorHandler);
  return app;
}
