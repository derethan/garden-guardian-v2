# Garden Guardian v2 — Home Server Deployment & Backup Guide

## 1. Prerequisites

- **Node.js 22+** (verified on Node 24)
- **MySQL 8.0+** with a user granted permissions on `garden_guardian_v2`
- **HTTPS Reverse Proxy** (Caddy or Nginx) pointing your permanent domain (`PUBLIC_APP_URL`, e.g., `https://gg.home.example`) to the app so:
  - PWA installation works reliably on iOS/Android
  - In-app camera QR scanning (`getUserMedia`) has a secure context
  - Printed laminated QR pot stakes (`https://gg.home.example/t/TAG-001`) never need reprinting

---

## 2. Environment Configuration

Copy `.env.example` to `.env` on your home server and set strong secrets:

```bash
cp .env.example .env
```

Required production values:
- `NODE_ENV=production`
- `DATABASE_URL=mysql://<user>:<password>@<host>:3306/garden_guardian_v2`
- `PUBLIC_APP_URL=https://gg.home.example`
- `VITE_PUBLIC_APP_URL=https://gg.home.example`
- `CORS_ORIGIN=https://gg.home.example`
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` — minimum 32 random characters each (`openssl rand -hex 32`)
- `UPLOAD_DIR=/var/lib/garden-guardian-v2/uploads` (strictly **outside** any static webroot)
- `SEED_ADMIN_EMAIL` & `SEED_ADMIN_PASSWORD`

---

## 3. Build, Migrate & Seed

```bash
npm ci
npm run build
npm run db:migrate
npm run db:seed
```

Start the API server (recommended via `systemd` or `pm2`):

```bash
NODE_ENV=production npm run start --workspace=apps/api
```

---

## 4. HTTPS Reverse Proxy Examples

### Option A: Caddy (Recommended — Automatic TLS)

```caddyfile
gg.home.example {
  encode zstd gzip

  # Proxy API & authenticated photo streams to Node backend
  handle /api/* {
    reverse_proxy 127.0.0.1:4000
  }

  # Serve built React PWA static files with SPA fallback
  handle {
    root * /srv/garden-guardian-v2/apps/web/dist
    try_files {path} /index.html
    file_server
  }
}
```

### Option B: Nginx

```nginx
server {
  listen 443 ssl http2;
  server_name gg.home.example;

  client_max_body_size 10M;

  location /api/ {
    proxy_pass http://127.0.0.1:4000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location / {
    root /srv/garden-guardian-v2/apps/web/dist;
    try_files $uri $uri/ /index.html;
  }
}
```

---

## 5. Static Portfolio Demo Mode Hosting

To deploy the browser-only **Portfolio Demo Mode** (zero backend, zero personal data, toggleable Cannabis Pheno Hunt & Heirloom Botanical datasets) to Cloudflare Pages, Vercel, Netlify, or GitHub Pages:

```bash
npm run build:demo
```

Publish `apps/web/dist` with SPA fallback routing (`/* -> /index.html`).

---

## 6. Coordinated Backups (MySQL + Local Photos)

Because photos are stored on local disk (`UPLOAD_DIR`) alongside relational records in `garden_guardian_v2`, back up both together on a daily cron schedule:

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/var/backups/garden-guardian-v2/$(date +%F)"
mkdir -p "$BACKUP_DIR"

# 1. Consistent MySQL dump
mysqldump --single-transaction --routines --triggers \
  -h 192.168.4.150 -u gardenguardian -p"$MYSQL_PASSWORD" \
  garden_guardian_v2 | gzip > "$BACKUP_DIR/garden_guardian_v2.sql.gz"

# 2. Archive uploaded photos
tar -czf "$BACKUP_DIR/uploads.tar.gz" -C /var/lib/garden-guardian-v2 uploads

# 3. Retain last 30 days
find /var/backups/garden-guardian-v2 -maxdepth 1 -type d -mtime +30 -exec rm -rf {} +
```
