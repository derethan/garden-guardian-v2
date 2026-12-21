import type {
  AdminCreateHouseholdInput,
  AdminCreateUserInput,
  AdminResetPasswordInput,
  AdminUpdateHouseholdInput,
  AdminUpdateUserInput,
  AdminUserSummary,
  AssignTagInput,
  AuthUser,
  BatchCreatePhenotypesInput,
  BatchCreateTagsInput,
  ChangePasswordInput,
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
  HouseholdSummary,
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
  UpdatePlantEventInput,
  UpdatePlantInput,
  UpdatePlantPhotoInput,
  UpdateProfileInput,
  UpdateQrTagInput,
  UpdateSpaceInput,
  UpdateZoneInput,
  UploadPlantPhotoMetadata,
  UpsertPhenoEvaluationInput,
  UserSession,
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
  // Auth & Self-Service Account
  getSession(): Promise<AuthUser | null>;
  login(input: LoginInput): Promise<AuthUser>;
  logout(): Promise<void>;
  updateProfile(input: UpdateProfileInput): Promise<AuthUser>;
  changePassword(input: ChangePasswordInput): Promise<void>;
  listSessions(): Promise<UserSession[]>;
  revokeSession(sessionId: string): Promise<void>;
  revokeAllOtherSessions(): Promise<void>;

  // Admin User & Household Management
  adminListUsers(): Promise<AdminUserSummary[]>;
  adminListHouseholds(): Promise<HouseholdSummary[]>;
  adminCreateHousehold(input: AdminCreateHouseholdInput): Promise<HouseholdSummary>;
  adminUpdateHousehold(id: string, input: AdminUpdateHouseholdInput): Promise<HouseholdSummary>;
  adminDeleteHousehold(id: string): Promise<void>;
  adminCreateUser(input: AdminCreateUserInput): Promise<AdminUserSummary>;
  adminUpdateUser(id: string, input: AdminUpdateUserInput): Promise<AdminUserSummary>;
  adminResetUserPassword(id: string, input: AdminResetPasswordInput): Promise<void>;
  adminDeleteUser(id: string): Promise<void>;

  // Spaces & Zones
  listSpaces(): Promise<Space[]>;
  createSpace(input: CreateSpaceInput): Promise<Space>;
  updateSpace(id: string, input: UpdateSpaceInput): Promise<Space>;
  deleteSpace(id: string): Promise<void>;

  listZones(spaceId?: string): Promise<ZoneWithStats[]>;
  createZone(input: CreateZoneInput): Promise<Zone>;
  updateZone(id: string, input: UpdateZoneInput): Promise<Zone>;
  deleteZone(id: string): Promise<void>;

  // Grow Runs
  listGrowRuns(): Promise<GrowRun[]>;
  createGrowRun(input: CreateGrowRunInput): Promise<GrowRun>;
  updateGrowRun(id: string, input: UpdateGrowRunInput): Promise<GrowRun>;
  deleteGrowRun(id: string): Promise<void>;

  // Cultivars & Phenotypes
  listCultivars(): Promise<Cultivar[]>;
  createCultivar(input: CreateCultivarInput): Promise<Cultivar>;
  updateCultivar(id: string, input: UpdateCultivarInput): Promise<Cultivar>;
  deleteCultivar(id: string): Promise<void>;

  listPhenotypes(cultivarId?: string): Promise<Phenotype[]>;
  createPhenotype(input: CreatePhenotypeInput): Promise<Phenotype>;
  batchCreatePhenotypes(input: BatchCreatePhenotypesInput): Promise<Phenotype[]>;
  updatePhenotype(id: string, input: UpdatePhenotypeInput): Promise<Phenotype>;
  deletePhenotype(id: string): Promise<void>;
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
  updateTag(id: string, input: UpdateQrTagInput): Promise<QrTag>;
  deleteTag(id: string): Promise<void>;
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
  updatePlantEvent(eventId: string, input: UpdatePlantEventInput): Promise<PlantEvent>;
  deletePlantEvent(eventId: string): Promise<void>;
  createZoneBatchEvent(input: ZoneBatchEventInput): Promise<PlantEvent[]>;

  // Phenotype Evaluations & Photos
  getPlantEvaluation(plantId: string): Promise<PhenoEvaluation | null>;
  upsertPlantEvaluation(
    plantId: string,
    input: UpsertPhenoEvaluationInput,
  ): Promise<PhenoEvaluation>;
  deletePlantEvaluation(plantId: string): Promise<void>;

  listPlantPhotos(plantId: string): Promise<PlantPhoto[]>;
  uploadPlantPhoto(payload: UploadPhotoPayload): Promise<PlantPhoto>;
  updatePlantPhoto(photoId: string, input: UpdatePlantPhotoInput): Promise<PlantPhoto>;
  deletePlantPhoto(photoId: string): Promise<void>;
}
