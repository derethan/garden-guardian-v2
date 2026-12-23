import { Link } from 'react-router-dom';
import { Crown, GitBranch, QrCode } from 'lucide-react';
import type { LineageTreeNode } from '@gg/shared';
import {
  Badge,
  EmptyState,
  getGenerationVisuals,
  roleTone,
  stageTone,
} from '../../components/ui/primitives';
import { cn } from '../../lib/cn';

interface LineageTreeViewProps {
  nodes: LineageTreeNode[];
  currentPlantId: string;
}

function LineageNodeCard({
  node,
  currentPlantId,
  depth,
}: {
  node: LineageTreeNode;
  currentPlantId: string;
  depth: number;
}) {
  const { plant, children } = node;
  const isCurrent = plant.id === currentPlantId;
  const genVisuals = getGenerationVisuals(plant.generation);

  return (
    <div
      className={
        depth > 0
          ? cn('ml-4 border-l-2 pl-3 sm:ml-6 sm:pl-4', genVisuals.railBorderClass)
          : ''
      }
    >
      <Link
        to={`/plants/${plant.id}`}
        className={cn(
          'mb-2 block rounded-xl border p-3 transition',
          genVisuals.cardAccentClass,
          isCurrent
            ? 'border-brand bg-brand-subtle'
            : 'border-border-subtle bg-bg hover:border-brand-border',
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={genVisuals.badgeTone}>{genVisuals.label}</Badge>
              <Badge tone={stageTone(plant.stage)}>{plant.stage}</Badge>
              <Badge tone={roleTone(plant.role)}>
                {plant.role === 'mother' ? <Crown className="h-3 w-3" /> : null}
                {plant.role}
              </Badge>
              {plant.status !== 'active' ? (
                <Badge tone={plant.status === 'culled' ? 'rose' : 'neutral'}>
                  {plant.status}
                </Badge>
              ) : null}
              {isCurrent ? <Badge tone="emerald">Current</Badge> : null}
            </div>
            <div className={cn('mt-1 text-fg', genVisuals.cardTitleClass)}>
              {plant.displayName}
            </div>
            <div className="text-xs text-fg-muted">
              {plant.zoneName}
              {plant.runName ? ` · ${plant.runName}` : ''} · {plant.originType}
            </div>
          </div>

          {plant.activeTagCode ? (
            <Badge tone="emerald" className="font-mono">
              <QrCode className="h-3 w-3" />
              {plant.activeTagCode}
            </Badge>
          ) : null}
        </div>
      </Link>

      {children.length > 0 ? (
        <div className="space-y-1">
          {children.map((child) => (
            <LineageNodeCard
              key={child.plant.id}
              node={child}
              currentPlantId={currentPlantId}
              depth={depth + 1}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function LineageTreeView({ nodes, currentPlantId }: LineageTreeViewProps) {
  if (nodes.length === 0) {
    return (
      <EmptyState
        compact
        className="border-dashed bg-bg/40 shadow-none dark:shadow-none"
        icon={<GitBranch className="h-5 w-5" />}
        title="No lineage tree recorded yet"
        description="Clones taken from this plant will branch out here across generations."
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs text-fg-muted">
        <GitBranch className="h-4 w-4 text-brand-text" />
        <span>Multi-generation seed &amp; clone ancestry tree</span>
      </div>
      {nodes.map((root) => (
        <LineageNodeCard key={root.plant.id} node={root} currentPlantId={currentPlantId} depth={0} />
      ))}
    </div>
  );
}
