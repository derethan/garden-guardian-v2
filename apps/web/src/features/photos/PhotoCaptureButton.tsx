import { useRef, useState, type ChangeEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useRepository } from '../../data/RepositoryContext';
import { processPhotoForUpload } from '../../lib/imageProcessor';
import { Button, type ButtonProps } from '../../components/ui/primitives';

interface PhotoCaptureButtonProps {
  plantInstanceId: string;
  caption?: string;
  label?: string;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  className?: string;
  onUploaded?: () => void;
}

export function PhotoCaptureButton({
  plantInstanceId,
  caption,
  label = 'Photo',
  variant = 'secondary',
  size = 'md',
  className,
  onUploaded,
}: PhotoCaptureButtonProps) {
  const { repository } = useRepository();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      setProcessing(true);
      try {
        const processed = await processPhotoForUpload(file);
        return await repository.uploadPlantPhoto({
          file: processed.blob,
          filename: processed.filename,
          metadata: {
            plantInstanceId,
            caption: caption?.trim() || null,
            width: processed.width,
            height: processed.height,
          },
        });
      } finally {
        setProcessing(false);
        if (inputRef.current) {
          inputRef.current.value = '';
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['photos', plantInstanceId] });
      queryClient.invalidateQueries({ queryKey: ['events', plantInstanceId] });
      queryClient.invalidateQueries({ queryKey: ['phenoComparison'] });
      toast.success('Photo saved (resized & EXIF stripped)');
      onUploaded?.();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Photo upload failed');
    },
  });

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    // Do NOT clear e.target.value synchronously here: on Android Chrome,
    // clearing the input before reading can invalidate the temporary camera file handle.
    uploadMutation.mutate(file);
  }

  const busy = processing || uploadMutation.isPending;

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleChange}
        className="hidden"
      />
      <Button
        variant={variant}
        size={size}
        className={className}
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4 text-brand-text" />}
        {busy ? 'Saving…' : label}
      </Button>
    </>
  );
}
