import { z } from 'zod';

export const ORIGIN_TYPES = ['seed', 'clone'] as const;
export type OriginType = (typeof ORIGIN_TYPES)[number];
export const originTypeSchema = z.enum(ORIGIN_TYPES);

export const PLANT_SEXES = ['unknown', 'female', 'male', 'herm'] as const;
export type PlantSex = (typeof PLANT_SEXES)[number];
export const plantSexSchema = z.enum(PLANT_SEXES);

export const PLANT_ROLES = ['mother', 'hunt', 'backup', 'production'] as const;
export type PlantRole = (typeof PLANT_ROLES)[number];
export const plantRoleSchema = z.enum(PLANT_ROLES);

export const PLANT_STAGES = [
  'germination',
  'clone',
  'veg',
  'flower',
  'dry',
  'cure',
] as const;
export type PlantStage = (typeof PLANT_STAGES)[number];
export const plantStageSchema = z.enum(PLANT_STAGES);

export const PLANT_STATUSES = [
  'active',
  'harvested',
  'culled',
  'archived',
] as const;
export type PlantStatus = (typeof PLANT_STATUSES)[number];
export const plantStatusSchema = z.enum(PLANT_STATUSES);

export const PHENO_VERDICTS = [
  'evaluating',
  'keeper',
  'mother',
  'cull',
] as const;
export type PhenoVerdict = (typeof PHENO_VERDICTS)[number];
export const phenoVerdictSchema = z.enum(PHENO_VERDICTS);

export const EVENT_TYPES = [
  'water',
  'feed',
  'defoliate_train',
  'ipm_spray',
  'move_zone',
  'stage_change',
  'clone_taken',
  'note',
  'photo',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const eventTypeSchema = z.enum(EVENT_TYPES);

export const RUN_STATUSES = ['active', 'completed'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
export const runStatusSchema = z.enum(RUN_STATUSES);

export const USER_ROLES = ['admin', 'user'] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const userRoleSchema = z.enum(USER_ROLES);

export const HOUSEHOLD_ROLES = ['owner', 'member'] as const;
export type HouseholdRole = (typeof HOUSEHOLD_ROLES)[number];
export const householdRoleSchema = z.enum(HOUSEHOLD_ROLES);

export const DEFAULT_AROMA_TAGS = [
  'Citrus',
  'Pine',
  'Berry',
  'Gas/Fuel',
  'Earthy',
  'Floral',
  'Sweet',
  'Skunk',
  'Spice',
  'Tropical',
  'Mint',
  'Cheese',
] as const;

export const BOTANICAL_AROMA_TAGS = [
  'Fruity',
  'Smoky',
  'Citrus',
  'Floral',
  'Sweet',
  'Crisp',
  'Herbal',
  'Earthy',
  'Tropical',
  'Peppery',
] as const;
