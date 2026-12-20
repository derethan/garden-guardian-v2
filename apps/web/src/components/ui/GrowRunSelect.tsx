import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import type { GrowRun } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { Button, Input, Select } from './primitives';

interface GrowRunSelectProps {
  runs: GrowRun[];
  value: string;
  onChange: (nextRunId: string) => void;
  emptyLabel?: string;
}

export function GrowRunSelect({
  runs,
  value,
  onChange,
  emptyLabel = 'None (Unassigned)',
}: GrowRunSelectProps) {
  const { repository } = useRepository();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | undefined>();

  const createRunMutation = useMutation({
    mutationFn: () =>
      repository.createGrowRun({
        name: newName.trim(),
        status: 'active',
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['growRuns'] });
      onChange(created.id);
      setNewName('');
      setError(undefined);
      setCreating(false);
      toast.success(`Created grow run "${created.name}"`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create run'),
  });

  function handleCreate() {
    if (!newName.trim()) {
      setError('Enter a run name (e.g. Winter 2026 Clone Run).');
      return;
    }
    setError(undefined);
    createRunMutation.mutate();
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Select value={value} onChange={(e) => onChange(e.target.value)} className="flex-1">
          <option value="">{emptyLabel}</option>
          {runs.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
              {r.status === 'completed' ? ' (Completed)' : ''}
            </option>
          ))}
        </Select>
        <Button
          size="sm"
          variant="secondary"
          className="shrink-0"
          onClick={() => {
            setCreating((v) => !v);
            setError(undefined);
          }}
        >
          {creating ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span>{creating ? 'Cancel' : 'New Run'}</span>
        </Button>
      </div>

      {creating ? (
        <div className="space-y-1.5 rounded-xl border border-brand-border bg-bg p-2.5">
          <div className="flex gap-2">
            <Input
              error={Boolean(error)}
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setError(undefined);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCreate();
                }
              }}
              placeholder="e.g., Winter 2026 Clone Run"
            />
            <Button
              size="sm"
              className="shrink-0"
              disabled={createRunMutation.isPending}
              onClick={handleCreate}
            >
              {createRunMutation.isPending ? 'Adding…' : 'Add'}
            </Button>
          </div>
          {error ? <p className="text-xs text-rose-700 dark:text-rose-300">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
