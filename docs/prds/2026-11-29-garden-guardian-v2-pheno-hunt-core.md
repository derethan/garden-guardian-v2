# PRD: Garden Guardian v2 — Core Platform & Propagation / Pheno-Hunting Module

- **Date:** 2026-11-29
- **Type:** Feature / Refactor (Greenfield v2 Foundation + First Vertical Slice)
- **Status:** Ready for Technical Planning
- **Primary Area:** Full-Stack Monorepo (`apps/web` Mobile-First PWA, `apps/api` Node/Express + MySQL, `packages/shared` Domain Contracts)

---

## 1. Executive Summary

- **Problem / Motivation:** Tracking personal cannabis grows, multi-generation clones, and phenotype hunting fails with most grow apps because manual date/time entry and searching through plant lists inside a grow tent creates too much friction—causing growers to revert to a whiteboard. Meanwhile, the user's previous home-gardening IoT platform (`Garden Guardian v1`) is currently shelved and carries significant legacy technical debt (mixed MUI + Tailwind styling, raw SQL queries with dynamic column interpolation, unverified JWT decoding, a flat 2-tier plant schema without lineage or event history, and modal-heavy date pickers).
- **Objective:** Launch **Garden Guardian v2** as a clean TypeScript monorepo using a **"v2 Core + First Vertical Slice"** strategy: build the minimal reusable Garden Guardian v2 foundation (spatial hierarchy, genetics/lineage model, append-only event log, reusable QR tagging, verified personal auth) alongside the complete **Propagation & Pheno-Hunting** module (zero-friction 1-tap tent actions, rapid multi-clone tagging, zone batch watering/feeding, saved nutrient presets, EXIF-stripped photo capture, and structured keeper evaluation) plus a standalone browser-only **Portfolio Demo Mode**.
- **Definition of Success:**
  1. The user can install the PWA on their phone over home HTTPS, print reusable laminated QR pot stakes, and log daily plant actions or feed an entire tent in 1–2 taps without manually typing dates or times.
  2. The user can spawn 1 to N clones directly from a mother plant's QR scan, bind physical QR tags in sequence, and trace multi-generation lineage across grow runs.
  3. Every plant grown from a seed and its descendant clones rolls up to one Phenotype scorecard so the user can compare performance side-by-side and identify keepers.
  4. The frontend can be deployed statically in **Portfolio Demo Mode** with realistic mock data (toggleable botanical/heirloom or cannabis datasets) and zero backend or personal data exposure.

---

## 2. Context & Codebase Anchors

> Essential references so a fresh agent session can orient immediately.

- **New Target Repository (To Be Created):**
  - `C:\Users\andg_\Documents\www\GG Labs\garden-guardian-v2\` — New TypeScript monorepo housing `apps/web`, `apps/api`, and `packages/shared`.
- **Legacy Reference Codebase (Read-Only Context — Do Not Bolt Onto):**
  - `C:\Users\andg_\Documents\www\GG Labs\app\Garden_Guardian_API\routes\tagRoutes.js` & `controllers\dataController.js` — Proven reusable QR tag indirection concept (`tag_id → plant_id`), but missing auth middleware, missing `user_id` on insert, and overwriting tag history.
  - `C:\Users\andg_\Documents\www\GG Labs\app\Garden_Guardian_API\controllers\userController.js` — Legacy `gardens → garden_groups → garden_plants` spatial hierarchy to evolve, plus patterns to explicitly **replace** (raw SQL string interpolation `SET ${property} = ?`, overwriting `last_watering`/`last_feeding` columns instead of an event log).
  - `C:\Users\andg_\Documents\www\GG Labs\app\Garden_Guardian_API\utils\tokenHelper.js` — Legacy JWT decoder that base64-decoded payloads without verifying signatures (must **not** be reused).
  - `C:\Users\andg_\Documents\www\GG Labs\app\Garden_Guardian_API\db\influxConnect.js` — Legacy InfluxDB IoT telemetry connector (shelved for now; v2 preserves `zone_id` + timestamps so future sensor telemetry can correlate cleanly).
  - `C:\Users\andg_\Documents\www\GG Labs\app\garden-guardian-frontend\src\features\tracking\TagRedirector.jsx`, `TagManagement.jsx`, `QRCodeGenerator.jsx` — Prototype QR components (v1 bounced unassigned tags to `/gardens`, mismatched `/tag/` vs `/tags/` routes, and used hardcoded sample arrays).
  - `C:\Users\andg_\Documents\www\GG Labs\app\garden-guardian-frontend\src\components\gardens\plantPage\MyPlant.jsx` — Example of modal-per-field `DateCalendar` friction that v2 replaces with 1-tap actions.
  - `C:\Users\andg_\Documents\www\GG Labs\app\garden-guardian-frontend\vite.config.js` — Reference for `vite-plugin-pwa` setup.
- **Environment Context:**
  - The user runs an always-on home server with **MySQL** already running and will expose GG v2 over **HTTPS** via a reverse proxy (Caddy/Nginx) and stable domain on their home network.
  - All Garden Guardian v1 services and IoT hardware sensors are currently powered off and shelved.

---

## 3. Scope & Boundaries

### In Scope
1. **Garden Guardian v2 Monorepo Foundation:** TypeScript workspaces (`apps/web`, `apps/api`, `packages/shared`) with shared domain types and Zod validation schemas, plus Drizzle ORM (`mysql2`) schema and versioned migrations targeting a dedicated `garden_guardian_v2` MySQL database.
2. **Spatial & Temporal Organization:** `Spaces` (e.g., Indoor Grow) → `Zones` (e.g., Clone Dome, Veg Tent, Flower Tent, Dry Tent) plus optional `Grow Runs / Batches` (e.g., *"Winter 2026 Hunt"*) for cycle comparison.
3. **Genetics & Multi-Generation Lineage Model:** `Cultivars` → `Phenotypes` → `PlantInstances` supporting both seed-flower + backup-clone and mother-in-veg + clone-flower workflows, sex tracking (`unknown | female | male | herm`), roles (`mother | hunt | backup | production`), lifecycle stages, and clone generation counts.
4. **Reusable QR Tag Loop:** Batch printable QR label sheets (`TAG-001..050`), stable HTTPS tag URLs (`/t/:tagId`), fast in-app camera QR scanner, smart scan-to-act (assigned tags) and scan-to-assign / scan-to-clone (unassigned tags), and full `tag_assignments` history preservation.
5. **Zero-Friction Tent Logging (4 Core Shortcuts):**
   - **1-Tap Quick Actions on Scan:** `Water`, `Feed`, `Defoliate/Train`, `IPM/Spray`, `Move Zone`, `Stage Change`, `Quick Note`, `Photo` — all defaulting to `NOW` with optional back-date override.
   - **Rapid "Take Clone" Flow:** Triggered from a Mother/Plant scan → select clone count (`1..N`) → auto-create linked child `PlantInstances` (`parent_instance_id`, same `phenotype_id`, `generation + 1`) → scan and bind physical QR tags in sequence.
   - **Zone Batch Actions:** 1-tap `Water` or `Feed` for all active plants in a Zone/Tent, with individual plant checkboxes to uncheck exceptions before confirming.
   - **Saved Nutrient / Feed Presets:** Create/manage reusable named feed mixes (e.g., *"Veg Half-Strength"*, *"Bloom Week 5"*, *"Plain pH Water"*) with optional target pH / EC / PPM and recipe notes, selectable in 1 tap during individual Feed or Zone Batch Feed.
6. **Phenotype Evaluation & Keeper Comparison:** Structured 1–5 ratings across grow and post-cure traits (rooting speed, vigor, structure/stretch, pest/mold resistance, dry yield in grams, trichomes/bag appeal, aroma/terps + tags, smoke/effect), auto-calculated rooting and flowering durations from stage timestamps, `Evaluating | Keeper | Mother | Cull` verdicts, lineage tree view, and side-by-side Phenotype comparison board.
7. **Quick Photo Capture:** Mobile camera photo attachment on logs and evaluations, auto-resized/compressed and **EXIF-stripped client-side** before upload, stored on the home server filesystem.
8. **Auth & Standalone Portfolio Demo Mode:** Properly verified long-lived personal auth (seeded admin account, no public signup) + decoupled frontend data repository supporting a browser-only **Portfolio Demo Mode** with toggleable seeded mock data (Cannabis Pheno Hunt and Heirloom/Botanical Breeding).

### Out of Scope / Non-Goals
- **Rebuilding shelved GG v1 subsystems upfront:** Arduino/ESP hardware endpoints, InfluxDB telemetry ingestion/charts, OpenAI / RootAI assistant, public marketing site, OAuth callbacks, email password reset, and multi-user garden sharing/permissions. *(Deferred behind clean module boundaries until hardware comes back online.)*
- **[Rejected Alternative] Native mobile app (React Native / Expo / Flutter):** Ruled out in favor of a Vite + React PWA (`vite-plugin-pwa`) for 100% code compatibility with the future Garden Guardian web platform and zero app-store distribution overhead.
- **[Rejected Alternative] Reusing GG v1 codebase or GG v1 MySQL database:** Ruled out to avoid inheriting raw SQL vulnerabilities, unverified JWTs, mixed MUI+Tailwind debt, and schema collisions with v1 tables.
- **[Rejected Alternative] Storing manual grow logs or pheno scores in InfluxDB:** Ruled out because care logs require edits, deletes, photo links, and relational lineage joins; InfluxDB stays strictly for future IoT sensor time-series correlated by `zone_id` + date range.
- **[Rejected Alternative] MUI (Material UI) alongside Tailwind:** Ruled out; v2 standardizes exclusively on Tailwind CSS + `shadcn/ui`.
- **[Rejected Alternative] SQLite or S3/Cloudflare R2 storage:** Ruled out because the user already operates an always-on home server with MySQL and local disk storage.
- **[Rejected Alternative] Per-event manual plant measurements (height, runoff pH/EC forms):** Excluded from initial build to prevent tent logging friction (optional target pH/EC/PPM is captured on Saved Feed Presets rather than per-plant measurement forms).
- **[Rejected Alternative] Custom weighted scoring rubric builder:** Ruled out in favor of fixed, structured grow/cure trait ratings with automatic Phenotype rollup.

---

## 4. Functional Requirements & Flows

### Core Requirements

1. **Spatial & Run Organization (`Spaces`, `Zones`, `GrowRuns`):**
   - Users can create/edit/archive `Spaces` (e.g., *Basement Grow*) and `Zones` within a Space (e.g., *Clone Dome*, *Veg Tent*, *Flower Tent*, *Dry Tent*).
   - Users can optionally create `GrowRuns` (name, start/end dates, status `active | completed`, notes) and assign plant instances to a run for cycle-level comparison.
   - Moving a plant between Zones logs a `Move Zone` event and updates the plant's current `zone_id`.

2. **Genetics, Phenotypes & Clone Lineage (`Cultivars`, `Phenotypes`, `PlantInstances`):**
   - **`Cultivar`:** Name, breeder/source, genetic lineage notes, type/notes.
   - **`Phenotype`:** Belongs to a `Cultivar`, unique code/label (e.g., `BD-01`), keeper verdict (`evaluating | keeper | mother | cull`), summary notes.
   - **`PlantInstance`:** Belongs to a `Phenotype`, tracks `display_name`, `origin_type` (`seed | clone`), `parent_instance_id` (nullable self-FK), `generation` (`0` for seed, `parent.generation + 1` for clones), `sex` (`unknown | female | male | herm`), `role` (`mother | hunt | backup | production`), `stage` (`germination | clone | veg | flower | dry | cure`), `status` (`active | harvested | culled | archived`), `zone_id`, optional `run_id`, and lifecycle milestone timestamps (`started_at`, `rooted_at`, `flipped_at`, `harvested_at`, `ended_at`).
   - Supports flowering seed plants while holding backup clones *and* keeping seed plants as mothers while flowering clones; all instances sharing a `phenotype_id` aggregate on the Phenotype view.
   - Lineage tree view displays parent → child clone ancestry and current status/verdict of each node.

3. **Reusable QR Tag System (`QrTags`, `TagAssignments`):**
   - Users can batch-generate numbered tags (e.g., `TAG-001` through `TAG-050`) and export/print a clean multi-up printable label sheet with QR codes + human-readable tag IDs.
   - Each QR code encodes a stable HTTPS URL: `<PUBLIC_APP_ORIGIN>/t/<tagCode>`.
   - Both the phone's native camera (opening `/t/:tagCode`) and a persistent **in-app QR Scanner** button resolve tags identically.
   - Tag assignment is stored in `tag_assignments` (`tag_id`, `plant_instance_id`, `assigned_at`, `unassigned_at`) enforcing at most one active assignment (`unassigned_at IS NULL`) per tag while preserving full historical audit trails when tags are reused across runs.

4. **1-Tap Quick Actions & Saved Feed Presets (`PlantEvents`, `FeedPresets`):**
   - Append-only `plant_events` table storing `plant_instance_id`, `event_type` (`water | feed | defoliate_train | ipm_spray | move_zone | stage_change | clone_taken | note | photo`), `occurred_at` (defaults to `NOW`, optionally editable), optional `feed_preset_id` + snapshot of preset name/details, optional `from_zone_id`/`to_zone_id`, optional `from_stage`/`to_stage`, and freeform `notes`.
   - `feed_presets` table storing `name`, `description/recipe`, optional `target_ph`, `target_ec`, `target_ppm`, and `is_archived` (so deleting/archiving a preset never breaks past event history).
   - Stage changes automatically stamp milestone dates (`clone → veg` sets `rooted_at`, `* → flower` sets `flipped_at`, `* → dry/harvested` sets `harvested_at`) unless already explicitly set.

5. **Rapid "Take Clone" Multi-Tag Flow:**
   - Accessible directly from a Mother/Plant's Quick-Action Sheet.
   - User picks clone count (`1..N`), target Zone (defaults to Clone Dome / Veg), optional Run, and role (`hunt | backup | production`).
   - System creates `N` child `PlantInstances` linked to `parent_instance_id`, inheriting `phenotype_id` and `sex` (if known), with `origin_type = 'clone'`, `stage = 'clone'`, and `generation = parent.generation + 1`, and records a `clone_taken` event on the parent.
   - Immediately transitions into a rapid sequential **Scan-to-Bind QR Tags** loop for those `N` new clones (with an option to skip/bind later or pick from unassigned tags).

6. **Zone Batch Actions:**
   - From any Zone view (or Quick-Action switcher), user taps **Batch Water** or **Batch Feed** (picking a Saved Feed Preset or custom feed).
   - Shows all `active` plants in that Zone pre-checked; user can uncheck any exceptions (e.g., a pot that is still wet) and confirm in 1 tap.
   - Creates individual timestamped `plant_events` rows for each selected plant so every plant's timeline stays accurate.

7. **Photo Capture & Privacy Processing (`PlantPhotos`):**
   - Users can snap or pick a photo directly from a plant's Quick-Action Sheet, event log, or evaluation screen.
   - Before uploading, the browser resizes/compresses the image (e.g., max 1600px JPEG/WebP) via canvas—which inherently **strips all EXIF metadata (including GPS coordinates and camera serials)**.
   - Backend validates MIME type and file size, writes files to a configurable local directory on the home server filesystem, and serves them behind authenticated routes (never publicly guessable unauthenticated URLs).

8. **Phenotype Evaluation & Side-by-Side Keeper Comparison (`PhenoEvaluations`):**
   - Structured evaluations attached to a `PlantInstance` (and rolled up to its `Phenotype`), allowing partial saves across stages (grow traits logged during veg/flower, harvest/cure traits added later):
     - **Grow traits (1–5):** Rooting Speed (for clones), Vigor, Structure/Stretch, Pest/Mold Resistance.
     - **Harvest & Cure traits:** Dry Yield (grams), Trichomes / Bag Appeal (1–5), Aroma / Terpenes (1–5 + selectable/custom aroma tags), Smoke / Effect (1–5), Notes.
     - **Auto-computed metrics:** Days to root (`rooted_at - started_at`) and Flowering days (`harvested_at - flipped_at`).
   - **Comparison Board:** Filter by Cultivar or Grow Run to compare Phenotypes side-by-side (average scores across runs, dry yield, flowering time, clone rooting speed, thumbnail photos, and `Evaluating / Keeper / Mother / Cull` verdict).

9. **Authentication & Standalone Portfolio Demo Mode:**
   - **Personal Mode (Home Server):** Single seeded admin user account (configured via env/seed script; no public registration endpoint), verified JWT + secure long-lived session (e.g., HttpOnly refresh cookie / verified bearer token) so the user stays signed in on their phone for weeks without frequent re-logins.
   - **Portfolio Demo Mode (Browser-Only):** Frontend reads/writes strictly through a repository abstraction (`DataRepository` interface). In Demo Mode (via build flag, `?demo=1`, or login-screen button), the app uses a `DemoRepository` seeded in `localStorage` with rich multi-run mock data—including a dataset switcher between **Cannabis Pheno Hunt** and **Heirloom Pepper/Tomato Breeding**, plus a "Reset Demo Data" action and simulated QR scan picker so portfolio reviewers can test the full scan-to-act flow without printing QR codes.

### User / System Flows

- **Happy Path 1 — Daily Tent Check (Assigned QR Scan):**
  1. User scans `TAG-012` via phone camera or in-app scanner → opens `/t/TAG-012`.
  2. App resolves `TAG-012` → displays mobile **Quick-Action Sheet** for *"Blue Dream #4 (Gen 1 — Flower Day 34, Flower Tent)"*.
  3. User taps **Feed** → taps saved preset *"Bloom Week 5"* → event saved with `NOW` timestamp + toast confirmation with quick Undo.
- **Happy Path 2 — Rapid Clone Run:**
  1. User scans Mother *"Blue Dream #4"* → taps **Take Clones**.
  2. Selects `4` clones, target Zone `Clone Dome`, taps **Create & Tag**.
  3. App opens rapid in-app scanner: user scans 4 physical stakes (`TAG-021..024`) one after another; each beeps/vibrates and binds to Clone 1..4 automatically.
- **Happy Path 3 — Zone Batch Watering:**
  1. User opens *Flower Tent* → taps **Batch Feed** → selects *"Bloom Week 5"*.
  2. Unchecks 1 plant that doesn't need water → taps **Log for 5 Plants**.
- **Happy Path 4 — Harvest & Keeper Selection:**
  1. On harvest, user scans plant → taps **Stage Change → Dry** (auto-stamps `harvested_at` and calculates flowering days).
  2. After dry/cure, user enters dry weight (g), cure ratings, aroma tags, and snaps a cured bud photo.
  3. User opens the **Pheno Comparison Board** for *Blue Dream*, compares `#1` through `#6` side-by-side, marks `#4` as **Keeper / Mother**, and marks `#1, #2, #5` as **Cull** (releasing their QR tags for reuse).

- **Edge Cases & Error Handling:**
  - **Scanning an unassigned QR tag** → Do **not** redirect away; display an inline screen showing the tag code with two immediate actions: **Assign to Existing Plant** or **Create New Plant / Clone from Mother**.
  - **Scanning an already-assigned tag during Take Clone or Assign** → Warn the user which plant currently holds that tag and require explicit confirmation to **Reassign (unassigning previous plant & recording history)** or scan a different tag.
  - **Harvesting or Culling a tagged plant** → Offer a 1-tap prompt to **Release QR Tag** so the physical stake immediately returns to the unassigned pool while preserving assignment history.
  - **Culling or deleting a parent plant that has living clones** → Preserve lineage integrity (parent remains in history as `culled` / `archived`, never hard-deleted while descendants reference `parent_instance_id`).
  - **Archiving/deleting a Saved Feed Preset used by past logs** → Soft-archive (`is_archived = true`) and preserve snapshotted preset details on historical `plant_events`.
  - **Camera permission denied or non-HTTPS dev context** → Gracefully fall back to manual tag-code search/picker with a clear inline message explaining HTTPS camera requirements.
  - **Unauthenticated QR scan from native phone camera** → Redirect to login while preserving the `/t/:tagCode` return URL so the user lands right back on the plant's Quick-Action Sheet after signing in.
  - **Back-dating an event** → Every quick action defaults to `NOW`, with an unobtrusive collapsible "Change time" control if the user is logging something retroactively.

---

## 5. Technical Constraints & Agreed Decisions

- **Locked-In Decisions:**
  - **Repository Location & Layout:** TypeScript monorepo at `C:\Users\andg_\Documents\www\GG Labs\garden-guardian-v2` with `apps/web`, `apps/api`, and `packages/shared`.
  - **Frontend Stack:** Vite + React + TypeScript + **Tailwind CSS + `shadcn/ui`** + `vite-plugin-pwa` + `qrcode.react` + in-app QR scanner library.
  - **Backend Stack:** Node.js + Express + TypeScript + **Drizzle ORM (`mysql2`)** + Zod validation (shared via `packages/shared`).
  - **Database:** New dedicated `garden_guardian_v2` database on the user's existing home MySQL server, managed strictly via Drizzle schema + versioned migrations (no runtime `CREATE TABLE IF NOT EXISTS` in controllers).
  - **Hosting / Network:** Served over **HTTPS** behind a home reverse proxy (Caddy/Nginx) with a stable domain so PWA installation, in-app `getUserMedia` QR scanning, and printed QR URLs remain permanent.
  - **Data Access Abstraction:** Frontend components communicate only through a typed `DataRepository` interface with two implementations: `ApiRepository` (home server) and `DemoRepository` (browser-only `localStorage` for portfolio showcase).
- **Security & Privacy Constraints:**
  - All JWT tokens must be cryptographically verified on every protected route (using `jwt.verify` with strong secrets, never base64-only decode); passwords hashed with strong KDF (e.g., `scrypt`/`argon2`/`bcrypt`).
  - Zero raw SQL column/table string interpolation; all DB writes strictly parameterized through Drizzle and validated with Zod.
  - Photos must have EXIF metadata stripped client-side before upload, validated server-side for image MIME type & max size, stored outside public webroot, and served through authenticated endpoints.
  - Demo Mode must ship zero personal data, credentials, or real photos.
- **Future GG v2 Extension Hooks:**
  - Keep `zone_id` and lifecycle timestamps on `plant_instances` and `plant_events` so future InfluxDB sensor telemetry (temp/RH/VPD) can be attached to `Zones` and overlaid onto pheno runs without schema rewrites.
  - Keep pheno-hunting UI and routes modularized (`features/pheno-hunt`, `features/qr-tags`, `features/zones`) so future modules (`features/sensors`, `features/ai`) plug in cleanly.

---

## 6. Acceptance Criteria & Verification

- [ ] Monorepo builds cleanly (`apps/web`, `apps/api`, `packages/shared`) with TypeScript strict checks passing and Drizzle migrations creating all tables cleanly in a fresh `garden_guardian_v2` MySQL database.
- [ ] User can authenticate with verified personal credentials, remain logged in across mobile PWA restarts, and unauthenticated requests to `/api/*` and photo endpoints return `401`.
- [ ] Navigating to `/t/:tagCode` while unauthenticated redirects to login and returns directly to `/t/:tagCode` after login.
- [ ] User can batch-generate reusable QR tags, print a label sheet, scan an unassigned tag to assign/create a plant, and scan an assigned tag (via native URL or in-app scanner) to open the Quick-Action Sheet.
- [ ] All 1-tap quick actions (`Water`, `Feed` with Saved Preset, `Defoliate/Train`, `IPM/Spray`, `Move Zone`, `Stage Change`, `Quick Note`) create timestamped `plant_events` defaulting to `NOW` without modal date-picker friction.
- [ ] Rapid "Take Clone" flow creates `N` child `PlantInstances` with accurate `parent_instance_id`, inherited `phenotype_id`, and `generation = parent.generation + 1`, and binds scanned QR tags sequentially while warning on already-assigned tags.
- [ ] Zone Batch Water/Feed logs individual `plant_events` for all checked active plants in a Zone and excludes unchecked exceptions.
- [ ] Reassigning a QR tag archives the prior `tag_assignments` row (`unassigned_at` populated) and enforces at most one active assignment per tag.
- [ ] Photo uploads resize/compress client-side, strip EXIF metadata (verified by inspecting uploaded file bytes/headers), persist to the home server filesystem, and render reliably in timelines and evaluations.
- [ ] Phenotype Evaluation records partial or complete grow/cure scores, auto-calculates rooting and flowering days from stage milestones, rolls up across original seed plant + descendant clones, and renders a side-by-side Phenotype Comparison Board with Keeper/Mother/Cull verdicts.
- [ ] **Portfolio Demo Mode** runs completely offline/statically with zero backend calls, supports switching between Cannabis Pheno Hunt and Heirloom/Botanical seeded datasets, includes a simulated QR scan trigger, and supports resetting demo data.
- [ ] Automated tests cover core API routes (auth verification, clone lineage creation, tag assignment/reassignment constraints, zone batch logging, evaluation rollup) and repository parity.

---

## 7. Risks & Open Questions

- **Reverse Proxy Domain Configuration:** The exact public/local HTTPS origin (e.g., `https://gardenguardian.app` vs. a subdomain) will be needed as an environment variable (`PUBLIC_APP_URL`) before printing physical QR label sheets so printed links never need to be reprinted.
- **iOS HEIC Photo Handling:** iOS Safari converts `<input type="file" accept="image/*">` camera captures to JPEG automatically in most cases, which works cleanly with `<canvas>` EXIF stripping, but gallery uploads of raw HEIC files on desktop/edge browsers should show a clear error or graceful fallback if canvas decoding fails.
- **Home Server Photo Backups:** Because photos are stored on the home server filesystem alongside MySQL, the deployment setup should document backing up both the `garden_guardian_v2` MySQL dump and the local uploads directory together.

---

## 8. Agent Handoff & Parallelization Notes

- **Recommended Next Step:** Open a fresh chat session in `C:\Users\andg_\Documents\www\GG Labs\garden-guardian-v2` (or reference this PRD path) and run `/plan` to create the phased technical implementation plan and scaffold the monorepo.
- **Suggested Workstreams (for multi-agent or phased execution):**
  1. **Shared Contracts & Monorepo Scaffold (`packages/shared`):** Workspace config, TypeScript domain types, Zod validation schemas, and `DataRepository` interface.
  2. **Backend API & MySQL Layer (`apps/api`):** Drizzle MySQL schema + migrations, verified auth, REST endpoints for spaces/zones/runs/genetics/lineage/events/presets/tags/evaluations, and authenticated filesystem photo upload/serving.
  3. **Frontend PWA & Core Tent UX (`apps/web`):** Vite + Tailwind + `shadcn/ui` + PWA manifest, `ApiRepository` + `DemoRepository` (with dual seeded datasets), `/t/:tagCode` Quick-Action Sheet, in-app QR scanner, Rapid Take Clone wizard, Zone Batch Actions, Printable QR Sheets, Lineage Tree, and Pheno Comparison Board.
  4. **Verification & Deployment Docs:** API integration tests, EXIF-strip verification, static demo build check, and Caddy/Nginx HTTPS reverse proxy + MySQL setup notes for the home server.
