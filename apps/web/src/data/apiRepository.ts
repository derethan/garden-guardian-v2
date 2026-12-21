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
  DataRepository,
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
  UploadPhotoPayload,
  UpsertPhenoEvaluationInput,
  UserSession,
  Zone,
  ZoneBatchEventInput,
  ZoneWithStats,
} from '@gg/shared';

export class RepositoryError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'RepositoryError';
  }
}

export class ApiRepository implements DataRepository {
  private refreshPromise: Promise<boolean> | null = null;

  private async request<T>(
    path: string,
    init: RequestInit = {},
    allowRefresh = true,
  ): Promise<T> {
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = new Headers(init.headers);
    if (method !== 'GET' && method !== 'HEAD') {
      headers.set('X-GG-Request', '1');
    }
    if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`/api${path}`, {
      ...init,
      method,
      headers,
      credentials: 'include',
    });

    if (res.status === 401 && allowRefresh && !path.startsWith('/auth/')) {
      const refreshed = await this.tryRefresh();
      if (refreshed) {
        return this.request<T>(path, init, false);
      }
    }

    if (res.status === 204) {
      return undefined as T;
    }

    const text = await res.text();
    const data = text ? (JSON.parse(text) as Record<string, unknown>) : null;

    if (!res.ok) {
      throw new RepositoryError(
        res.status,
        typeof data?.error === 'string' ? data.error : 'API_ERROR',
        typeof data?.message === 'string' ? data.message : `Request failed (${res.status})`,
        (data?.details as Record<string, unknown> | undefined) ?? undefined,
      );
    }

    return data as T;
  }

  private async tryRefresh(): Promise<boolean> {
    if (!this.refreshPromise) {
      this.refreshPromise = fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-GG-Request': '1' },
      })
        .then((r) => r.ok)
        .catch(() => false)
        .finally(() => {
          this.refreshPromise = null;
        });
    }
    return this.refreshPromise;
  }

  async getSession(): Promise<AuthUser | null> {
    try {
      const res = await this.request<{ user: AuthUser }>('/auth/me');
      return res.user;
    } catch (err) {
      if (err instanceof RepositoryError && err.status === 401) {
        const refreshed = await this.tryRefresh();
        if (refreshed) {
          try {
            const res = await this.request<{ user: AuthUser }>('/auth/me', {}, false);
            return res.user;
          } catch {
            return null;
          }
        }
        return null;
      }
      throw err;
    }
  }

  async login(input: LoginInput): Promise<AuthUser> {
    const res = await this.request<{ user: AuthUser }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(input) },
      false,
    );
    return res.user;
  }

  async logout(): Promise<void> {
    await this.request<void>('/auth/logout', { method: 'POST' }, false);
  }

  async updateProfile(input: UpdateProfileInput): Promise<AuthUser> {
    const res = await this.request<{ user: AuthUser }>('/account/profile', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return res.user;
  }

  changePassword(input: ChangePasswordInput): Promise<void> {
    return this.request<void>('/account/change-password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  listSessions(): Promise<UserSession[]> {
    return this.request<UserSession[]>('/account/sessions');
  }

  revokeSession(sessionId: string): Promise<void> {
    return this.request<void>(`/account/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  }

  revokeAllOtherSessions(): Promise<void> {
    return this.request<void>('/account/sessions/revoke-all', { method: 'POST' });
  }

  adminListUsers(): Promise<AdminUserSummary[]> {
    return this.request<AdminUserSummary[]>('/admin/users');
  }

  adminListHouseholds(): Promise<HouseholdSummary[]> {
    return this.request<HouseholdSummary[]>('/admin/households');
  }

  adminCreateHousehold(input: AdminCreateHouseholdInput): Promise<HouseholdSummary> {
    return this.request<HouseholdSummary>('/admin/households', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  adminUpdateHousehold(id: string, input: AdminUpdateHouseholdInput): Promise<HouseholdSummary> {
    return this.request<HouseholdSummary>(`/admin/households/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  adminDeleteHousehold(id: string): Promise<void> {
    return this.request<void>(`/admin/households/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  adminCreateUser(input: AdminCreateUserInput): Promise<AdminUserSummary> {
    return this.request<AdminUserSummary>('/admin/users', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  adminUpdateUser(id: string, input: AdminUpdateUserInput): Promise<AdminUserSummary> {
    return this.request<AdminUserSummary>(`/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  adminResetUserPassword(id: string, input: AdminResetPasswordInput): Promise<void> {
    return this.request<void>(`/admin/users/${encodeURIComponent(id)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  adminDeleteUser(id: string): Promise<void> {
    return this.request<void>(`/admin/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  listSpaces(): Promise<Space[]> {
    return this.request<Space[]>('/spaces');
  }

  createSpace(input: CreateSpaceInput): Promise<Space> {
    return this.request<Space>('/spaces', { method: 'POST', body: JSON.stringify(input) });
  }

  updateSpace(id: string, input: UpdateSpaceInput): Promise<Space> {
    return this.request<Space>(`/spaces/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteSpace(id: string): Promise<void> {
    return this.request<void>(`/spaces/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  listZones(spaceId?: string): Promise<ZoneWithStats[]> {
    const qs = spaceId ? `?spaceId=${encodeURIComponent(spaceId)}` : '';
    return this.request<ZoneWithStats[]>(`/zones${qs}`);
  }

  createZone(input: CreateZoneInput): Promise<Zone> {
    return this.request<Zone>('/zones', { method: 'POST', body: JSON.stringify(input) });
  }

  updateZone(id: string, input: UpdateZoneInput): Promise<Zone> {
    return this.request<Zone>(`/zones/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteZone(id: string): Promise<void> {
    return this.request<void>(`/zones/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  listGrowRuns(): Promise<GrowRun[]> {
    return this.request<GrowRun[]>('/grow-runs');
  }

  createGrowRun(input: CreateGrowRunInput): Promise<GrowRun> {
    return this.request<GrowRun>('/grow-runs', { method: 'POST', body: JSON.stringify(input) });
  }

  updateGrowRun(id: string, input: UpdateGrowRunInput): Promise<GrowRun> {
    return this.request<GrowRun>(`/grow-runs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteGrowRun(id: string): Promise<void> {
    return this.request<void>(`/grow-runs/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  listCultivars(): Promise<Cultivar[]> {
    return this.request<Cultivar[]>('/cultivars');
  }

  createCultivar(input: CreateCultivarInput): Promise<Cultivar> {
    return this.request<Cultivar>('/cultivars', { method: 'POST', body: JSON.stringify(input) });
  }

  updateCultivar(id: string, input: UpdateCultivarInput): Promise<Cultivar> {
    return this.request<Cultivar>(`/cultivars/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteCultivar(id: string): Promise<void> {
    return this.request<void>(`/cultivars/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  listPhenotypes(cultivarId?: string): Promise<Phenotype[]> {
    const qs = cultivarId ? `?cultivarId=${encodeURIComponent(cultivarId)}` : '';
    return this.request<Phenotype[]>(`/phenotypes${qs}`);
  }

  createPhenotype(input: CreatePhenotypeInput): Promise<Phenotype> {
    return this.request<Phenotype>('/phenotypes', { method: 'POST', body: JSON.stringify(input) });
  }

  batchCreatePhenotypes(input: BatchCreatePhenotypesInput): Promise<Phenotype[]> {
    return this.request<Phenotype[]>('/phenotypes/batch', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updatePhenotype(id: string, input: UpdatePhenotypeInput): Promise<Phenotype> {
    return this.request<Phenotype>(`/phenotypes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deletePhenotype(id: string): Promise<void> {
    return this.request<void>(`/phenotypes/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  getPhenotypeComparison(filter?: PhenotypeComparisonFilter): Promise<PhenotypeComparisonRow[]> {
    const params = new URLSearchParams();
    if (filter?.cultivarId) params.set('cultivarId', filter.cultivarId);
    if (filter?.runId) params.set('runId', filter.runId);
    if (filter?.verdict) params.set('verdict', filter.verdict);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this.request<PhenotypeComparisonRow[]>(`/phenotypes/comparison${qs}`);
  }

  listPlants(filter?: PlantFilter): Promise<PlantSummary[]> {
    const params = new URLSearchParams();
    if (filter?.zoneId) params.set('zoneId', filter.zoneId);
    if (filter?.runId) params.set('runId', filter.runId);
    if (filter?.cultivarId) params.set('cultivarId', filter.cultivarId);
    if (filter?.phenotypeId) params.set('phenotypeId', filter.phenotypeId);
    if (filter?.stage) params.set('stage', filter.stage);
    if (filter?.role) params.set('role', filter.role);
    if (filter?.status) params.set('status', filter.status);
    if (filter?.search) params.set('search', filter.search);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this.request<PlantSummary[]>(`/plants${qs}`);
  }

  getPlant(id: string): Promise<PlantSummary> {
    return this.request<PlantSummary>(`/plants/${encodeURIComponent(id)}`);
  }

  createPlant(input: CreatePlantInput): Promise<PlantSummary> {
    return this.request<PlantSummary>('/plants', { method: 'POST', body: JSON.stringify(input) });
  }

  updatePlant(id: string, input: UpdatePlantInput): Promise<PlantSummary> {
    return this.request<PlantSummary>(`/plants/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deletePlant(id: string): Promise<void> {
    return this.request<void>(`/plants/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  takeClones(parentPlantId: string, input: TakeClonesInput): Promise<TakeClonesResult> {
    return this.request<TakeClonesResult>(`/plants/${encodeURIComponent(parentPlantId)}/clones`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  getPlantLineage(plantId: string): Promise<LineageTreeNode[]> {
    return this.request<LineageTreeNode[]>(`/plants/${encodeURIComponent(plantId)}/lineage`);
  }

  listTags(): Promise<QrTagWithAssignment[]> {
    return this.request<QrTagWithAssignment[]>('/tags');
  }

  batchCreateTags(input: BatchCreateTagsInput): Promise<QrTag[]> {
    return this.request<QrTag[]>('/tags/batch', { method: 'POST', body: JSON.stringify(input) });
  }

  updateTag(id: string, input: UpdateQrTagInput): Promise<QrTag> {
    return this.request<QrTag>(`/tags/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deleteTag(id: string): Promise<void> {
    return this.request<void>(`/tags/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  resolveTag(tagCode: string): Promise<TagResolution> {
    return this.request<TagResolution>(`/tags/resolve/${encodeURIComponent(tagCode)}`);
  }

  assignTag(tagCode: string, input: AssignTagInput): Promise<TagResolution> {
    return this.request<TagResolution>(`/tags/${encodeURIComponent(tagCode)}/assign`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  releaseTag(tagCode: string): Promise<TagResolution> {
    return this.request<TagResolution>(`/tags/${encodeURIComponent(tagCode)}/release`, {
      method: 'POST',
    });
  }

  listFeedPresets(includeArchived = false): Promise<FeedPreset[]> {
    return this.request<FeedPreset[]>(
      `/feed-presets${includeArchived ? '?includeArchived=true' : ''}`,
    );
  }

  createFeedPreset(input: CreateFeedPresetInput): Promise<FeedPreset> {
    return this.request<FeedPreset>('/feed-presets', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateFeedPreset(id: string, input: UpdateFeedPresetInput): Promise<FeedPreset> {
    return this.request<FeedPreset>(`/feed-presets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  archiveFeedPreset(id: string): Promise<FeedPreset> {
    return this.request<FeedPreset>(`/feed-presets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  listPlantEvents(plantId: string): Promise<PlantEvent[]> {
    return this.request<PlantEvent[]>(`/plants/${encodeURIComponent(plantId)}/events`);
  }

  createPlantEvent(input: CreatePlantEventInput): Promise<PlantEvent> {
    return this.request<PlantEvent>('/events', { method: 'POST', body: JSON.stringify(input) });
  }

  updatePlantEvent(eventId: string, input: UpdatePlantEventInput): Promise<PlantEvent> {
    return this.request<PlantEvent>(`/events/${encodeURIComponent(eventId)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deletePlantEvent(eventId: string): Promise<void> {
    return this.request<void>(`/events/${encodeURIComponent(eventId)}`, { method: 'DELETE' });
  }

  createZoneBatchEvent(input: ZoneBatchEventInput): Promise<PlantEvent[]> {
    return this.request<PlantEvent[]>('/events/zone-batch', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  getPlantEvaluation(plantId: string): Promise<PhenoEvaluation | null> {
    return this.request<PhenoEvaluation | null>(`/plants/${encodeURIComponent(plantId)}/evaluation`);
  }

  upsertPlantEvaluation(
    plantId: string,
    input: UpsertPhenoEvaluationInput,
  ): Promise<PhenoEvaluation> {
    return this.request<PhenoEvaluation>(`/plants/${encodeURIComponent(plantId)}/evaluation`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }

  deletePlantEvaluation(plantId: string): Promise<void> {
    return this.request<void>(`/plants/${encodeURIComponent(plantId)}/evaluation`, {
      method: 'DELETE',
    });
  }

  listPlantPhotos(plantId: string): Promise<PlantPhoto[]> {
    return this.request<PlantPhoto[]>(`/plants/${encodeURIComponent(plantId)}/photos`);
  }

  uploadPlantPhoto(payload: UploadPhotoPayload): Promise<PlantPhoto> {
    const form = new FormData();
    form.append('file', payload.file, payload.filename);
    form.append('plantInstanceId', payload.metadata.plantInstanceId);
    if (payload.metadata.plantEventId) form.append('plantEventId', payload.metadata.plantEventId);
    if (payload.metadata.caption) form.append('caption', payload.metadata.caption);
    if (payload.metadata.width) form.append('width', String(payload.metadata.width));
    if (payload.metadata.height) form.append('height', String(payload.metadata.height));
    if (payload.metadata.capturedAt) form.append('capturedAt', payload.metadata.capturedAt);

    return this.request<PlantPhoto>('/photos', {
      method: 'POST',
      body: form,
    });
  }

  updatePlantPhoto(photoId: string, input: UpdatePlantPhotoInput): Promise<PlantPhoto> {
    return this.request<PlantPhoto>(`/photos/${encodeURIComponent(photoId)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  deletePlantPhoto(photoId: string): Promise<void> {
    return this.request<void>(`/photos/${encodeURIComponent(photoId)}`, { method: 'DELETE' });
  }
}
