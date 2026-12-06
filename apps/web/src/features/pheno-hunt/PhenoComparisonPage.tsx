import { useQuery } from '@tanstack/react-query';
import { Award } from 'lucide-react';
import { useRepository } from '../../data/RepositoryContext';
import { Badge, Card, verdictTone } from '../../components/ui/primitives';

export function PhenoComparisonPage() {
  const { repository, mode } = useRepository();

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['phenoComparison', mode],
    queryFn: () => repository.getPhenotypeComparison(),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-fg">Phenotype Comparison</h1>
        <p className="text-xs text-fg-muted">
          Rolled-up performance across seed plants and descendant clones (full interactive scorecard
          &amp; photo comparison lands in Slice 4)
        </p>
      </div>

      {isLoading ? (
        <Card className="h-32 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {rows.map((row) => (
            <Card key={row.phenotype.id} className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-fg-muted">{row.cultivar.name}</div>
                  <div className="font-mono text-lg font-bold text-fg">{row.phenotype.code}</div>
                </div>
                <Badge tone={verdictTone(row.phenotype.verdict)}>
                  <Award className="h-3 w-3" />
                  {row.phenotype.verdict}
                </Badge>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-xl bg-bg p-2">
                  <div className="text-fg-muted">Overall</div>
                  <div className="font-bold text-emerald-300">
                    {row.avgOverallScore != null ? `${row.avgOverallScore} / 5` : '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-bg p-2">
                  <div className="text-fg-muted">Dry Yield</div>
                  <div className="font-bold">
                    {row.avgDryYieldGrams != null ? `${row.avgDryYieldGrams}g` : '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-bg p-2">
                  <div className="text-fg-muted">Flower</div>
                  <div className="font-bold">
                    {row.avgFloweringDays != null ? `${row.avgFloweringDays}d` : '—'}
                  </div>
                </div>
              </div>
              {row.aromaTags.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {row.aromaTags.map((t) => (
                    <Badge key={t} tone="neutral">
                      {t}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
