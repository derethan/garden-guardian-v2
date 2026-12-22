import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { PlantPhoto } from '@gg/shared';
import { useRepository } from '../../data/RepositoryContext';
import { formatRelativeTime } from '../../lib/cn';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { Button, EmptyState, Input } from '../../components/ui/primitives';

interface PhotoGalleryProps {
  plantInstanceId: string;
  photos: PlantPhoto[];
}

export function PhotoGallery({ plantInstanceId, photos }: PhotoGalleryProps) {
  const { repository } = useRepository();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<PlantPhoto | null>(null);
  const [captionDraft, setCaptionDraft] = useState('');

  const updateCaptionMutation = useMutation({
    mutationFn: ({ id, caption }: { id: string; caption: string | null }) =>
      repository.updatePlantPhoto(id, { caption }),
    onSuccess: (updated) => {
      setSelected(updated);
      queryClient.invalidateQueries({ queryKey: ['photos', plantInstanceId] });
      toast.success('Photo caption updated');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Caption update failed'),
  });

  const deleteMutation = useMutation({
    mutationFn: (photoId: string) => repository.deletePlantPhoto(photoId),
    onSuccess: () => {
      setSelected(null);
      queryClient.invalidateQueries({ queryKey: ['photos', plantInstanceId] });
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      toast.success('Photo deleted');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to delete photo'),
  });

  if (photos.length === 0) {
    return (
      <EmptyState
        compact
        className="border-dashed bg-bg/40 shadow-none dark:shadow-none"
        icon={<Camera className="h-5 w-5" />}
        title="No photos captured yet"
        description="Tap Snap / Upload above to add progress or trichome photos. EXIF/GPS metadata is stripped automatically."
      />
    );
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {photos.map((photo) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => {
              setSelected(photo);
              setCaptionDraft(photo.caption ?? '');
            }}
            className="group relative aspect-square overflow-hidden rounded-xl border border-border-subtle bg-bg cursor-pointer"
          >
            <img
              src={photo.url}
              alt={photo.caption ?? 'Plant photo'}
              loading="lazy"
              className="h-full w-full object-cover transition group-hover:scale-105"
            />
            <span className="absolute right-1 bottom-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
              {formatRelativeTime(photo.capturedAt)}
            </span>
          </button>
        ))}
      </div>

      <ModalDialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.caption || 'Plant Photo'}
        subtitle={
          selected
            ? `${new Date(selected.capturedAt).toLocaleString()} · ${Math.round(
                selected.sizeBytes / 1024,
              )} KB`
            : undefined
        }
        variant="center"
      >
        {selected ? (
          <div className="space-y-3">
            <img
              src={selected.url}
              alt={selected.caption ?? 'Plant photo'}
              className="max-h-[65dvh] w-full rounded-xl object-contain bg-bg"
            />
            <div className="flex gap-2">
              <Input
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                placeholder="Add or edit photo caption..."
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={updateCaptionMutation.isPending}
                onClick={() =>
                  updateCaptionMutation.mutate({
                    id: selected.id,
                    caption: captionDraft.trim() || null,
                  })
                }
              >
                <Save className="h-3.5 w-3.5" />
                Save
              </Button>
            </div>
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="danger"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(selected.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Photo
              </Button>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </>
  );
}
