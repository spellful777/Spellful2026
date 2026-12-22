import { CheckCircle2 } from 'lucide-react';

type ProfileSaveFeedbackProps = {
  saved: boolean;
  error?: string;
  successMessage?: string;
};

export default function ProfileSaveFeedback({
  saved,
  error,
  successMessage = 'Profile changes saved.',
}: ProfileSaveFeedbackProps) {
  return (
    <div className="w-full">
      <div role="status" aria-live="polite" aria-atomic="true">
        {saved && !error && (
          <p className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-foreground">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <span>{successMessage}</span>
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
