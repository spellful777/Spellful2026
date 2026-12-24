import { useRef, useState } from 'react';
import { Camera, LoaderCircle } from 'lucide-react';
import { uploadedMediaUrl } from '@/lib/native-api';
import { AVATAR_ACCEPT, AVATAR_UPLOAD_HINT, uploadProfileAvatar } from '@/lib/avatar-upload';

interface AvatarUploadProps {
  image: string;
  name: string;
  onUploaded: (url: string) => void;
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
  accent?: string;
}

/** One photo picker for Account, Edit Profile and Profile Studio. */
export default function AvatarUpload({
  image, name, onUploaded,
  onBusyChange, disabled = false, accent = 'hsl(var(--primary))',
}: AvatarUploadProps) {
  const input = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const busy = uploading || disabled;

  function choosePhoto() {
    if (!busy) input.current?.click();
  }

  async function upload(file: File | undefined) {
    if (!file || busy || inFlight.current) return;
    inFlight.current = true;
    setError('');
    setSaved(false);
    setUploading(true);
    onBusyChange?.(true);
    try {
      const url = await uploadProfileAvatar(file);
      onUploaded(url);
      setSaved(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Your photo could not be saved. Please try again.');
    } finally {
      inFlight.current = false;
      setUploading(false);
      onBusyChange?.(false);
    }
  }

  return (
    <div className="space-y-3" aria-busy={uploading}>
      <div className="flex items-start gap-4">
        <div className="relative shrink-0 mb-2 mr-1">
          <div className="h-20 w-20 overflow-hidden rounded-full bg-muted" style={{ boxShadow: `0 0 0 2px ${accent}` }}>
            <img src={uploadedMediaUrl(image)} alt={`${name}'s profile photo`} className="h-full w-full object-cover" />
          </div>
          <button
            type="button"
            onClick={choosePhoto}
            disabled={busy}
            aria-label="Choose a new profile photo"
            className="absolute -bottom-2 -right-2 flex h-11 w-11 items-center justify-center rounded-full border-2 border-card transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            style={{ background: accent, color: 'hsl(var(--primary-foreground))' }}
          >
            {uploading ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Camera className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm font-medium text-foreground">Your profile photo</p>
          <button
            type="button"
            data-avatar-upload
            onClick={choosePhoto}
            disabled={busy}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            style={{ background: accent, color: 'hsl(var(--primary-foreground))' }}
          >
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            {uploading ? 'Uploading photo…' : 'Upload photo'}
          </button>
          <p className="text-sm leading-relaxed text-muted-foreground">Choose a photo from your device. {AVATAR_UPLOAD_HINT}</p>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept={AVATAR_ACCEPT}
        aria-label="Select a profile photo from your device"
        className="hidden"
        disabled={busy}
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          // Reset immediately so choosing the same photo retries after any error.
          event.currentTarget.value = '';
          void upload(file);
        }}
      />
      {error && <p role="alert" className="text-sm leading-relaxed text-destructive">{error}</p>}
      {saved && !error && <p role="status" className="text-sm text-primary">Profile photo saved.</p>}
    </div>
  );
}
