import { sql, type SQL } from 'drizzle-orm';
import {
  boolean,
  datetime,
  decimal,
  foreignKey,
  index,
  int,
  json,
  mysqlTable,
  text,
  tinyint,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import type { FeedPresetSnapshot, GeneticProfile } from '@gg/shared';

export const users = mysqlTable(
  'users',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 120 }).notNull(),
    role: varchar('role', { length: 20 }).notNull().default('user'),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: datetime('last_login_at', { fsp: 3 }),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [uniqueIndex('uq_users_email').on(table.email)],
);

export const households = mysqlTable(
  'households',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    name: varchar('name', { length: 120 }).notNull(),
    ownerUserId: varchar('owner_user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [uniqueIndex('uq_households_owner').on(table.ownerUserId)],
);

export const householdMembers = mysqlTable(
  'household_members',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    householdId: varchar('household_id', { length: 36 })
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    memberRole: varchar('member_role', { length: 20 }).notNull().default('member'),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('uq_household_members_user').on(table.userId),
    index('idx_household_members_household').on(table.householdId),
  ],
);

export const refreshTokens = mysqlTable(
  'refresh_tokens',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    userAgent: varchar('user_agent', { length: 255 }),
    expiresAt: datetime('expires_at', { fsp: 3 }).notNull(),
    revokedAt: datetime('revoked_at', { fsp: 3 }),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('uq_refresh_tokens_hash').on(table.tokenHash),
    index('idx_refresh_tokens_user').on(table.userId),
  ],
);

export const spaces = mysqlTable(
  'spaces',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    isArchived: boolean('is_archived').notNull().default(false),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [index('idx_spaces_user').on(table.userId)],
);

export const zones = mysqlTable(
  'zones',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    spaceId: varchar('space_id', { length: 36 })
      .notNull()
      .references(() => spaces.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    isArchived: boolean('is_archived').notNull().default(false),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [
    index('idx_zones_user').on(table.userId),
    index('idx_zones_space').on(table.spaceId),
  ],
);

export const growRuns = mysqlTable(
  'grow_runs',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('active'),
    startedAt: datetime('started_at', { fsp: 3 }).notNull(),
    endedAt: datetime('ended_at', { fsp: 3 }),
    notes: text('notes'),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [index('idx_grow_runs_user').on(table.userId)],
);

export const cultivars = mysqlTable(
  'cultivars',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    breeder: varchar('breeder', { length: 120 }),
    lineageNotes: text('lineage_notes'),
    notes: text('notes'),
    geneticProfile: json('genetic_profile').$type<GeneticProfile | null>(),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [index('idx_cultivars_user').on(table.userId)],
);

export const phenotypes = mysqlTable(
  'phenotypes',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    cultivarId: varchar('cultivar_id', { length: 36 })
      .notNull()
      .references(() => cultivars.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 40 }).notNull(),
    verdict: varchar('verdict', { length: 20 }).notNull().default('evaluating'),
    notes: text('notes'),
    geneticProfile: json('genetic_profile').$type<GeneticProfile | null>(),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('uq_phenotypes_cultivar_code').on(table.cultivarId, table.code),
    index('idx_phenotypes_user').on(table.userId),
  ],
);

export const plantInstances = mysqlTable(
  'plant_instances',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    phenotypeId: varchar('phenotype_id', { length: 36 })
      .notNull()
      .references(() => phenotypes.id, { onDelete: 'restrict' }),
    zoneId: varchar('zone_id', { length: 36 })
      .notNull()
      .references(() => zones.id, { onDelete: 'restrict' }),
    runId: varchar('run_id', { length: 36 }).references(() => growRuns.id, {
      onDelete: 'set null',
    }),
    parentInstanceId: varchar('parent_instance_id', { length: 36 }),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    displayName: varchar('display_name', { length: 140 }).notNull(),
    originType: varchar('origin_type', { length: 16 }).notNull().default('seed'),
    generation: int('generation').notNull().default(0),
    sex: varchar('sex', { length: 16 }).notNull().default('unknown'),
    role: varchar('role', { length: 20 }).notNull().default('hunt'),
    stage: varchar('stage', { length: 20 }).notNull().default('germination'),
    status: varchar('status', { length: 20 }).notNull().default('active'),
    notes: text('notes'),
    geneticProfile: json('genetic_profile').$type<GeneticProfile | null>(),
    startedAt: datetime('started_at', { fsp: 3 }).notNull(),
    rootedAt: datetime('rooted_at', { fsp: 3 }),
    flippedAt: datetime('flipped_at', { fsp: 3 }),
    harvestedAt: datetime('harvested_at', { fsp: 3 }),
    endedAt: datetime('ended_at', { fsp: 3 }),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [
    foreignKey({
      name: 'fk_plant_instances_parent',
      columns: [table.parentInstanceId],
      foreignColumns: [table.id],
    }).onDelete('restrict'),
    index('idx_plants_user').on(table.userId),
    index('idx_plants_zone').on(table.zoneId),
    index('idx_plants_phenotype').on(table.phenotypeId),
    index('idx_plants_parent').on(table.parentInstanceId),
    index('idx_plants_run').on(table.runId),
  ],
);

export const qrTags = mysqlTable(
  'qr_tags',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tagCode: varchar('tag_code', { length: 32 }).notNull(),
    label: varchar('label', { length: 120 }),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  },
  (table) => [uniqueIndex('uq_qr_tags_user_code').on(table.userId, table.tagCode)],
);

export const tagAssignments = mysqlTable(
  'tag_assignments',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    tagId: varchar('tag_id', { length: 36 })
      .notNull()
      .references(() => qrTags.id, { onDelete: 'cascade' }),
    plantInstanceId: varchar('plant_instance_id', { length: 36 })
      .notNull()
      .references(() => plantInstances.id, { onDelete: 'cascade' }),
    assignedAt: datetime('assigned_at', { fsp: 3 }).notNull(),
    unassignedAt: datetime('unassigned_at', { fsp: 3 }),
    activeFlag: tinyint('active_flag').generatedAlwaysAs(
      (): SQL => sql`IF(\`unassigned_at\` IS NULL, 1, NULL)`,
      { mode: 'stored' },
    ),
  },
  (table) => [
    uniqueIndex('uq_tag_single_active').on(table.tagId, table.activeFlag),
    index('idx_tag_assignments_plant').on(table.plantInstanceId),
    index('idx_tag_assignments_tag').on(table.tagId),
  ],
);

export const feedPresets = mysqlTable(
  'feed_presets',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    targetPh: decimal('target_ph', { precision: 4, scale: 2 }),
    targetEc: decimal('target_ec', { precision: 5, scale: 2 }),
    targetPpm: int('target_ppm'),
    isArchived: boolean('is_archived').notNull().default(false),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [index('idx_feed_presets_user').on(table.userId)],
);

export const plantEvents = mysqlTable(
  'plant_events',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    plantInstanceId: varchar('plant_instance_id', { length: 36 })
      .notNull()
      .references(() => plantInstances.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventType: varchar('event_type', { length: 32 }).notNull(),
    occurredAt: datetime('occurred_at', { fsp: 3 }).notNull(),
    feedPresetId: varchar('feed_preset_id', { length: 36 }).references(() => feedPresets.id, {
      onDelete: 'set null',
    }),
    feedPresetSnapshot: json('feed_preset_snapshot').$type<FeedPresetSnapshot | null>(),
    fromZoneId: varchar('from_zone_id', { length: 36 }).references(() => zones.id, {
      onDelete: 'set null',
    }),
    toZoneId: varchar('to_zone_id', { length: 36 }).references(() => zones.id, {
      onDelete: 'set null',
    }),
    fromStage: varchar('from_stage', { length: 20 }),
    toStage: varchar('to_stage', { length: 20 }),
    notes: text('notes'),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  },
  (table) => [
    index('idx_events_plant_occurred').on(table.plantInstanceId, table.occurredAt),
    index('idx_events_user_occurred').on(table.userId, table.occurredAt),
  ],
);

export const phenoEvaluations = mysqlTable(
  'pheno_evaluations',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    plantInstanceId: varchar('plant_instance_id', { length: 36 })
      .notNull()
      .references(() => plantInstances.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rootingSpeed: tinyint('rooting_speed'),
    vigor: tinyint('vigor'),
    structureStretch: tinyint('structure_stretch'),
    pestMoldResistance: tinyint('pest_mold_resistance'),
    dryYieldGrams: decimal('dry_yield_grams', { precision: 8, scale: 2 }),
    trichomesBagAppeal: tinyint('trichomes_bag_appeal'),
    aromaScore: tinyint('aroma_score'),
    aromaTags: json('aroma_tags').$type<string[]>().notNull(),
    smokeEffect: tinyint('smoke_effect'),
    notes: text('notes'),
    evaluatedAt: datetime('evaluated_at', { fsp: 3 }).notNull(),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('uq_pheno_eval_plant').on(table.plantInstanceId),
    index('idx_pheno_eval_user').on(table.userId),
  ],
);

export const plantPhotos = mysqlTable(
  'plant_photos',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    plantInstanceId: varchar('plant_instance_id', { length: 36 })
      .notNull()
      .references(() => plantInstances.id, { onDelete: 'cascade' }),
    plantEventId: varchar('plant_event_id', { length: 36 }).references(() => plantEvents.id, {
      onDelete: 'set null',
    }),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    storageKey: varchar('storage_key', { length: 255 }).notNull(),
    mimeType: varchar('mime_type', { length: 32 }).notNull(),
    width: int('width'),
    height: int('height'),
    sizeBytes: int('size_bytes').notNull(),
    caption: varchar('caption', { length: 300 }),
    capturedAt: datetime('captured_at', { fsp: 3 }).notNull(),
    createdAt: datetime('created_at', { fsp: 3 }).notNull(),
  },
  (table) => [
    index('idx_photos_plant').on(table.plantInstanceId),
    index('idx_photos_user').on(table.userId),
  ],
);
