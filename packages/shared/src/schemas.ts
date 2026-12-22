import { z } from 'zod';
import {
  eventTypeSchema,
  geneticLeanSchema,
  geneticProfileSourceSchema,
  originTypeSchema,
  phenoVerdictSchema,
  plantRoleSchema,
  plantSexSchema,
  plantStageSchema,
  plantStatusSchema,
  runStatusSchema,
  seedTypeSchema,
  traitLevelSchema,
  userRoleSchema,
} from './enums.js';

export const entityIdSchema = z.string().trim().min(1).max(64);
export const isoDatetimeSchema = z.iso.datetime({ offset: true }).or(
  z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Invalid ISO datetime string',
  }),
);
export const rating1To5Schema = z.number().int().min(1).max(5);
export const tagCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(32)
  .regex(/^[A-Za-z0-9_-]+$/, 'Tag code may only contain letters, numbers, hyphens, and underscores')
  .transform((v) => v.toUpperCase());

// --- Auth ---

export const loginInputSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(255),
});
export type LoginInput = z.infer<typeof loginInputSchema>;

export const authUserSchema = z.object({
  id: entityIdSchema,
  email: z.string().email(),
  displayName: z.string(),
  role: userRoleSchema,
  isActive: z.boolean(),
  householdId: entityIdSchema.nullable(),
  householdName: z.string().nullable(),
  lastLoginAt: isoDatetimeSchema.nullable(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().email().max(255).optional(),
  currentPassword: z.string().min(1).max(255).optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(255),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(255),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const userSessionSchema = z.object({
  id: entityIdSchema,
  userAgent: z.string().nullable(),
  createdAt: isoDatetimeSchema,
  expiresAt: isoDatetimeSchema,
  isCurrent: z.boolean(),
});
export type UserSession = z.infer<typeof userSessionSchema>;

export const householdSummarySchema = z.object({
  id: entityIdSchema,
  name: z.string(),
  ownerUserId: entityIdSchema,
  memberCount: z.number().int().nonnegative(),
});
export type HouseholdSummary = z.infer<typeof householdSummarySchema>;

export const adminCreateHouseholdSchema = z.object({
  name: z.string().trim().min(1, 'Household name is required').max(120),
  ownerUserId: entityIdSchema,
});
export type AdminCreateHouseholdInput = z.infer<typeof adminCreateHouseholdSchema>;

export const adminUpdateHouseholdSchema = z.object({
  name: z.string().trim().min(1, 'Household name is required').max(120),
});
export type AdminUpdateHouseholdInput = z.infer<typeof adminUpdateHouseholdSchema>;

export const adminUserSummarySchema = authUserSchema.extend({
  createdAt: isoDatetimeSchema,
  plantCount: z.number().int().nonnegative(),
  spaceCount: z.number().int().nonnegative(),
});
export type AdminUserSummary = z.infer<typeof adminUserSummarySchema>;

export const adminCreateUserSchema = z.object({
  email: z.string().trim().email().max(255),
  displayName: z.string().trim().min(1).max(120),
  password: z.string().min(8, 'Password must be at least 8 characters').max(255),
  role: userRoleSchema.default('user'),
  householdId: entityIdSchema.nullable().optional(),
  seedStarterZones: z.boolean().default(true),
});
export type AdminCreateUserInput = z.infer<typeof adminCreateUserSchema>;

export const adminUpdateUserSchema = z.object({
  email: z.string().trim().email().max(255).optional(),
  displayName: z.string().trim().min(1).max(120).optional(),
  role: userRoleSchema.optional(),
  isActive: z.boolean().optional(),
  householdId: entityIdSchema.nullable().optional(),
});
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;

export const adminResetPasswordSchema = z.object({
  newPassword: z.string().min(8, 'Password must be at least 8 characters').max(255),
});
export type AdminResetPasswordInput = z.infer<typeof adminResetPasswordSchema>;

// --- Spaces & Zones ---

export const spaceSchema = z.object({
  id: entityIdSchema,
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1000).nullable(),
  isArchived: z.boolean(),
  createdAt: isoDatetimeSchema,
  updatedAt: isoDatetimeSchema,
});
export type Space = z.infer<typeof spaceSchema>;

export const createSpaceSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).nullable().optional(),
});
export type CreateSpaceInput = z.infer<typeof createSpaceSchema>;

export const updateSpaceSchema = createSpaceSchema.partial().extend({
  isArchived: z.boolean().optional(),
});
export type UpdateSpaceInput = z.infer<typeof updateSpaceSchema>;

export const zoneSchema = z.object({
  id: entityIdSchema,
  spaceId: entityIdSchema,
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1000).nullable(),
  isArchived: z.boolean(),
  createdAt: isoDatetimeSchema,
  updatedAt: isoDatetimeSchema,
});
export type Zone = z.infer<typeof zoneSchema>;

export const zoneWithStatsSchema = zoneSchema.extend({
  spaceName: z.string(),
  activePlantCount: z.number().int().nonnegative(),
  lastWateredAt: isoDatetimeSchema.nullable(),
  lastFedAt: isoDatetimeSchema.nullable(),
});
export type ZoneWithStats = z.infer<typeof zoneWithStatsSchema>;

export const createZoneSchema = z.object({
  spaceId: entityIdSchema,
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).nullable().optional(),
});
export type CreateZoneInput = z.infer<typeof createZoneSchema>;

export const updateZoneSchema = z.object({
  spaceId: entityIdSchema.optional(),
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  isArchived: z.boolean().optional(),
});
export type UpdateZoneInput = z.infer<typeof updateZoneSchema>;

// --- Grow Runs ---

export const growRunSchema = z.object({
  id: entityIdSchema,
  name: z.string().trim().min(1).max(120),
  status: runStatusSchema,
  startedAt: isoDatetimeSchema,
  endedAt: isoDatetimeSchema.nullable(),
  notes: z.string().max(2000).nullable(),
  createdAt: isoDatetimeSchema,
  updatedAt: isoDatetimeSchema,
});
export type GrowRun = z.infer<typeof growRunSchema>;

export const createGrowRunSchema = z.object({
  name: z.string().trim().min(1).max(120),
  status: runStatusSchema.default('active'),
  startedAt: isoDatetimeSchema.optional(),
  endedAt: isoDatetimeSchema.nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});
export type CreateGrowRunInput = z.infer<typeof createGrowRunSchema>;

export const updateGrowRunSchema = createGrowRunSchema.partial();
export type UpdateGrowRunInput = z.infer<typeof updateGrowRunSchema>;

// --- Cultivars & Phenotypes ---

export const geneticProfileSchema = z.object({
  seedType: seedTypeSchema.nullable().optional(),
  geneticLean: geneticLeanSchema.nullable().optional(),
  floweringDaysMin: z.number().int().min(1).max(365).nullable().optional(),
  floweringDaysMax: z.number().int().min(1).max(365).nullable().optional(),
  vegDaysTarget: z.number().int().min(1).max(365).nullable().optional(),
  rootingDaysTarget: z.number().int().min(1).max(120).nullable().optional(),
  stretchLevel: traitLevelSchema.nullable().optional(),
  yieldPotential: traitLevelSchema.nullable().optional(),
  expectedYieldText: z.string().trim().max(80).nullable().optional(),
  thcRange: z.string().trim().max(40).nullable().optional(),
  cbdRange: z.string().trim().max(40).nullable().optional(),
  expectedAromas: z.array(z.string().trim().min(1).max(40)).max(20).nullable().optional(),
  breederUrl: z.string().trim().max(500).nullable().optional(),
});
export type GeneticProfile = z.infer<typeof geneticProfileSchema>;

export const cultivarSchema = z.object({
  id: entityIdSchema,
  name: z.string().trim().min(1).max(120),
  breeder: z.string().max(120).nullable(),
  lineageNotes: z.string().max(1000).nullable(),
  notes: z.string().max(2000).nullable(),
  geneticProfile: geneticProfileSchema.nullable().optional(),
  createdAt: isoDatetimeSchema,
  updatedAt: isoDatetimeSchema,
});
export type Cultivar = z.infer<typeof cultivarSchema>;

export const createCultivarSchema = z.object({
  name: z.string().trim().min(1).max(120),
  breeder: z.string().trim().max(120).nullable().optional(),
  lineageNotes: z.string().trim().max(1000).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  geneticProfile: geneticProfileSchema.nullable().optional(),
});
export type CreateCultivarInput = z.infer<typeof createCultivarSchema>;

export const updateCultivarSchema = createCultivarSchema.partial();
export type UpdateCultivarInput = z.infer<typeof updateCultivarSchema>;

export const phenotypeSchema = z.object({
  id: entityIdSchema,
  cultivarId: entityIdSchema,
  code: z.string().trim().min(1).max(40),
  verdict: phenoVerdictSchema,
  notes: z.string().max(2000).nullable(),
  geneticProfile: geneticProfileSchema.nullable().optional(),
  createdAt: isoDatetimeSchema,
  updatedAt: isoDatetimeSchema,
});
export type Phenotype = z.infer<typeof phenotypeSchema>;

export const createPhenotypeSchema = z.object({
  cultivarId: entityIdSchema,
  code: z.string().trim().min(1).max(40),
  verdict: phenoVerdictSchema.default('evaluating'),
  notes: z.string().trim().max(2000).nullable().optional(),
  geneticProfile: geneticProfileSchema.nullable().optional(),
});
export type CreatePhenotypeInput = z.infer<typeof createPhenotypeSchema>;

export const batchCreatePhenotypesSchema = z.object({
  cultivarId: entityIdSchema,
  prefix: z.string().trim().min(1).max(30),
  startNumber: z.number().int().min(1).max(99999).default(1),
  count: z.number().int().min(1).max(50),
  padLength: z.number().int().min(1).max(4).default(2),
  verdict: phenoVerdictSchema.default('evaluating'),
  notes: z.string().trim().max(2000).nullable().optional(),
});
export type BatchCreatePhenotypesInput = z.infer<typeof batchCreatePhenotypesSchema>;

export const updatePhenotypeSchema = z.object({
  code: z.string().trim().min(1).max(40).optional(),
  verdict: phenoVerdictSchema.optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  geneticProfile: geneticProfileSchema.nullable().optional(),
});
export type UpdatePhenotypeInput = z.infer<typeof updatePhenotypeSchema>;

// --- Plant Instances ---

export const plantInstanceSchema = z.object({
  id: entityIdSchema,
  phenotypeId: entityIdSchema,
  zoneId: entityIdSchema,
  runId: entityIdSchema.nullable(),
  parentInstanceId: entityIdSchema.nullable(),
  displayName: z.string().trim().min(1).max(140),
  originType: originTypeSchema,
  generation: z.number().int().nonnegative(),
  sex: plantSexSchema,
  role: plantRoleSchema,
  stage: plantStageSchema,
  status: plantStatusSchema,
  notes: z.string().max(4000).nullable(),
  geneticProfile: geneticProfileSchema.nullable().optional(),
  startedAt: isoDatetimeSchema,
  rootedAt: isoDatetimeSchema.nullable(),
  flippedAt: isoDatetimeSchema.nullable(),
  harvestedAt: isoDatetimeSchema.nullable(),
  endedAt: isoDatetimeSchema.nullable(),
  createdAt: isoDatetimeSchema,
  updatedAt: isoDatetimeSchema,
});
export type PlantInstance = z.infer<typeof plantInstanceSchema>;

export const plantSummarySchema = plantInstanceSchema.extend({
  cultivarId: entityIdSchema,
  cultivarName: z.string(),
  phenotypeCode: z.string(),
  phenotypeVerdict: phenoVerdictSchema,
  zoneName: z.string(),
  spaceId: entityIdSchema,
  spaceName: z.string(),
  runName: z.string().nullable(),
  activeTagCode: z.string().nullable(),
  effectiveGeneticProfile: geneticProfileSchema.nullable().optional(),
  geneticProfileSources: z.record(z.string(), geneticProfileSourceSchema).optional(),
});
export type PlantSummary = z.infer<typeof plantSummarySchema>;

export const createPlantSchema = z.object({
  phenotypeId: entityIdSchema,
  zoneId: entityIdSchema,
  runId: entityIdSchema.nullable().optional(),
  parentInstanceId: entityIdSchema.nullable().optional(),
  displayName: z.string().trim().min(1).max(140),
  originType: originTypeSchema.default('seed'),
  generation: z.number().int().nonnegative().optional(),
  sex: plantSexSchema.default('unknown'),
  role: plantRoleSchema.default('hunt'),
  stage: plantStageSchema.default('germination'),
  status: plantStatusSchema.default('active'),
  notes: z.string().trim().max(4000).nullable().optional(),
  geneticProfile: geneticProfileSchema.nullable().optional(),
  startedAt: isoDatetimeSchema.optional(),
  rootedAt: isoDatetimeSchema.nullable().optional(),
  flippedAt: isoDatetimeSchema.nullable().optional(),
  harvestedAt: isoDatetimeSchema.nullable().optional(),
  tagCode: tagCodeSchema.optional(),
});
export type CreatePlantInput = z.infer<typeof createPlantSchema>;

export const updatePlantSchema = z.object({
  phenotypeId: entityIdSchema.optional(),
  zoneId: entityIdSchema.optional(),
  runId: entityIdSchema.nullable().optional(),
  displayName: z.string().trim().min(1).max(140).optional(),
  sex: plantSexSchema.optional(),
  role: plantRoleSchema.optional(),
  stage: plantStageSchema.optional(),
  status: plantStatusSchema.optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
  geneticProfile: geneticProfileSchema.nullable().optional(),
  startedAt: isoDatetimeSchema.optional(),
  rootedAt: isoDatetimeSchema.nullable().optional(),
  flippedAt: isoDatetimeSchema.nullable().optional(),
  harvestedAt: isoDatetimeSchema.nullable().optional(),
  endedAt: isoDatetimeSchema.nullable().optional(),
});
export type UpdatePlantInput = z.infer<typeof updatePlantSchema>;

export const plantFilterSchema = z.object({
  zoneId: entityIdSchema.optional(),
  runId: entityIdSchema.optional(),
  cultivarId: entityIdSchema.optional(),
  phenotypeId: entityIdSchema.optional(),
  stage: plantStageSchema.optional(),
  role: plantRoleSchema.optional(),
  status: plantStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
});
export type PlantFilter = z.infer<typeof plantFilterSchema>;

export const takeClonesInputSchema = z.object({
  count: z.number().int().min(1).max(50),
  zoneId: entityIdSchema,
  runId: entityIdSchema.nullable().optional(),
  role: plantRoleSchema.default('hunt'),
  namePrefix: z.string().trim().min(1).max(100).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  occurredAt: isoDatetimeSchema.optional(),
});
export type TakeClonesInput = z.infer<typeof takeClonesInputSchema>;

// --- QR Tags & Assignments ---

export const qrTagSchema = z.object({
  id: entityIdSchema,
  tagCode: tagCodeSchema,
  label: z.string().max(120).nullable(),
  createdAt: isoDatetimeSchema,
});
export type QrTag = z.infer<typeof qrTagSchema>;

export const tagAssignmentSchema = z.object({
  id: entityIdSchema,
  tagId: entityIdSchema,
  tagCode: tagCodeSchema,
  plantInstanceId: entityIdSchema,
  assignedAt: isoDatetimeSchema,
  unassignedAt: isoDatetimeSchema.nullable(),
});
export type TagAssignment = z.infer<typeof tagAssignmentSchema>;

export const tagAssignmentWithPlantSchema = tagAssignmentSchema.extend({
  plantDisplayName: z.string(),
  plantStatus: plantStatusSchema,
});
export type TagAssignmentWithPlant = z.infer<typeof tagAssignmentWithPlantSchema>;

export const qrTagWithAssignmentSchema = z.object({
  tag: qrTagSchema,
  activeAssignment: tagAssignmentSchema.nullable(),
  activePlant: plantSummarySchema.nullable(),
  historyCount: z.number().int().nonnegative(),
});
export type QrTagWithAssignment = z.infer<typeof qrTagWithAssignmentSchema>;

export const batchCreateTagsSchema = z.object({
  prefix: z
    .string()
    .trim()
    .min(1)
    .max(16)
    .regex(/^[A-Za-z0-9_-]+$/)
    .default('TAG-'),
  startNumber: z.number().int().min(1).max(99999),
  count: z.number().int().min(1).max(200),
  padLength: z.number().int().min(1).max(6).default(3),
});
export type BatchCreateTagsInput = z.infer<typeof batchCreateTagsSchema>;

export const assignTagInputSchema = z.object({
  plantInstanceId: entityIdSchema,
  forceReassign: z.boolean().default(false),
});
export type AssignTagInput = z.infer<typeof assignTagInputSchema>;

export const updateQrTagSchema = z.object({
  tagCode: tagCodeSchema.optional(),
  label: z.string().trim().max(120).nullable().optional(),
});
export type UpdateQrTagInput = z.infer<typeof updateQrTagSchema>;

export const tagResolutionSchema = z.object({
  tag: qrTagSchema,
  status: z.enum(['assigned', 'unassigned']),
  plant: plantSummarySchema.nullable(),
  activeAssignment: tagAssignmentSchema.nullable(),
  history: z.array(tagAssignmentWithPlantSchema),
});
export type TagResolution = z.infer<typeof tagResolutionSchema>;

// --- Feed Presets ---

export const feedPresetSchema = z.object({
  id: entityIdSchema,
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1000).nullable(),
  targetPh: z.number().min(0).max(14).nullable(),
  targetEc: z.number().min(0).max(20).nullable(),
  targetPpm: z.number().int().min(0).max(10000).nullable(),
  isArchived: z.boolean(),
  createdAt: isoDatetimeSchema,
  updatedAt: isoDatetimeSchema,
});
export type FeedPreset = z.infer<typeof feedPresetSchema>;

export const createFeedPresetSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).nullable().optional(),
  targetPh: z.number().min(0).max(14).nullable().optional(),
  targetEc: z.number().min(0).max(20).nullable().optional(),
  targetPpm: z.number().int().min(0).max(10000).nullable().optional(),
});
export type CreateFeedPresetInput = z.infer<typeof createFeedPresetSchema>;

export const updateFeedPresetSchema = createFeedPresetSchema.partial().extend({
  isArchived: z.boolean().optional(),
});
export type UpdateFeedPresetInput = z.infer<typeof updateFeedPresetSchema>;

export const feedPresetSnapshotSchema = z.object({
  id: entityIdSchema,
  name: z.string(),
  description: z.string().nullable(),
  targetPh: z.number().nullable(),
  targetEc: z.number().nullable(),
  targetPpm: z.number().int().nullable(),
});
export type FeedPresetSnapshot = z.infer<typeof feedPresetSnapshotSchema>;

// --- Plant Events ---

export const plantEventSchema = z.object({
  id: entityIdSchema,
  plantInstanceId: entityIdSchema,
  eventType: eventTypeSchema,
  occurredAt: isoDatetimeSchema,
  feedPresetId: entityIdSchema.nullable(),
  feedPresetSnapshot: feedPresetSnapshotSchema.nullable(),
  fromZoneId: entityIdSchema.nullable(),
  toZoneId: entityIdSchema.nullable(),
  fromStage: plantStageSchema.nullable(),
  toStage: plantStageSchema.nullable(),
  notes: z.string().max(2000).nullable(),
  createdAt: isoDatetimeSchema,
});
export type PlantEvent = z.infer<typeof plantEventSchema>;

export const createPlantEventSchema = z.object({
  plantInstanceId: entityIdSchema,
  eventType: eventTypeSchema,
  occurredAt: isoDatetimeSchema.optional(),
  feedPresetId: entityIdSchema.nullable().optional(),
  toZoneId: entityIdSchema.nullable().optional(),
  toStage: plantStageSchema.nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});
export type CreatePlantEventInput = z.infer<typeof createPlantEventSchema>;

export const updatePlantEventSchema = z.object({
  occurredAt: isoDatetimeSchema.optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});
export type UpdatePlantEventInput = z.infer<typeof updatePlantEventSchema>;

export const zoneBatchEventInputSchema = z.object({
  zoneId: entityIdSchema,
  eventType: z.enum(['water', 'feed']),
  plantInstanceIds: z.array(entityIdSchema).min(1).max(200),
  feedPresetId: entityIdSchema.nullable().optional(),
  occurredAt: isoDatetimeSchema.optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});
export type ZoneBatchEventInput = z.infer<typeof zoneBatchEventInputSchema>;

export const takeClonesResultSchema = z.object({
  parentEvent: plantEventSchema,
  clones: z.array(plantSummarySchema),
});
export type TakeClonesResult = z.infer<typeof takeClonesResultSchema>;

// --- Pheno Evaluations & Photos ---

export const phenoEvaluationSchema = z.object({
  id: entityIdSchema,
  plantInstanceId: entityIdSchema,
  rootingSpeed: rating1To5Schema.nullable(),
  vigor: rating1To5Schema.nullable(),
  structureStretch: rating1To5Schema.nullable(),
  pestMoldResistance: rating1To5Schema.nullable(),
  dryYieldGrams: z.number().min(0).max(50000).nullable(),
  trichomesBagAppeal: rating1To5Schema.nullable(),
  aromaScore: rating1To5Schema.nullable(),
  aromaTags: z.array(z.string().trim().min(1).max(40)),
  smokeEffect: rating1To5Schema.nullable(),
  notes: z.string().max(4000).nullable(),
  evaluatedAt: isoDatetimeSchema,
  updatedAt: isoDatetimeSchema,
});
export type PhenoEvaluation = z.infer<typeof phenoEvaluationSchema>;

export const upsertPhenoEvaluationSchema = z.object({
  rootingSpeed: rating1To5Schema.nullable().optional(),
  vigor: rating1To5Schema.nullable().optional(),
  structureStretch: rating1To5Schema.nullable().optional(),
  pestMoldResistance: rating1To5Schema.nullable().optional(),
  dryYieldGrams: z.number().min(0).max(50000).nullable().optional(),
  trichomesBagAppeal: rating1To5Schema.nullable().optional(),
  aromaScore: rating1To5Schema.nullable().optional(),
  aromaTags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  smokeEffect: rating1To5Schema.nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
});
export type UpsertPhenoEvaluationInput = z.infer<typeof upsertPhenoEvaluationSchema>;

export const plantPhotoSchema = z.object({
  id: entityIdSchema,
  plantInstanceId: entityIdSchema,
  plantEventId: entityIdSchema.nullable(),
  caption: z.string().max(300).nullable(),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  sizeBytes: z.number().int().nonnegative(),
  url: z.string().min(1),
  capturedAt: isoDatetimeSchema,
  createdAt: isoDatetimeSchema,
});
export type PlantPhoto = z.infer<typeof plantPhotoSchema>;

export const uploadPlantPhotoInputSchema = z.object({
  plantInstanceId: entityIdSchema,
  plantEventId: entityIdSchema.nullable().optional(),
  caption: z.string().trim().max(300).nullable().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  capturedAt: isoDatetimeSchema.optional(),
});
export type UploadPlantPhotoMetadata = z.infer<typeof uploadPlantPhotoInputSchema>;

export const updatePlantPhotoSchema = z.object({
  caption: z.string().trim().max(300).nullable(),
});
export type UpdatePlantPhotoInput = z.infer<typeof updatePlantPhotoSchema>;

// --- Lineage & Comparison Rollups ---

export interface LineageTreeNode {
  plant: PlantSummary;
  children: LineageTreeNode[];
}

export const phenotypeComparisonRowSchema = z.object({
  phenotype: phenotypeSchema,
  cultivar: cultivarSchema,
  instanceCount: z.number().int().nonnegative(),
  activeCount: z.number().int().nonnegative(),
  harvestedCount: z.number().int().nonnegative(),
  avgRootingSpeed: z.number().nullable(),
  avgVigor: z.number().nullable(),
  avgStructureStretch: z.number().nullable(),
  avgPestMoldResistance: z.number().nullable(),
  avgTrichomesBagAppeal: z.number().nullable(),
  avgAromaScore: z.number().nullable(),
  avgSmokeEffect: z.number().nullable(),
  avgOverallScore: z.number().nullable(),
  totalDryYieldGrams: z.number().nullable(),
  avgDryYieldGrams: z.number().nullable(),
  avgDaysToRoot: z.number().nullable(),
  avgFloweringDays: z.number().nullable(),
  aromaTags: z.array(z.string()),
  thumbnailUrl: z.string().nullable(),
  latestEvaluatedAt: isoDatetimeSchema.nullable(),
});
export type PhenotypeComparisonRow = z.infer<typeof phenotypeComparisonRowSchema>;

export const phenotypeComparisonFilterSchema = z.object({
  cultivarId: entityIdSchema.optional(),
  runId: entityIdSchema.optional(),
  verdict: phenoVerdictSchema.optional(),
});
export type PhenotypeComparisonFilter = z.infer<typeof phenotypeComparisonFilterSchema>;
