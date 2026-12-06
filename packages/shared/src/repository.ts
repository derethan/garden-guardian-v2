import type {
  AssignTagInput,
  AuthUser,
  BatchCreateTagsInput,
  CreateCultivarInput,
  CreateFeedPresetInput,
  CreateGrowRunInput,
  CreatePhenotypeInput,
  CreatePlantEventInput,
  CreatePlantInput,
  CreateSpaceInput,
  CreateZoneInput,
  Cultivar,
  FeedPreset,
  GrowRun,
  LineageTreeNode,
  LoginInput,
  PhenoEvaluation,
  Phenotype,
  PhenotypeComparisonFilter,
  PhenotypeComparisonRow,
  PlantEvent,
  PlantFilter,
  PlantPhoto,
  PlantSummary,
  QrTag,
  QrTagWithAssignment,
  Space,
  TagResolution,
  TakeClonesInput,
  TakeClonesResult,
  UpdateCultivarInput,
  UpdateFeedPresetInput,
  UpdateGrowRunInput,
  UpdatePhenotypeInput,
  UpdatePlantInput,
  UpdateSpaceInput,
  UpdateZoneInput,
  UploadPlantPhotoMetadata,
  UpsertPhenoEvaluationInput,
  Zone,
  ZoneBatchEventInput,
  ZoneWithStats,
} from './schemas.js';

export interface UploadPhotoPayload {
  file: Blob;
  filename: string;
  metadata: UploadPlantPhotoMetadata;
}

export interface DataRepository {
  // Auth
  getSession(): Promise<AuthUser | null>;
  login(input: LoginInput): Promise<AuthUser>;
  logout(): Promise<void>;

  // Spaces & Zones
  listSpaces(): Promise<Space[]>;
  createSpace(input: CreateSpaceInput): Promise<Space>;
  updateSpace(id: string, input: UpdateSpaceInput): Promise<Space>;

  listZones(spaceId?: string): Promise<ZoneWithStats[]>;
  createZone(input: CreateZoneInput): Promise<Zone>;
  updateZone(id: string, input: UpdateZoneInput): Promise<Zone>;

  // Grow Runs
  listGrowRuns(): Promise<GrowRun[]>;
  createGrowRun(input: CreateGrowRunInput): Promise<GrowRun>;
  updateGrowRun(id: string, input: UpdateGrowRunInput): Promise<GrowRun>;

  // Cultivars & Phenotypes
  listCultivars(): Promise<Cultivar[]>;
  createCultivar(input: CreateCultivarInput): Promise<Cultivar>;
  updateCultivar(id: string, input: UpdateCultivarInput): Promise<Cultivar>;

  listPhenotypes(cultivarId?: string): Promise<Phenotype[]>;
  createPhenotype(input: CreatePhenotypeInput): Promise<Phenotype>;
  updatePhenotype(id: string, input: UpdatePhenotypeInput): Promise<Phenotype>;
  getPhenotypeComparison(filter?: PhenotypeComparisonFilter): Promise<PhenotypeComparisonRow[]>;

  // Plants & Lineage
  listPlants(filter?: PlantFilter): Promise<PlantSummary[]>;
  getPlant(id: string): Promise<PlantSummary>;
  createPlant(input: CreatePlantInput): Promise<PlantSummary>;
  updatePlant(id: string, input: UpdatePlantInput): Promise<PlantSummary>;
  deletePlant(id: string): Promise<void>;
  takeClones(parentPlantId: string, input: TakeClonesInput): Promise<TakeClonesResult>;
  getPlantLineage(plantId: string): Promise<LineageTreeNode[]>;

  // QR Tags
  listTags(): Promise<QrTagWithAssignment[]>;
  batchCreateTags(input: BatchCreateTagsInput): Promise<QrTag[]>;
  resolveTag(tagCode: string): Promise<TagResolution>;
  assignTag(tagCode: string, input: AssignTagInput): Promise<TagResolution>;
  releaseTag(tagCode: string): Promise<TagResolution>;

  // Feed Presets
  listFeedPresets(includeArchived?: boolean): Promise<FeedPreset[]>;
  createFeedPreset(input: CreateFeedPresetInput): Promise<FeedPreset>;
  updateFeedPreset(id: string, input: UpdateFeedPresetInput): Promise<FeedPreset>;
  archiveFeedPreset(id: string): Promise<FeedPreset>;

  // Events
  listPlantEvents(plantId: string): Promise<PlantEvent[]>;
  createPlantEvent(input: CreatePlantEventInput): Promise<PlantEvent>;
  deletePlantEvent(eventId: string): Promise<void>;
  createZoneBatchEvent(input: ZoneBatchEventInput): Promise<PlantEvent[]>;

  // Phenotype Evaluations & Photos
  getPlantEvaluation(plantId: string): Promise<PhenoEvaluation | null>;
  upsertPlantEvaluation(
    plantId: string,
    input: UpsertPhenoEvaluationInput,
  ): Promise<PhenoEvaluation>;

  listPlantPhotos(plantId: string): Promise<PlantPhoto[]>;
  uploadPlantPhoto(payload: UploadPhotoPayload): Promise<PlantPhoto>;
  deletePlantPhoto(photoId: string): Promise<void>;
}
