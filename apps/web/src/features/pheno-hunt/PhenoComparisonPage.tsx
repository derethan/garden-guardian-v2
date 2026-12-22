import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Image as ImageIcon, Sprout, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import { PHENO_VERDICTS, type PhenoVerdict } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { Badge, Button, Card, EmptyState, Select, verdictTone } from '../../components/ui/primitives';

type SortKey = 'overall' | 'yield' | 'flower' | 'code';

export function PhenoComparisonPage() {
  const { repository, mode } = useRepository();
  const queryClient = useQueryClient();

  const [cultivarId, setCultivarId] = useState('');
  const [runId, setRunId] = useState('');
  const [verdictFilter, setVerdictFilter] = useState<PhenoVerdict | ''>('');
  const [sortBy, setSortBy] = useState<SortKey>('overall');
  const [cullReleasePrompt, setCullReleasePrompt] = useState<{
    phenotypeCode: string;
    tagCodes: string[];
  } | null>(null);

  const { data: cultivars = [] } = useQuery({
    queryKey: ['cultivars', mode],
    queryFn: () => repository.listCultivars(),
  });
  const { data: runs = [] } = useQuery({
    queryKey: ['growRuns', mode],
    queryFn: () => repository.listGrowRuns(),
  });
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['phenoComparison', { cultivarId, runId, verdictFilter }, mode],
    queryFn: () =>
      repository.getPhenotypeComparison({
        cultivarId: cultivarId || undefined,
        runId: runId || undefined,
        verdict: verdictFilter || undefined,
      }),
  });

  const verdictMutation = useMutation({
    mutationFn: async ({
      phenotypeId,
      phenotypeCode,
      verdict,
    }: {
      phenotypeId: string;
      phenotypeCode: string;
      verdict: PhenoVerdict;
    }) => {
      await repository.updatePhenotype(phenotypeId, { verdict });
      if (verdict === 'cull') {
        const plants = await repository.listPlants({ phenotypeId });
        const boundTags = plants
          .map((p) => p.activeTagCode)
          .filter((code): code is string => Boolean(code));
        return { phenotypeCode, verdict, boundTags };
      }
      return { phenotypeCode, verdict, boundTags: [] as string[] };
    },
    onSuccess: ({ phenotypeCode, verdict, boundTags }) => {
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      toast.success(`${phenotypeCode} marked as ${verdict}`);
      if (verdict === 'cull' && boundTags.length > 0) {
        setCullReleasePrompt({ phenotypeCode, tagCodes: boundTags });
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to update verdict'),
  });

  const releaseAllMutation = useMutation({
    mutationFn: async (tagCodes: string[]) => {
      for (const code of tagCodes) {
        await repository.releaseTag(code);
      }
    },
    onSuccess: (_res, tagCodes) => {
      setCullReleasePrompt(null);
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      queryClient.invalidateQueries({ queryKey: ['plants'] });
      toast.success(`Released ${tagCodes.length} QR tag${tagCodes.length === 1 ? '' : 's'} for reuse`);
    },
  });

  const sorted = [...rows].sort((a, b) => {
    if (sortBy === 'overall') {
      return (b.avgOverallScore ?? -1) - (a.avgOverallScore ?? -1);
    }
    if (sortBy === 'yield') {
      return (b.avgDryYieldGrams ?? -1) - (a.avgDryYieldGrams ?? -1);
    }
    if (sortBy === 'flower') {
      return (a.avgFloweringDays ?? 999) - (b.avgFloweringDays ?? 999);
    }
    return a.phenotype.code.localeCompare(b.phenotype.code);
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-fg">Phenotype Comparison Board</h1>
        <p className="text-xs text-fg-muted">
          Side-by-side scorecard rolled up across seed plants and all descendant clones
        </p>
      </div>

      {/* Filter & Sort Controls */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Select value={cultivarId} onChange={(e) => setCultivarId(e.target.value)}>
          <option value="">All Cultivars</option>
          {cultivars.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>

        <Select value={runId} onChange={(e) => setRunId(e.target.value)}>
          <option value="">All Grow Runs</option>
          {runs.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>

        <Select
          value={verdictFilter}
          onChange={(e) => setVerdictFilter(e.target.value as PhenoVerdict | '')}
        >
          <option value="">All Verdicts</option>
          {PHENO_VERDICTS.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </Select>

        <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)}>
          <option value="overall">Sort: Overall Score</option>
          <option value="yield">Sort: Dry Yield (g)</option>
          <option value="flower">Sort: Fastest Flower</option>
          <option value="code">Sort: Pheno Code</option>
        </Select>
      </div>

      {/* Cull QR Tag Release Prompt */}
      {cullReleasePrompt ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-amber-200 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/30 text-xs">
          <span className="text-amber-900 dark:text-amber-200">
            <strong>{cullReleasePrompt.phenotypeCode}</strong> has{' '}
            {cullReleasePrompt.tagCodes.length} active QR stake
            {cullReleasePrompt.tagCodes.length === 1 ? '' : 's'} (
            <span className="font-mono">{cullReleasePrompt.tagCodes.join(', ')}</span>). Release them
            for reuse?
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={releaseAllMutation.isPending}
              onClick={() => releaseAllMutation.mutate(cullReleasePrompt.tagCodes)}
            >
              <Unlink className="h-3.5 w-3.5" />
              Release Tags
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCullReleasePrompt(null)}>
              Keep
            </Button>
          </div>
        </Card>
      ) : null}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {[1, 2].map((i) => (
            <Card key={i} className="h-60 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {sorted.map((row) => (
            <Card key={row.phenotype.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                {/* Header + Thumbnail */}
                <div className="flex items-start gap-3">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-bg">
                    {row.thumbnailUrl ? (
                      <img
                        src={row.thumbnailUrl}
                        alt={row.phenotype.code}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="h-6 w-6 text-fg-muted/40" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs text-fg-muted">{row.cultivar.name}</div>
                        <div className="font-mono text-lg font-bold text-fg">
                          {row.phenotype.code}
                        </div>
                      </div>
                      <Badge tone={verdictTone(row.phenotype.verdict)}>
                        <Award className="h-3 w-3" />
                        {row.phenotype.verdict}
                      </Badge>
                    </div>
                    <div className="mt-1 text-[11px] text-fg-muted">
                      {row.instanceCount} plant{row.instanceCount === 1 ? '' : 's'} (
                      {row.activeCount} active · {row.harvestedCount} harvested)
                    </div>
                  </div>
                </div>

                {/* Primary KPI Strip */}
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-bg p-2">
                    <div className="text-[10px] text-fg-muted">Overall</div>
                    <div className="mt-0.5 text-sm font-bold text-brand-text">
                      {row.avgOverallScore != null ? `${row.avgOverallScore}` : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-bg p-2">
                    <div className="text-[10px] text-fg-muted">Avg Yield</div>
                    <div className="mt-0.5 text-sm font-bold text-fg">
                      {row.avgDryYieldGrams != null ? `${row.avgDryYieldGrams}g` : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-bg p-2">
                    <div className="text-[10px] text-fg-muted">Flower</div>
                    <div className="mt-0.5 text-sm font-bold text-fg">
                      {row.avgFloweringDays != null ? `${row.avgFloweringDays}d` : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-bg p-2">
                    <div className="text-[10px] text-fg-muted">Rooting</div>
                    <div className="mt-0.5 text-sm font-bold text-fg">
                      {row.avgDaysToRoot != null ? `${row.avgDaysToRoot}d` : '—'}
                    </div>
                  </div>
                </div>

                {/* Trait Breakdown */}
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  <ScoreStat label="Rooting Speed" value={row.avgRootingSpeed} />
                  <ScoreStat label="Vigor" value={row.avgVigor} />
                  <ScoreStat label="Structure" value={row.avgStructureStretch} />
                  <ScoreStat label="Resistance" value={row.avgPestMoldResistance} />
                  <ScoreStat label="Trichomes / Bag" value={row.avgTrichomesBagAppeal} />
                  <ScoreStat label="Aroma / Terps" value={row.avgAromaScore} />
                  <ScoreStat label="Smoke / Effect" value={row.avgSmokeEffect} />
                </div>

                {row.aromaTags.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {row.aromaTags.map((tag) => (
                      <Badge key={tag} tone="neutral">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                ) : null}

                {row.phenotype.notes ? (
                  <p className="text-xs text-fg-muted">{row.phenotype.notes}</p>
                ) : null}
              </div>

              {/* 1-Tap Verdict Switcher */}
              <div className="space-y-2 border-t border-border-subtle pt-3">
                <div className="grid grid-cols-4 gap-1.5">
                  {PHENO_VERDICTS.map((v) => (
                    <Button
                      key={v}
                      size="sm"
                      variant={row.phenotype.verdict === v ? 'primary' : 'secondary'}
                      className="min-h-8 px-2 text-[11px] capitalize"
                      disabled={verdictMutation.isPending}
                      onClick={() =>
                        verdictMutation.mutate({
                          phenotypeId: row.phenotype.id,
                          phenotypeCode: row.phenotype.code,
                          verdict: v,
                        })
                      }
                    >
                      {v}
                    </Button>
                  ))}
                </div>
                <div className="flex justify-end">
                  <Link
                    to={`/plants`}
                    className="text-[11px] font-medium text-brand-text hover:underline"
                  >
                    View {row.phenotype.code} instances →
                  </Link>
                </div>
              </div>
            </Card>
          ))}

          {sorted.length === 0 ? (
            <EmptyState
              className="col-span-full"
              icon={<Sprout className="h-6 w-6" />}
              title="No phenotypes to compare"
              description="Try adjusting your cultivar, run, or verdict filters—or score your active plants under Evaluation."
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function ScoreStat({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex items-center justify-between border-b border-border-subtle/40 py-1">
      <span className="text-fg-muted">{label}</span>
      <span className="font-mono font-semibold text-fg">
        {value != null ? `${value.toFixed(1)}/5` : '—'}
      </span>
    </div>
  );
}
