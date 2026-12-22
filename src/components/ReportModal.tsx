import { OWL_NAME } from '@/lib/owl-identity';
import { useId, useRef, useState, type RefObject } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/auth/auth-client';

interface Props {
  targetType: 'post' | 'reply' | 'profile';
  targetId: number | string;
  onClose: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
  open?: boolean;
}

const REASONS = [
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'threats', label: 'Threats of harm' },
  { value: 'child_safety', label: 'Child safety concern' },
  { value: 'hate_speech', label: 'Hate speech or discrimination' },
  { value: 'spam', label: 'Spam or repetitive content' },
  { value: 'scams', label: 'Scam or predatory behaviour' },
  { value: 'misinformation', label: 'Harmful misinformation' },
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'other', label: 'Privacy violation or other' },
];

export function ReportModal(props: Props) {
  if (props.open === false) return null;
  return <ReportForm key={props.targetType + ':' + props.targetId} {...props}/>;
}

function ReportForm({ targetType, targetId, onClose, returnFocus }: Props) {
  const { session, isPending } = useSession();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [error, setError] = useState('');
  const detailsId = useId();
  const firstChoice = useRef<HTMLInputElement>(null);
  const [opener] = useState(() => typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
    ? document.activeElement : null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/community/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ targetType, targetId, reason, details }),
      });
      const result = await res.json().catch(() => null);
      if (res.status === 409 && result?.error === 'Already reported') {
        setReceipt('This report is already in the moderation queue.');
      } else if (res.ok && result?.ok === true && result.caseId) {
        setReceipt('Report submitted');
      } else {
        setError(result?.error || 'Couldn’t confirm this report. Try again.');
      }
    } catch {
      setError('Couldn’t confirm this report. Check your connection and try again.');
    } finally { setSubmitting(false); }
  }

  return <Dialog open onOpenChange={next => { if (!next && !submitting) onClose(); }}>
    <DialogContent className="max-h-[88dvh] w-[92vw] max-w-md overflow-y-auto rounded-2xl bg-card py-5"
      onOpenAutoFocus={event => {
        if (firstChoice.current) { event.preventDefault(); firstChoice.current.focus(); }
      }}
      onCloseAutoFocus={event => {
        const trigger = returnFocus?.current ?? opener;
        if (trigger?.isConnected && trigger !== document.body) {
          event.preventDefault();
          trigger.focus({ preventScroll: true });
        }
      }}>
      <DialogTitle className="pr-8">Report {targetType}</DialogTitle>
      <DialogDescription>{OWL_NAME} sends reports privately to the moderation team.</DialogDescription>
      {!session ? isPending ? <p role="status">Checking sign-in…</p> :
        <a className="min-h-11 text-primary underline"
          href={'/login?redirect=' + encodeURIComponent(window.location.pathname + window.location.search + window.location.hash)}>
          Sign in to report this {targetType}
        </a> : receipt ? <>
        <p role="status" aria-live="polite">{receipt}</p>
        <Button autoFocus type="button" onClick={onClose}>Done</Button>
      </> : <form onSubmit={handleSubmit} className="grid gap-3" aria-busy={submitting}>
        <fieldset disabled={submitting}>
          <legend className="mb-1 font-semibold">What happened?</legend>
          {REASONS.map((r, index) => <label key={r.value} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
            <input type="radio" ref={index === 0 ? firstChoice : undefined} name={detailsId + '-reason'}
              value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="accent-primary"/>
            {r.label}
          </label>)}
        </fieldset>
        <label htmlFor={detailsId} className="text-sm">Additional details (optional)</label>
        <textarea id={detailsId} readOnly={submitting} value={details} onChange={e => setDetails(e.target.value)}
          rows={3} maxLength={500} className="w-full rounded-lg border border-border bg-muted px-3 py-2 text-base text-foreground focus-visible:outline-primary"/>
        {error && <p className="text-sm text-foreground" role="alert">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={submitting || !reason} className="min-h-11 flex-1">
            {submitting ? 'Submitting…' : 'Submit Report'}
          </Button>
          <Button type="button" className="min-h-11" variant="ghost" disabled={submitting} onClick={onClose}>Cancel</Button>
        </div>
      </form>}
    </DialogContent>
  </Dialog>;
}
