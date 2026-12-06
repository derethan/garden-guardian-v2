import type {
  Cultivar,
  FeedPreset,
  GrowRun,
  PhenoEvaluation,
  Phenotype,
  PlantEvent,
  PlantInstance,
  PlantPhoto,
  QrTag,
  Space,
  TagAssignment,
  Zone,
} from '@gg/shared';

export type DemoDatasetKey = 'cannabis' | 'botanical';

export interface DemoStoreState {
  spaces: Space[];
  zones: Zone[];
  growRuns: GrowRun[];
  cultivars: Cultivar[];
  phenotypes: Phenotype[];
  plants: PlantInstance[];
  tags: QrTag[];
  tagAssignments: TagAssignment[];
  feedPresets: FeedPreset[];
  events: PlantEvent[];
  evaluations: PhenoEvaluation[];
  photos: PlantPhoto[];
}
