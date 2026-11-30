import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import SparkComposer from './SparkComposer';
import LoginPage from '@/pages/login';
import type { SparkReading } from '@/lib/spark-reading';
import { startSparkReadingDraft } from '@/lib/spark-reading-draft';

export function ReadingFeedShare({ reading, label = 'Share to feed' }: { reading: SparkReading; label?: string }) {
  const [draft, setDraft] = useState<{ id: string; path: string } | null>(null);
  const [signIn, setSignIn] = useState(false);
  const [published, setPublished] = useState<{ snapshot: string; id: number } | null>(null);
  const snapshot = JSON.stringify(reading);

  function openPreview() {
    const path = startSparkReadingDraft(reading);
    const id = new URL(path, window.location.origin).searchParams.get('reading');
    if (id) setDraft({ id, path });
    setSignIn(false);
  }

  return <>
    <Button type="button" variant="outline" className="min-h-11" onClick={openPreview}>{label}</Button>
    {published?.snapshot === snapshot && <Link className="inline-flex items-center min-h-11 underline" to={'/community/post/' + published.id}>View post</Link>}
    <Dialog open={!!draft} onOpenChange={open => { if (!open) setDraft(null); }}>
      <DialogContent className="reading-share-dialog">
        <DialogTitle className="sr-only">{signIn ? 'Sign in to post your reading' : 'Share to feed'}</DialogTitle>
        <DialogDescription className="sr-only">Review your reading, caption and audience.</DialogDescription>
        {draft && (signIn ? <>
          <Button variant="ghost" onClick={() => setSignIn(false)}>Back to reading preview</Button>
          <LoginPage returnTo={draft.path} onSignedIn={() => setSignIn(false)} />
        </> : <SparkComposer readingDraft={draft.id} onSignIn={() => setSignIn(true)} onClose={() => setDraft(null)}
          onPublished={id => { setPublished({ snapshot, id }); setDraft(null); }} />)}
      </DialogContent>
    </Dialog>
  </>;
}
