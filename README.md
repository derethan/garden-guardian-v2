# Garden Guardian v2

**A self-hosted, QR-first plant tracking, lineage, and garden management PWA — built for any plant and any garden.**

Whether you are growing heirloom tomatoes and peppers in a backyard greenhouse, propagating rare houseplants, running seasonal vegetable beds, managing a home nursery, or conducting specialty breeding and pheno-hunting trials (including cannabis), Garden Guardian v2 gives you fast, mobile-friendly record-keeping from seed or cutting through harvest and seed save.

---

## Why Garden Guardian v2?

Most garden apps stop at reminders and basic checklists. Garden Guardian v2 is built for growers and breeders who want **traceable history** across every pot, bed, cutting, and season — without handing personal data over to a third-party cloud.

- **Works for any grow setup:** Backyards, raised beds, greenhouses, propagation benches, indoor grow tents, patios, and multi-room setups.
- **Built for any plant:** Heirloom vegetables (tomatoes, peppers, squash), culinary herbs, fruit trees, ornamentals, houseplants, cut flowers, and specialty crops including cannabis.
- **QR-first workflow:** Scan a reusable waterproof QR tag on a pot or stake with your phone camera to jump straight into that plant's timeline, log care, attach a photo, or record a cutting in seconds.
- **Private & self-hosted:** Your database, accounts, and photos stay on your own server. No public sign-ups, no telemetry, and no cloud lock-in.

---

## Key Features

- **Reusable QR Pot Tags & In-App Scanner**
  - Generate printable QR codes with permanent URLs (`/t/<TAG-CODE>`).
  - Scan directly inside the PWA camera modal (`html5-qrcode`) or from your phone's native camera app.
  - Reassign retired tags to new plants without reprinting stakes.
- **Spaces, Zones & Seasonal Runs**
  - Group physical areas into **Spaces** (e.g., *Backyard Greenhouse*, *Main Patio*, *Indoor Tent*) and **Zones** (e.g., *Propagation Bench*, *Nursery Tunnel*, *Fruiting Beds*).
  - Organize plantings into **Grow Runs / Trials** (e.g., *Spring 2026 Breeding Trial*) to track cohorts from start to completion.
  - Run **Zone Batch Actions** to water, feed, treat, or move multiple plants in one step.
- **Cultivars, Phenotypes & Lineage Tracking**
  - Maintain a library of **Cultivars / Varieties**, genetic profiles, and aroma/flavor trait tags (includes botanical/culinary tags like *Fruity*, *Herbal*, *Crisp*, *Citrus*, *Peppery* alongside classic pheno-hunt tags).
  - Track **Mothers, Seeds, and Cuttings/Clones** with a visual **Lineage Tree**.
  - Evaluate individual plants with **Phenotype Scoring** and a **Side-by-Side Comparison** view to pick keepers for propagation or seed saving.
- **Care Timeline & Feed Presets**
  - Log `water`, `feed`, `defoliate_train`, `ipm_spray`, `move_zone`, `stage_change`, `clone_taken`, `issue`, `note`, and `photo` events.
  - Save reusable **Feed Presets** so recurring watering and nutrient recipes take one tap.
  - Track lifecycle stages (`germination`, `clone`, `veg`, `flower`, `dry`, `cure`) with visual growth progression cards and cycle diagrams.
- **Authenticated Photo Storage & Galleries**
  - Client-side image processing before upload for fast mobile performance.
  - Server-side magic-byte validation and local filesystem storage strictly outside the public webroot.
  - Photos are served only behind authenticated API routes — never cached publicly by the service worker.
- **Multi-User & Security-First**
  - Invite-only accounts managed from the Admin panel (`admin` / `user` roles).
  - JWT access/refresh authentication via HTTP-only cookies, `helmet`, strict CORS, and rate limiting.
  - Dark/light theme support and installable mobile PWA (`vite-plugin-pwa`).
- **Zero-Backend Portfolio Demo Mode**
  - Explore the full UI in the browser with no database or server required.
  - Switch between two built-in sample datasets:
    - **Heirloom Botanical** (greenhouse pepper & tomato breeding trials — *Sugar Rush Stripey F4*, *Sungold Backcross*)
    - **Cannabis Pheno Hunt** (indoor pheno-selection & clone lineage dataset)

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Monorepo** | npm workspaces (`apps/*`, `packages/*`), Node.js >= 22, TypeScript |
| **Frontend (`apps/web`)** | React 19, Vite 6, React Router 7, TanStack Query 5, Tailwind CSS 4, `vite-plugin-pwa`, `html5-qrcode`, `qrcode.react`, Lucide React, Sonner |
| **Backend (`apps/api`)** | Express 4, MySQL 8 (`mysql2`), Drizzle ORM, Zod, JWT (`jsonwebtoken`), Multer, Helmet, CORS, `express-rate-limit` |
| **Shared (`packages/shared`)** | Shared TypeScript domain types, Zod validation schemas, enums, and repository interface |
| **Testing** | Vitest, Supertest |

---

## Repository Structure

```text
garden-guardian-v2/
├── apps/
│   ├── api/                 # Express REST API, Drizzle MySQL schema, migrations, seed & photo storage
│   └── web/                 # React + Vite PWA (API mode & static Demo mode)
├── packages/
│   └── shared/              # Shared domain models, enums, Zod schemas & repository contract
├── docs/
│   ├── deployment.md        # Home server deployment, Caddy/Nginx TLS & coordinated backup guide
│   └── prds/                # Product requirements docs
├── scripts/
│   └── dev.mjs              # Runs API and Web dev servers together
├── .github/workflows/
│   └── deploy-demo-pages.yml # GitHub Pages deployment for static Demo mode
└── .env.example             # Environment variable template
```

---

## Quick Start (Local Development)

### Prerequisites

- **Node.js 22+**
- **MySQL 8.0+** (only required for full-stack mode; skip this if running Demo mode)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Update `.env` with your local MySQL connection string (`DATABASE_URL`), random JWT secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`), and initial admin credentials (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`).

### 3. Build Shared Contracts, Migrate & Seed

```bash
npm run build --workspace=packages/shared
npm run db:migrate
npm run db:seed
```

### 4. Start Development Servers

```bash
npm run dev
```

This starts both the API server (`http://127.0.0.1:4000`) and the Vite PWA (`http://127.0.0.1:5173`) with `/api` proxied automatically.

---

## Try Demo Mode (No Database Required)

You can build and preview the standalone, browser-only demo — complete with switchable **Heirloom Botanical** and **Cannabis Pheno Hunt** datasets:

```bash
npm run build:demo
npm run preview --workspace=apps/web
```

> Pushing to `main` automatically builds and deploys Demo mode to GitHub Pages via [.github/workflows/deploy-demo-pages.yml](.github/workflows/deploy-demo-pages.yml).

---

## Common Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run API and Web dev servers concurrently |
| `npm run dev:api` | Run only the API server (`tsx watch`) |
| `npm run dev:web` | Run only the Web PWA (`vite`) |
| `npm run build` | Build `packages/shared`, `apps/api`, and `apps/web` |
| `npm run build:demo` | Build the static, zero-backend Demo PWA |
| `npm run start` | Start the compiled production API server |
| `npm run typecheck` | Run TypeScript typechecking across all workspaces |
| `npm run test` | Run Vitest unit & integration tests across all workspaces |
| `npm run db:generate` | Generate Drizzle SQL migrations |
| `npm run db:migrate` | Apply database migrations |
| `npm run db:seed` | Seed the personal admin account |

---

## Production Deployment & Backups

For home-server deployment instructions, Caddy/Nginx HTTPS reverse proxy configs (required for mobile PWA install and camera QR scanning), and coordinated MySQL + photo backup scripts, see [docs/deployment.md](docs/deployment.md).

---

## Note on Plant Taxonomy

The shared schema (`packages/shared/src/enums.ts`) originally grew out of pheno-hunting workflows, so you may notice a few specialized lifecycle and trait labels (such as `dry`/`cure`, `seedType`, and cannabis-oriented tags alongside botanical ones). The underlying data model — spaces, zones, runs, cultivars, plants, cuttings, QR tags, events, photos, presets, and evaluations — is general-purpose and works cleanly for vegetables, peppers, tomatoes, herbs, ornamentals, houseplants, and specialty crops alike.
