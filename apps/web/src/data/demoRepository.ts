import {
  buildLineageTree,
  cleanGeneticProfile,
  computePhenotypeRollup,
  deriveStageMilestones,
  formatPhenoCode,
  formatTagCode,
  normalizePhenoVerdict,
  resolveInheritedGeneticProfile,
  tagCodeSchema,
  type AdminCreateHouseholdInput,
  type AdminCreateUserInput,
  type AdminResetPasswordInput,
  type AdminUpdateHouseholdInput,
  type AdminUpdateUserInput,
  type AdminUserSummary,
  type AssignTagInput,
  type AuthUser,
  type BatchCreatePhenotypesInput,
  type BatchCreateTagsInput,
  type ChangePasswordInput,
  type CreateCultivarInput,
  type CreateFeedPresetInput,
  type CreateGrowRunInput,
  type CreatePhenotypeInput,
  type CreatePlantEventInput,
  type CreatePlantInput,
  type CreateSpaceInput,
  type CreateZoneInput,
  type Cultivar,
  type DataRepository,
  type FeedPreset,
  type GeneticProfile,
  type GrowRun,
  type HouseholdSummary,
  type InheritedProfileLayer,
  type LineageTreeNode,
  type LoginInput,
  type PhenoEvaluation,
  type Phenotype,
  type PhenotypeComparisonFilter,
  type PhenotypeComparisonRow,
  type PlantEvent,
  type PlantFilter,
  type PlantInstance,
  type PlantPhoto,
  type PlantSummary,
  type QrTag,
  type QrTagWithAssignment,
  type Space,
  type TagAssignmentWithPlant,
  type TagResolution,
  type TakeClonesInput,
  type TakeClonesResult,
  type UpdateCultivarInput,
  type UpdateFeedPresetInput,
  type UpdateGrowRunInput,
  type UpdatePhenotypeInput,
  type UpdatePlantEventInput,
  type UpdatePlantInput,
  type UpdatePlantPhotoInput,
  type UpdateProfileInput,
  type UpdateQrTagInput,
  type UpdateSpaceInput,
  type UpdateZoneInput,
  type UploadPhotoPayload,
  type UpsertPhenoEvaluationInput,
  type UserSession,
  type Zone,
  type ZoneBatchEventInput,
  type ZoneWithStats,
} from '@gg/shared';
import { RepositoryError } from './apiRepository';
import {
  buildBotanicalDemoState,
  buildCannabisDemoState,
  type DemoDatasetKey,
  type DemoState,
} from './demoSeeds';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class MemoryStorage implements KeyValueStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const DEMO_USER: AuthUser = {
  id: 'demo-user',
  email: 'demo@gg.home.example',
  displayName: 'Portfolio Demo',
  role: 'admin',
  isActive: true,
  householdId: 'demo-household',
  householdName: 'Demo Household Grow',
  lastLoginAt: new Date().toISOString(),
};

function genId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

function getStorageKey(dataset: DemoDatasetKey): string {
  return `gg_v2_demo_store_${dataset}_v1`;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to encode demo photo'));
      reader.readAsDataURL(blob);
    } else {
      blob
        .arrayBuffer()
        .then((buf) => {
          const bytes = new Uint8Array(buf);
          let binary = '';
          for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]!);
          }
          const b64 = typeof btoa !== 'undefined' ? btoa(binary) : Buffer.from(bytes).toString('base64');
          resolve(`data:${blob.type || 'image/webp'};base64,${b64}`);
        })
        .catch(reject);
    }
  });
}

export class DemoRepository implements DataRepository {
  private storage: KeyValueStorage;
  private dataset: DemoDatasetKey;
  private state: DemoState;
  private demoProfile: AuthUser = { ...DEMO_USER };
  private demoHouseholds: Array<{ id: string; name: string; ownerUserId: string }> = [
    {
      id: 'demo-household',
      name: 'Demo Household Grow',
      ownerUserId: 'demo-user',
    },
  ];
  private demoUsers: AdminUserSummary[] = [
    {
      ...DEMO_USER,
      createdAt: new Date(Date.now() - 90 * 86_400_000).toISOString(),
      plantCount: 8,
      spaceCount: 1,
    },
    {
      id: 'demo-partner',
      email: 'partner@gg.home.example',
      displayName: 'Household Partner',
      role: 'user',
      isActive: true,
      householdId: 'demo-household',
      householdName: 'Demo Household Grow',
      lastLoginAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
      createdAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
      plantCount: 0,
      spaceCount: 0,
    },
  ];

  constructor(dataset: DemoDatasetKey = 'cannabis', storage?: KeyValueStorage) {
    this.dataset = dataset;
    this.storage =
      storage ??
      (typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : new MemoryStorage());
    this.state = this.loadState(dataset);
  }

  getDataset(): DemoDatasetKey {
    return this.dataset;
  }

  setDataset(dataset: DemoDatasetKey): void {
    this.dataset = dataset;
    this.state = this.loadState(dataset);
  }

  reset(): void {
    this.storage.removeItem(getStorageKey(this.dataset));
    this.state = this.createSeed(this.dataset);
    this.persist();
  }

  private createSeed(dataset: DemoDatasetKey): DemoState {
    return dataset === 'botanical' ? buildBotanicalDemoState() : buildCannabisDemoState();
  }

  private loadState(dataset: DemoDatasetKey): DemoState {
    const raw = this.storage.getItem(getStorageKey(dataset));
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as DemoState;
        if (Array.isArray(parsed.phenotypes)) {
          for (const ph of parsed.phenotypes) {
            ph.verdict = normalizePhenoVerdict(ph.verdict);
          }
        }
        return parsed;
      } catch {
        // Fallback to fresh seed if corrupted
      }
    }
    const fresh = this.createSeed(dataset);
    this.storage.setItem(getStorageKey(dataset), JSON.stringify(fresh));
    return fresh;
  }

  private persist(): void {
    try {
      this.storage.setItem(getStorageKey(this.dataset), JSON.stringify(this.state));
    } catch {
      // Ignore quota exceeded in extreme demo photo usage
    }
  }

  private buildSummary(plant: PlantInstance): PlantSummary {
    const pheno = this.state.phenotypes.find((p) => p.id === plant.phenotypeId);
    const cultivar = pheno
      ? this.state.cultivars.find((c) => c.id === pheno.cultivarId)
      : undefined;
    const zone = this.state.zones.find((z) => z.id === plant.zoneId);
    const space = zone ? this.state.spaces.find((s) => s.id === zone.spaceId) : undefined;
    const run = plant.runId ? this.state.growRuns.find((r) => r.id === plant.runId) : undefined;
    const activeAssignment = this.state.tagAssignments.find(
      (a) => a.plantInstanceId === plant.id && a.unassignedAt === null,
    );

    const ancestorProfiles: Array<GeneticProfile | null> = [];
    const seen = new Set<string>([plant.id]);
    let cursor = plant.parentInstanceId;
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      const ancestor = this.state.plants.find((p) => p.id === cursor);
      if (!ancestor) break;
      ancestorProfiles.unshift(ancestor.geneticProfile ?? null);
      cursor = ancestor.parentInstanceId;
    }

    const layers: InheritedProfileLayer[] = [
      { source: 'cultivar', profile: cultivar?.geneticProfile ?? null },
      { source: 'phenotype', profile: pheno?.geneticProfile ?? null },
      ...ancestorProfiles.map((p): InheritedProfileLayer => ({ source: 'ancestor', profile: p })),
      { source: 'plant', profile: plant.geneticProfile ?? null },
    ];
    const resolved = resolveInheritedGeneticProfile(layers);

    return {
      ...plant,
      geneticProfile: plant.geneticProfile ?? null,
      cultivarId: cultivar?.id ?? '',
      cultivarName: cultivar?.name ?? 'Unknown Cultivar',
      phenotypeCode: pheno?.code ?? 'N/A',
      phenotypeVerdict: normalizePhenoVerdict(pheno?.verdict),
      zoneName: zone?.name ?? 'Unknown Zone',
      spaceId: space?.id ?? '',
      spaceName: space?.name ?? 'Unknown Space',
      runName: run?.name ?? null,
      activeTagCode: activeAssignment?.tagCode ?? null,
      effectiveGeneticProfile: resolved.effective,
      geneticProfileSources: resolved.sources,
    };
  }

  // --- Auth ---

  async getSession(): Promise<AuthUser | null> {
    return { ...this.demoProfile };
  }

  async login(_input: LoginInput): Promise<AuthUser> {
    return { ...this.demoProfile };
  }

  async logout(): Promise<void> {
    // No-op in Demo Mode
  }

  async updateProfile(input: UpdateProfileInput): Promise<AuthUser> {
    if (input.displayName) this.demoProfile.displayName = input.displayName;
    if (input.email) this.demoProfile.email = input.email;
    return { ...this.demoProfile };
  }

  async changePassword(_input: ChangePasswordInput): Promise<void> {
    // No-op in Demo Mode
  }

  async listSessions(): Promise<UserSession[]> {
    return [
      {
        id: 'demo-session-current',
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Demo Browser',
        createdAt: new Date(Date.now() - 3_600_000).toISOString(),
        expiresAt: new Date(Date.now() + 60 * 86_400_000).toISOString(),
        isCurrent: true,
      },
    ];
  }

  async revokeSession(_sessionId: string): Promise<void> {}

  async revokeAllOtherSessions(): Promise<void> {}

  async adminListUsers(): Promise<AdminUserSummary[]> {
    return this.demoUsers.map((u) => ({ ...u }));
  }

  async adminListHouseholds(): Promise<HouseholdSummary[]> {
    return this.demoHouseholds.map((h) => ({
      ...h,
      memberCount: this.demoUsers.filter((u) => u.householdId === h.id).length,
    }));
  }

  async adminCreateHousehold(input: AdminCreateHouseholdInput): Promise<HouseholdSummary> {
    const owner = this.demoUsers.find((u) => u.id === input.ownerUserId);
    if (!owner) {
      throw new RepositoryError(404, 'NOT_FOUND', 'Owner user not found');
    }
    if (this.demoHouseholds.some((h) => h.ownerUserId === input.ownerUserId)) {
      throw new RepositoryError(
        409,
        'OWNER_ALREADY_HAS_HOUSEHOLD',
        'This user already owns a household grow scope',
      );
    }
    const created = {
      id: genId('hh'),
      name: input.name.trim(),
      ownerUserId: input.ownerUserId,
    };
    this.demoHouseholds.push(created);
    owner.householdId = created.id;
    owner.householdName = created.name;
    if (owner.id === this.demoProfile.id) {
      this.demoProfile.householdId = created.id;
      this.demoProfile.householdName = created.name;
    }
    return { ...created, memberCount: 1 };
  }

  async adminUpdateHousehold(id: string, input: AdminUpdateHouseholdInput): Promise<HouseholdSummary> {
    const target = this.demoHouseholds.find((h) => h.id === id);
    if (!target) {
      throw new RepositoryError(404, 'NOT_FOUND', 'Household not found');
    }
    target.name = input.name.trim();
    for (const u of this.demoUsers) {
      if (u.householdId === id) {
        u.householdName = target.name;
      }
    }
    if (this.demoProfile.householdId === id) {
      this.demoProfile.householdName = target.name;
    }
    return {
      ...target,
      memberCount: this.demoUsers.filter((u) => u.householdId === id).length,
    };
  }

  async adminDeleteHousehold(id: string): Promise<void> {
    const idx = this.demoHouseholds.findIndex((h) => h.id === id);
    if (idx === -1) {
      throw new RepositoryError(404, 'NOT_FOUND', 'Household not found');
    }
    const memberCount = this.demoUsers.filter((u) => u.householdId === id).length;
    if (memberCount > 0) {
      throw new RepositoryError(
        409,
        'HOUSEHOLD_HAS_MEMBERS',
        'Reassign or remove all members before deleting this household',
      );
    }
    this.demoHouseholds.splice(idx, 1);
  }

  async adminCreateUser(input: AdminCreateUserInput): Promise<AdminUserSummary> {
    const now = new Date().toISOString();
    const userId = genId('usr');
    let householdId = input.householdId ?? null;
    let householdName: string | null = null;

    if (householdId) {
      const target = this.demoHouseholds.find((h) => h.id === householdId);
      if (!target) {
        throw new RepositoryError(404, 'NOT_FOUND', 'Target household not found');
      }
      householdName = target.name;
    } else {
      const soloHousehold = {
        id: genId('hh'),
        name: `${input.displayName}'s Grow`,
        ownerUserId: userId,
      };
      this.demoHouseholds.push(soloHousehold);
      householdId = soloHousehold.id;
      householdName = soloHousehold.name;
    }

    const created: AdminUserSummary = {
      id: userId,
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName,
      role: input.role ?? 'user',
      isActive: true,
      householdId,
      householdName,
      lastLoginAt: null,
      createdAt: now,
      plantCount: 0,
      spaceCount: input.householdId ? 0 : 1,
    };
    this.demoUsers.push(created);
    return { ...created };
  }

  async adminUpdateUser(id: string, input: AdminUpdateUserInput): Promise<AdminUserSummary> {
    const user = this.demoUsers.find((u) => u.id === id);
    if (!user) throw new RepositoryError(404, 'NOT_FOUND', 'User not found');
    Object.assign(user, input);
    if (input.householdId !== undefined) {
      if (input.householdId) {
        const target = this.demoHouseholds.find((h) => h.id === input.householdId);
        user.householdName = target?.name ?? null;
      } else {
        let own = this.demoHouseholds.find((h) => h.ownerUserId === user.id);
        if (!own) {
          own = {
            id: genId('hh'),
            name: `${user.displayName}'s Grow`,
            ownerUserId: user.id,
          };
          this.demoHouseholds.push(own);
        }
        user.householdId = own.id;
        user.householdName = own.name;
      }
    }
    if (user.id === this.demoProfile.id) {
      this.demoProfile.displayName = user.displayName;
      this.demoProfile.email = user.email;
      this.demoProfile.householdId = user.householdId;
      this.demoProfile.householdName = user.householdName;
    }
    return { ...user };
  }

  async adminResetUserPassword(_id: string, _input: AdminResetPasswordInput): Promise<void> {}

  async adminDeleteUser(id: string): Promise<void> {
    if (id === this.demoProfile.id) {
      throw new RepositoryError(400, 'SELF_LOCKOUT', 'You cannot delete your own account');
    }
    this.demoUsers = this.demoUsers.filter((u) => u.id !== id);
  }

  // --- Spaces & Zones ---

  async listSpaces(): Promise<Space[]> {
    return [...this.state.spaces];
  }

  async createSpace(input: CreateSpaceInput): Promise<Space> {
    const now = new Date().toISOString();
    const space: Space = {
      id: genId('sp'),
      name: input.name,
      description: input.description ?? null,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };
    this.state.spaces.push(space);
    this.persist();
    return space;
  }

  async updateSpace(id: string, input: UpdateSpaceInput): Promise<Space> {
    const space = this.state.spaces.find((s) => s.id === id);
    if (!space) throw new RepositoryError(404, 'NOT_FOUND', 'Space not found');
    Object.assign(space, input, { updatedAt: new Date().toISOString() });
    this.persist();
    return { ...space };
  }

  async deleteSpace(id: string): Promise<void> {
    if (this.state.zones.some((z) => z.spaceId === id)) {
      throw new RepositoryError(409, 'SPACE_HAS_ZONES', 'Cannot delete a space that still has zones.');
    }
    this.state.spaces = this.state.spaces.filter((s) => s.id !== id);
    this.persist();
  }

  async listZones(spaceId?: string): Promise<ZoneWithStats[]> {
    const filtered = spaceId
      ? this.state.zones.filter((z) => z.spaceId === spaceId)
      : this.state.zones;

    return filtered.map((zone) => {
      const space = this.state.spaces.find((s) => s.id === zone.spaceId);
      const activePlants = this.state.plants.filter(
        (p) => p.zoneId === zone.id && p.status === 'active',
      );
      const plantIds = new Set(activePlants.map((p) => p.id));

      let lastWateredAt: string | null = null;
      let lastFedAt: string | null = null;
      for (const ev of this.state.events) {
        if (!plantIds.has(ev.plantInstanceId)) continue;
        if (ev.eventType === 'water') {
          if (!lastWateredAt || ev.occurredAt > lastWateredAt) lastWateredAt = ev.occurredAt;
        } else if (ev.eventType === 'feed') {
          if (!lastFedAt || ev.occurredAt > lastFedAt) lastFedAt = ev.occurredAt;
        }
      }

      return {
        ...zone,
        spaceName: space?.name ?? 'Space',
        activePlantCount: activePlants.length,
        lastWateredAt,
        lastFedAt,
      };
    });
  }

  async createZone(input: CreateZoneInput): Promise<Zone> {
    const now = new Date().toISOString();
    const zone: Zone = {
      id: genId('zn'),
      spaceId: input.spaceId,
      name: input.name,
      description: input.description ?? null,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };
    this.state.zones.push(zone);
    this.persist();
    return zone;
  }

  async updateZone(id: string, input: UpdateZoneInput): Promise<Zone> {
    const zone = this.state.zones.find((z) => z.id === id);
    if (!zone) throw new RepositoryError(404, 'NOT_FOUND', 'Zone not found');
    Object.assign(zone, input, { updatedAt: new Date().toISOString() });
    this.persist();
    return { ...zone };
  }

  async deleteZone(id: string): Promise<void> {
    if (this.state.plants.some((p) => p.zoneId === id)) {
      throw new RepositoryError(409, 'ZONE_HAS_PLANTS', 'Cannot delete a zone that still contains plants.');
    }
    this.state.zones = this.state.zones.filter((z) => z.id !== id);
    this.persist();
  }

  // --- Grow Runs ---

  async listGrowRuns(): Promise<GrowRun[]> {
    return [...this.state.growRuns].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  }

  async createGrowRun(input: CreateGrowRunInput): Promise<GrowRun> {
    const now = new Date().toISOString();
    const run: GrowRun = {
      id: genId('run'),
      name: input.name,
      status: input.status ?? 'active',
      startedAt: input.startedAt ?? now,
      endedAt: input.endedAt ?? null,
      notes: input.notes ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.growRuns.push(run);
    this.persist();
    return run;
  }

  async updateGrowRun(id: string, input: UpdateGrowRunInput): Promise<GrowRun> {
    const run = this.state.growRuns.find((r) => r.id === id);
    if (!run) throw new RepositoryError(404, 'NOT_FOUND', 'Grow run not found');
    Object.assign(run, input, { updatedAt: new Date().toISOString() });
    this.persist();
    return { ...run };
  }

  async deleteGrowRun(id: string): Promise<void> {
    this.state.growRuns = this.state.growRuns.filter((r) => r.id !== id);
    for (const p of this.state.plants) {
      if (p.runId === id) p.runId = null;
    }
    this.persist();
  }

  // --- Cultivars & Phenotypes ---

  async listCultivars(): Promise<Cultivar[]> {
    return [...this.state.cultivars].sort((a, b) => a.name.localeCompare(b.name));
  }

  async createCultivar(input: CreateCultivarInput): Promise<Cultivar> {
    const now = new Date().toISOString();
    const cultivar: Cultivar = {
      id: genId('cult'),
      name: input.name,
      breeder: input.breeder ?? null,
      lineageNotes: input.lineageNotes ?? null,
      notes: input.notes ?? null,
      geneticProfile: cleanGeneticProfile(input.geneticProfile),
      createdAt: now,
      updatedAt: now,
    };
    this.state.cultivars.push(cultivar);
    this.persist();
    return cultivar;
  }

  async updateCultivar(id: string, input: UpdateCultivarInput): Promise<Cultivar> {
    const cultivar = this.state.cultivars.find((c) => c.id === id);
    if (!cultivar) throw new RepositoryError(404, 'NOT_FOUND', 'Cultivar not found');
    Object.assign(cultivar, input, {
      ...(input.geneticProfile !== undefined
        ? { geneticProfile: cleanGeneticProfile(input.geneticProfile) }
        : {}),
      updatedAt: new Date().toISOString(),
    });
    this.persist();
    return { ...cultivar };
  }

  async deleteCultivar(id: string): Promise<void> {
    const phenoIds = new Set(this.state.phenotypes.filter((p) => p.cultivarId === id).map((p) => p.id));
    if (this.state.plants.some((pl) => phenoIds.has(pl.phenotypeId))) {
      throw new RepositoryError(409, 'CULTIVAR_HAS_PLANTS', 'Cannot delete a cultivar while plants reference its phenotypes.');
    }
    this.state.phenotypes = this.state.phenotypes.filter((p) => p.cultivarId !== id);
    this.state.cultivars = this.state.cultivars.filter((c) => c.id !== id);
    this.persist();
  }

  async listPhenotypes(cultivarId?: string): Promise<Phenotype[]> {
    const rows = cultivarId
      ? this.state.phenotypes.filter((p) => p.cultivarId === cultivarId)
      : this.state.phenotypes;
    return [...rows].sort((a, b) => a.code.localeCompare(b.code));
  }

  async createPhenotype(input: CreatePhenotypeInput): Promise<Phenotype> {
    const dup = this.state.phenotypes.find(
      (p) => p.cultivarId === input.cultivarId && p.code.toLowerCase() === input.code.toLowerCase(),
    );
    if (dup) {
      throw new RepositoryError(409, 'CONFLICT', 'Phenotype code already exists for this cultivar');
    }
    const now = new Date().toISOString();
    const pheno: Phenotype = {
      id: genId('ph'),
      cultivarId: input.cultivarId,
      code: input.code,
      verdict: input.verdict ?? 'evaluating',
      notes: input.notes ?? null,
      geneticProfile: cleanGeneticProfile(input.geneticProfile),
      createdAt: now,
      updatedAt: now,
    };
    this.state.phenotypes.push(pheno);
    this.persist();
    return pheno;
  }

  async batchCreatePhenotypes(input: BatchCreatePhenotypesInput): Promise<Phenotype[]> {
    const cultivar = this.state.cultivars.find((c) => c.id === input.cultivarId);
    if (!cultivar) {
      throw new RepositoryError(404, 'NOT_FOUND', 'Cultivar not found');
    }
    const padLength = input.padLength ?? 2;
    const startNumber = input.startNumber ?? 1;
    const codes = Array.from({ length: input.count }, (_, idx) =>
      formatPhenoCode(input.prefix, startNumber + idx, padLength),
    );
    const existingSet = new Set(
      this.state.phenotypes
        .filter((p) => p.cultivarId === input.cultivarId)
        .map((p) => p.code.toLowerCase()),
    );
    const conflicts = codes.filter((code) => existingSet.has(code.toLowerCase()));
    if (conflicts.length > 0) {
      throw new RepositoryError(
        409,
        'CONFLICT',
        `Phenotype code(s) already exist for this cultivar: ${conflicts.slice(0, 5).join(', ')}${
          conflicts.length > 5 ? ` (+${conflicts.length - 5} more)` : ''
        }`,
      );
    }

    const now = new Date().toISOString();
    const created: Phenotype[] = codes.map((code) => ({
      id: genId('ph'),
      cultivarId: input.cultivarId,
      code,
      verdict: input.verdict ?? 'evaluating',
      notes: input.notes ?? null,
      createdAt: now,
      updatedAt: now,
    }));
    this.state.phenotypes.push(...created);
    this.persist();
    return created;
  }

  async updatePhenotype(id: string, input: UpdatePhenotypeInput): Promise<Phenotype> {
    const pheno = this.state.phenotypes.find((p) => p.id === id);
    if (!pheno) throw new RepositoryError(404, 'NOT_FOUND', 'Phenotype not found');
    Object.assign(pheno, input, {
      ...(input.geneticProfile !== undefined
        ? { geneticProfile: cleanGeneticProfile(input.geneticProfile) }
        : {}),
      updatedAt: new Date().toISOString(),
    });
    this.persist();
    return { ...pheno };
  }

  async deletePhenotype(id: string): Promise<void> {
    if (this.state.plants.some((p) => p.phenotypeId === id)) {
      throw new RepositoryError(409, 'PHENOTYPE_HAS_PLANTS', 'Cannot delete a phenotype while plants reference it.');
    }
    this.state.phenotypes = this.state.phenotypes.filter((p) => p.id !== id);
    this.persist();
  }

  async getPhenotypeComparison(
    filter: PhenotypeComparisonFilter = {},
  ): Promise<PhenotypeComparisonRow[]> {
    const phenos = this.state.phenotypes.filter((p) => {
      if (filter.cultivarId && p.cultivarId !== filter.cultivarId) return false;
      if (filter.verdict && p.verdict !== filter.verdict) return false;
      return true;
    });

    const filteredInstances = filter.runId
      ? this.state.plants.filter((pl) => pl.runId === filter.runId)
      : this.state.plants;

    let rows = phenos
      .map((pheno) => {
        const cultivar = this.state.cultivars.find((c) => c.id === pheno.cultivarId);
        if (!cultivar) return null;
        return computePhenotypeRollup(
          pheno,
          cultivar,
          filteredInstances,
          this.state.evaluations,
          this.state.photos,
        );
      })
      .filter((r): r is PhenotypeComparisonRow => r !== null);

    if (filter.runId) {
      rows = rows.filter((r) => r.instanceCount > 0);
    }

    return rows.sort((a, b) => {
      const cCmp = a.cultivar.name.localeCompare(b.cultivar.name);
      return cCmp !== 0 ? cCmp : a.phenotype.code.localeCompare(b.phenotype.code);
    });
  }

  // --- Plants & Lineage ---

  async listPlants(filter: PlantFilter = {}): Promise<PlantSummary[]> {
    let summaries = this.state.plants.map((p) => this.buildSummary(p));
    if (filter.zoneId) summaries = summaries.filter((p) => p.zoneId === filter.zoneId);
    if (filter.runId) summaries = summaries.filter((p) => p.runId === filter.runId);
    if (filter.cultivarId) summaries = summaries.filter((p) => p.cultivarId === filter.cultivarId);
    if (filter.phenotypeId) summaries = summaries.filter((p) => p.phenotypeId === filter.phenotypeId);
    if (filter.stage) summaries = summaries.filter((p) => p.stage === filter.stage);
    if (filter.role) summaries = summaries.filter((p) => p.role === filter.role);
    if (filter.status) summaries = summaries.filter((p) => p.status === filter.status);
    if (filter.search) {
      const q = filter.search.toLowerCase();
      summaries = summaries.filter(
        (p) =>
          p.displayName.toLowerCase().includes(q) ||
          p.phenotypeCode.toLowerCase().includes(q) ||
          p.cultivarName.toLowerCase().includes(q) ||
          (p.activeTagCode?.toLowerCase().includes(q) ?? false),
      );
    }
    return summaries.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  async getPlant(id: string): Promise<PlantSummary> {
    const plant = this.state.plants.find((p) => p.id === id);
    if (!plant) throw new RepositoryError(404, 'NOT_FOUND', 'Plant not found');
    return this.buildSummary(plant);
  }

  async createPlant(input: CreatePlantInput): Promise<PlantSummary> {
    const now = new Date().toISOString();
    let generation = input.generation ?? 0;
    if (input.parentInstanceId) {
      const parent = this.state.plants.find((p) => p.id === input.parentInstanceId);
      if (!parent) throw new RepositoryError(404, 'NOT_FOUND', 'Parent plant not found');
      if (input.generation === undefined) generation = parent.generation + 1;
    }

    const plant: PlantInstance = {
      id: genId('pl'),
      phenotypeId: input.phenotypeId,
      zoneId: input.zoneId,
      runId: input.runId ?? null,
      parentInstanceId: input.parentInstanceId ?? null,
      displayName: input.displayName,
      originType: input.originType ?? 'seed',
      generation,
      sex: input.sex ?? 'unknown',
      role: input.role ?? 'hunt',
      stage: input.stage ?? 'germination',
      status: input.status ?? 'active',
      notes: input.notes ?? null,
      geneticProfile: cleanGeneticProfile(input.geneticProfile),
      startedAt: input.startedAt ?? now,
      rootedAt: input.rootedAt ?? null,
      flippedAt: input.flippedAt ?? null,
      harvestedAt: input.harvestedAt ?? null,
      endedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.state.plants.push(plant);

    if (input.tagCode) {
      await this.assignTag(input.tagCode, { plantInstanceId: plant.id, forceReassign: false });
    } else {
      this.persist();
    }

    return this.buildSummary(plant);
  }

  async updatePlant(id: string, input: UpdatePlantInput): Promise<PlantSummary> {
    const plant = this.state.plants.find((p) => p.id === id);
    if (!plant) throw new RepositoryError(404, 'NOT_FOUND', 'Plant not found');
    if (
      input.phenotypeId !== undefined &&
      !this.state.phenotypes.some((ph) => ph.id === input.phenotypeId)
    ) {
      throw new RepositoryError(404, 'NOT_FOUND', 'Phenotype not found');
    }
    const now = new Date().toISOString();

    const milestones =
      input.stage && input.stage !== plant.stage
        ? deriveStageMilestones(plant, input.stage, now)
        : {};

    Object.assign(plant, milestones, input, {
      ...(input.geneticProfile !== undefined
        ? { geneticProfile: cleanGeneticProfile(input.geneticProfile) }
        : {}),
      updatedAt: now,
    });
    if ((plant.status === 'culled' || plant.status === 'archived') && !plant.endedAt) {
      plant.endedAt = now;
    }
    this.persist();
    return this.buildSummary(plant);
  }

  async deletePlant(id: string): Promise<void> {
    const idx = this.state.plants.findIndex((p) => p.id === id);
    if (idx === -1) throw new RepositoryError(404, 'NOT_FOUND', 'Plant not found');
    const hasChildren = this.state.plants.some((p) => p.parentInstanceId === id);
    if (hasChildren) {
      throw new RepositoryError(
        409,
        'LINEAGE_PROTECTED',
        'Cannot delete a parent plant that has descendant clones. Mark it as culled or archived instead.',
      );
    }
    this.state.plants.splice(idx, 1);
    this.state.tagAssignments = this.state.tagAssignments.filter((a) => a.plantInstanceId !== id);
    this.state.events = this.state.events.filter((e) => e.plantInstanceId !== id);
    this.state.evaluations = this.state.evaluations.filter((e) => e.plantInstanceId !== id);
    this.state.photos = this.state.photos.filter((p) => p.plantInstanceId !== id);
    this.persist();
  }

  async takeClones(parentPlantId: string, input: TakeClonesInput): Promise<TakeClonesResult> {
    const parent = this.state.plants.find((p) => p.id === parentPlantId);
    if (!parent) throw new RepositoryError(404, 'NOT_FOUND', 'Parent plant not found');

    const now = new Date().toISOString();
    const occurredAt = input.occurredAt ?? now;
    const childGeneration = parent.generation + 1;
    const baseName = input.namePrefix ?? `${parent.displayName} Clone`;

    const created: PlantInstance[] = Array.from({ length: input.count }, (_, idx) => ({
      id: genId('pl'),
      phenotypeId: parent.phenotypeId,
      zoneId: input.zoneId,
      runId: input.runId !== undefined ? input.runId : parent.runId,
      parentInstanceId: parent.id,
      displayName: input.count === 1 ? baseName : `${baseName} #${idx + 1}`,
      originType: 'clone',
      generation: childGeneration,
      sex: parent.sex,
      role: input.role ?? 'hunt',
      stage: 'clone',
      status: 'active',
      notes: input.notes ?? null,
      startedAt: occurredAt,
      rootedAt: null,
      flippedAt: null,
      harvestedAt: null,
      endedAt: null,
      createdAt: now,
      updatedAt: now,
    }));

    this.state.plants.push(...created);

    const parentEvent: PlantEvent = {
      id: genId('ev'),
      plantInstanceId: parent.id,
      eventType: 'clone_taken',
      occurredAt,
      feedPresetId: null,
      feedPresetSnapshot: null,
      fromZoneId: null,
      toZoneId: input.zoneId,
      fromStage: null,
      toStage: null,
      notes:
        input.notes ??
        `Took ${input.count} clone${input.count === 1 ? '' : 's'} (Gen ${childGeneration})`,
      createdAt: now,
    };
    this.state.events.push(parentEvent);
    this.persist();

    return {
      parentEvent,
      clones: created.map((c) => this.buildSummary(c)),
    };
  }

  async getPlantLineage(plantId: string): Promise<LineageTreeNode[]> {
    const plant = this.state.plants.find((p) => p.id === plantId);
    if (!plant) throw new RepositoryError(404, 'NOT_FOUND', 'Plant not found');
    const family = this.state.plants
      .filter((p) => p.phenotypeId === plant.phenotypeId)
      .map((p) => this.buildSummary(p));
    return buildLineageTree(family);
  }

  // --- QR Tags ---

  async listTags(): Promise<QrTagWithAssignment[]> {
    return [...this.state.tags]
      .sort((a, b) => a.tagCode.localeCompare(b.tagCode))
      .map((tag) => {
        const matching = this.state.tagAssignments.filter((a) => a.tagId === tag.id);
        const active = matching.find((a) => a.unassignedAt === null) ?? null;
        const plant = active
          ? this.state.plants.find((p) => p.id === active.plantInstanceId)
          : undefined;
        return {
          tag,
          activeAssignment: active,
          activePlant: plant ? this.buildSummary(plant) : null,
          historyCount: matching.length,
        };
      });
  }

  async batchCreateTags(input: BatchCreateTagsInput): Promise<QrTag[]> {
    const now = new Date().toISOString();
    const codes = Array.from({ length: input.count }, (_, idx) =>
      formatTagCode(input.prefix, input.startNumber + idx, input.padLength),
    );
    const existingSet = new Set(this.state.tags.map((t) => t.tagCode));

    for (const code of codes) {
      if (!existingSet.has(code)) {
        this.state.tags.push({
          id: genId('tag'),
          tagCode: code,
          label: null,
          createdAt: now,
        });
      }
    }
    this.persist();
    return this.state.tags
      .filter((t) => codes.includes(t.tagCode))
      .sort((a, b) => a.tagCode.localeCompare(b.tagCode));
  }

  async updateTag(id: string, input: UpdateQrTagInput): Promise<QrTag> {
    const tag = this.state.tags.find((t) => t.id === id);
    if (!tag) throw new RepositoryError(404, 'NOT_FOUND', 'QR tag not found');
    if (input.tagCode !== undefined) tag.tagCode = tagCodeSchema.parse(input.tagCode);
    if (input.label !== undefined) tag.label = input.label;
    this.persist();
    return { ...tag };
  }

  async deleteTag(id: string): Promise<void> {
    if (this.state.tagAssignments.some((a) => a.tagId === id && a.unassignedAt === null)) {
      throw new RepositoryError(409, 'TAG_CURRENTLY_ASSIGNED', 'Release the QR tag before deleting.');
    }
    this.state.tagAssignments = this.state.tagAssignments.filter((a) => a.tagId !== id);
    this.state.tags = this.state.tags.filter((t) => t.id !== id);
    this.persist();
  }

  async resolveTag(rawTagCode: string): Promise<TagResolution> {
    const tagCode = tagCodeSchema.parse(rawTagCode);
    let tag = this.state.tags.find((t) => t.tagCode === tagCode);
    if (!tag) {
      tag = {
        id: genId('tag'),
        tagCode,
        label: null,
        createdAt: new Date().toISOString(),
      };
      this.state.tags.push(tag);
      this.persist();
    }

    const history: TagAssignmentWithPlant[] = this.state.tagAssignments
      .filter((a) => a.tagId === tag.id)
      .sort((a, b) => Date.parse(b.assignedAt) - Date.parse(a.assignedAt))
      .map((a) => {
        const plant = this.state.plants.find((p) => p.id === a.plantInstanceId);
        return {
          ...a,
          plantDisplayName: plant?.displayName ?? 'Archived Plant',
          plantStatus: plant?.status ?? 'archived',
        };
      });

    const active = history.find((a) => a.unassignedAt === null) ?? null;
    const activePlant = active
      ? this.state.plants.find((p) => p.id === active.plantInstanceId)
      : undefined;

    return {
      tag,
      status: active && activePlant ? 'assigned' : 'unassigned',
      plant: activePlant ? this.buildSummary(activePlant) : null,
      activeAssignment: active
        ? {
            id: active.id,
            tagId: active.tagId,
            tagCode: active.tagCode,
            plantInstanceId: active.plantInstanceId,
            assignedAt: active.assignedAt,
            unassignedAt: active.unassignedAt,
          }
        : null,
      history,
    };
  }

  async assignTag(rawTagCode: string, input: AssignTagInput): Promise<TagResolution> {
    const tagCode = tagCodeSchema.parse(rawTagCode);
    const targetPlant = this.state.plants.find((p) => p.id === input.plantInstanceId);
    if (!targetPlant) throw new RepositoryError(404, 'NOT_FOUND', 'Target plant not found');

    const now = new Date().toISOString();
    let tag = this.state.tags.find((t) => t.tagCode === tagCode);
    if (!tag) {
      tag = { id: genId('tag'), tagCode, label: null, createdAt: now };
      this.state.tags.push(tag);
    }

    const active = this.state.tagAssignments.find(
      (a) => a.tagId === tag.id && a.unassignedAt === null,
    );

    if (active) {
      if (active.plantInstanceId === input.plantInstanceId) {
        return this.resolveTag(tagCode);
      }
      if (!input.forceReassign) {
        const owner = this.state.plants.find((p) => p.id === active.plantInstanceId);
        throw new RepositoryError(
          409,
          'TAG_ALREADY_ASSIGNED',
          `Tag ${tagCode} is currently assigned to ${owner?.displayName ?? 'another plant'}`,
          {
            currentPlantId: active.plantInstanceId,
            currentPlantName: owner?.displayName ?? 'Unknown Plant',
          },
        );
      }
      active.unassignedAt = now;
    }

    this.state.tagAssignments.push({
      id: genId('ta'),
      tagId: tag.id,
      tagCode: tag.tagCode,
      plantInstanceId: input.plantInstanceId,
      assignedAt: now,
      unassignedAt: null,
    });
    this.persist();

    return this.resolveTag(tagCode);
  }

  async releaseTag(rawTagCode: string): Promise<TagResolution> {
    const tagCode = tagCodeSchema.parse(rawTagCode);
    const tag = this.state.tags.find((t) => t.tagCode === tagCode);
    if (tag) {
      const now = new Date().toISOString();
      for (const a of this.state.tagAssignments) {
        if (a.tagId === tag.id && a.unassignedAt === null) {
          a.unassignedAt = now;
        }
      }
      this.persist();
    }
    return this.resolveTag(tagCode);
  }

  // --- Feed Presets ---

  async listFeedPresets(includeArchived = false): Promise<FeedPreset[]> {
    return this.state.feedPresets
      .filter((fp) => includeArchived || !fp.isArchived)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async createFeedPreset(input: CreateFeedPresetInput): Promise<FeedPreset> {
    const now = new Date().toISOString();
    const preset: FeedPreset = {
      id: genId('fp'),
      name: input.name,
      description: input.description ?? null,
      targetPh: input.targetPh ?? null,
      targetEc: input.targetEc ?? null,
      targetPpm: input.targetPpm ?? null,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };
    this.state.feedPresets.push(preset);
    this.persist();
    return preset;
  }

  async updateFeedPreset(id: string, input: UpdateFeedPresetInput): Promise<FeedPreset> {
    const preset = this.state.feedPresets.find((fp) => fp.id === id);
    if (!preset) throw new RepositoryError(404, 'NOT_FOUND', 'Feed preset not found');
    Object.assign(preset, input, { updatedAt: new Date().toISOString() });
    this.persist();
    return { ...preset };
  }

  async archiveFeedPreset(id: string): Promise<FeedPreset> {
    return this.updateFeedPreset(id, { isArchived: true });
  }

  // --- Events ---

  async listPlantEvents(plantId: string): Promise<PlantEvent[]> {
    return this.state.events
      .filter((e) => e.plantInstanceId === plantId)
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  }

  async createPlantEvent(input: CreatePlantEventInput): Promise<PlantEvent> {
    const plant = this.state.plants.find((p) => p.id === input.plantInstanceId);
    if (!plant) throw new RepositoryError(404, 'NOT_FOUND', 'Plant not found');

    const now = new Date().toISOString();
    const occurredAt = input.occurredAt ?? now;
    const preset = input.feedPresetId
      ? this.state.feedPresets.find((fp) => fp.id === input.feedPresetId)
      : undefined;

    const event: PlantEvent = {
      id: genId('ev'),
      plantInstanceId: plant.id,
      eventType: input.eventType,
      occurredAt,
      feedPresetId: preset?.id ?? null,
      feedPresetSnapshot: preset
        ? {
            id: preset.id,
            name: preset.name,
            description: preset.description,
            targetPh: preset.targetPh,
            targetEc: preset.targetEc,
            targetPpm: preset.targetPpm,
          }
        : null,
      fromZoneId: input.eventType === 'move_zone' ? plant.zoneId : null,
      toZoneId: input.eventType === 'move_zone' ? (input.toZoneId ?? null) : null,
      fromStage: input.eventType === 'stage_change' ? plant.stage : null,
      toStage: input.eventType === 'stage_change' ? (input.toStage ?? null) : null,
      notes: input.notes ?? null,
      createdAt: now,
    };

    if (input.eventType === 'move_zone' && input.toZoneId) {
      plant.zoneId = input.toZoneId;
      plant.updatedAt = now;
    }

    if (input.eventType === 'stage_change' && input.toStage) {
      const milestones = deriveStageMilestones(plant, input.toStage, occurredAt);
      Object.assign(plant, milestones, { stage: input.toStage, updatedAt: now });
    }

    this.state.events.push(event);
    this.persist();
    return event;
  }

  async updatePlantEvent(eventId: string, input: UpdatePlantEventInput): Promise<PlantEvent> {
    const ev = this.state.events.find((e) => e.id === eventId);
    if (!ev) throw new RepositoryError(404, 'NOT_FOUND', 'Event not found');
    if (input.notes !== undefined) ev.notes = input.notes;
    if (input.occurredAt !== undefined) ev.occurredAt = input.occurredAt;
    this.persist();
    return { ...ev };
  }

  async deletePlantEvent(eventId: string): Promise<void> {
    const idx = this.state.events.findIndex((e) => e.id === eventId);
    if (idx === -1) throw new RepositoryError(404, 'NOT_FOUND', 'Event not found');
    this.state.events.splice(idx, 1);
    this.persist();
  }

  async createZoneBatchEvent(input: ZoneBatchEventInput): Promise<PlantEvent[]> {
    const now = new Date().toISOString();
    const occurredAt = input.occurredAt ?? now;
    const preset = input.feedPresetId
      ? this.state.feedPresets.find((fp) => fp.id === input.feedPresetId)
      : undefined;

    const uniqueIds = Array.from(new Set(input.plantInstanceIds));
    const matchingPlants = this.state.plants.filter(
      (p) => p.zoneId === input.zoneId && uniqueIds.includes(p.id),
    );
    if (matchingPlants.length === 0) {
      throw new RepositoryError(400, 'NO_MATCHING_PLANTS', 'No selected plants belong to this zone');
    }

    const created: PlantEvent[] = matchingPlants.map((p) => ({
      id: genId('ev'),
      plantInstanceId: p.id,
      eventType: input.eventType,
      occurredAt,
      feedPresetId: preset?.id ?? null,
      feedPresetSnapshot: preset
        ? {
            id: preset.id,
            name: preset.name,
            description: preset.description,
            targetPh: preset.targetPh,
            targetEc: preset.targetEc,
            targetPpm: preset.targetPpm,
          }
        : null,
      fromZoneId: null,
      toZoneId: null,
      fromStage: null,
      toStage: null,
      notes: input.notes ?? null,
      createdAt: now,
    }));

    this.state.events.push(...created);
    this.persist();
    return created;
  }

  // --- Evaluations & Photos ---

  async getPlantEvaluation(plantId: string): Promise<PhenoEvaluation | null> {
    return this.state.evaluations.find((e) => e.plantInstanceId === plantId) ?? null;
  }

  async upsertPlantEvaluation(
    plantId: string,
    input: UpsertPhenoEvaluationInput,
  ): Promise<PhenoEvaluation> {
    const now = new Date().toISOString();
    const existing = this.state.evaluations.find((e) => e.plantInstanceId === plantId);
    if (existing) {
      Object.assign(existing, input, { updatedAt: now });
      this.persist();
      return { ...existing };
    }

    const created: PhenoEvaluation = {
      id: genId('eval'),
      plantInstanceId: plantId,
      rootingSpeed: input.rootingSpeed ?? null,
      vigor: input.vigor ?? null,
      structureStretch: input.structureStretch ?? null,
      pestMoldResistance: input.pestMoldResistance ?? null,
      dryYieldGrams: input.dryYieldGrams ?? null,
      trichomesBagAppeal: input.trichomesBagAppeal ?? null,
      aromaScore: input.aromaScore ?? null,
      aromaTags: input.aromaTags ?? [],
      smokeEffect: input.smokeEffect ?? null,
      notes: input.notes ?? null,
      evaluatedAt: now,
      updatedAt: now,
    };
    this.state.evaluations.push(created);
    this.persist();
    return created;
  }

  async deletePlantEvaluation(plantId: string): Promise<void> {
    this.state.evaluations = this.state.evaluations.filter((e) => e.plantInstanceId !== plantId);
    this.persist();
  }

  async listPlantPhotos(plantId: string): Promise<PlantPhoto[]> {
    return this.state.photos
      .filter((p) => p.plantInstanceId === plantId)
      .sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt));
  }

  async uploadPlantPhoto(payload: UploadPhotoPayload): Promise<PlantPhoto> {
    const now = new Date().toISOString();
    const dataUrl = await blobToDataUrl(payload.file);
    const mime =
      payload.file.type === 'image/png' || payload.file.type === 'image/jpeg'
        ? payload.file.type
        : 'image/webp';

    const photo: PlantPhoto = {
      id: genId('phimg'),
      plantInstanceId: payload.metadata.plantInstanceId,
      plantEventId: payload.metadata.plantEventId ?? null,
      caption: payload.metadata.caption ?? null,
      mimeType: mime,
      width: payload.metadata.width ?? null,
      height: payload.metadata.height ?? null,
      sizeBytes: payload.file.size,
      url: dataUrl,
      capturedAt: payload.metadata.capturedAt ?? now,
      createdAt: now,
    };

    this.state.photos.push(photo);
    this.persist();
    return photo;
  }

  async updatePlantPhoto(photoId: string, input: UpdatePlantPhotoInput): Promise<PlantPhoto> {
    const photo = this.state.photos.find((p) => p.id === photoId);
    if (!photo) throw new RepositoryError(404, 'NOT_FOUND', 'Photo not found');
    photo.caption = input.caption;
    this.persist();
    return { ...photo };
  }

  async deletePlantPhoto(photoId: string): Promise<void> {
    this.state.photos = this.state.photos.filter((p) => p.id !== photoId);
    this.persist();
  }
}
