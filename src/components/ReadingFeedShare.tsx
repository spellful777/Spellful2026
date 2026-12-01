import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import SparkComposer from './SparkComposer';
import LoginPage from '@/pages/login';
import type { SparkReading } from '@/lib/spark-reading';
import { startSparkReadingDraft } from '@/lib/spark-reading-draft';

export function ReadingFeedShare({ reading, label = 'Share to feed' }: { reading: SparkReading; label?: string }) {
  const [draft, setDraft] = useState<{ id: string; path: string; snapshot: string } | null>(null);
  const [signIn, setSignIn] = useState(false);
  const [published, setPublished] = useState<{ snapshot: string; id: number; audience?: string } | null>(null);
  const [error, setError] = useState('');
  const snapshot = JSON.stringify(reading);

  function openPreview() {
    setError('');
    try {
      const path = startSparkReadingDraft(reading);
      const id = new URL(path, window.location.origin).searchParams.get('reading');
      if (!id) throw Error('Could not prepare this reading. Try again.');
      setDraft({ id, path, snapshot });
      setSignIn(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not prepare this reading. Try again.');
    }
  }

  return <>
    <Button type="button" variant="outline" className="min-h-11" onClick={openPreview}>{label}</Button>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    {published?.snapshot === snapshot && <div className="flex flex-wrap items-center gap-3 text-sm" role="status">
      <span>Posted to {published.audience === 'coven' ? 'your Coven' : 'the feed'}.</span>
      <Link className="inline-flex items-center min-h-11 underline" to={'/community/post/' + published.id}>View post</Link>
      <Link className="inline-flex items-center min-h-11 underline" to={published.audience === 'coven' ? '/community?view=following' : '/community'} state={{ publishedPost: published.id }}>View feed</Link>
    </div>}
    <Dialog open={!!draft} onOpenChange={open => { if (!open) setDraft(null); }}>
      <DialogContent className="reading-share-dialog">
        <DialogTitle className="sr-only">{signIn ? 'Sign in to post your reading' : 'Share to feed'}</DialogTitle>
        <DialogDescription className="sr-only">Review your reading, caption and audience.</DialogDescription>
        {draft && (signIn ? <>
          <Button variant="ghost" onClick={() => setSignIn(false)}>Back to reading preview</Button>
          <LoginPage returnTo={draft.path} onSignedIn={() => setSignIn(false)} />
        </> : <SparkComposer key={draft.id} readingDraft={draft.id} onSignIn={() => setSignIn(true)} onClose={() => setDraft(null)}
          onPublished={(id, audience) => { setPublished({ snapshot: draft.snapshot, id, audience }); setDraft(null); }} />)}
      </DialogContent>
    </Dialog>
  </>;
}
