import { useState } from 'react';
import { publishedFeed } from '@/lib/community-navigation';
import { useNavigate } from 'react-router';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import SparkComposer from './SparkComposer';
import LoginPage from '@/pages/login';
import type { SparkReading } from '@/lib/spark-reading';
import { startSparkReadingDraft, clearSparkReadingDraft } from '@/lib/spark-reading-draft';

export function ReadingFeedShare({ reading, label = 'Share to feed' }: { reading: SparkReading; label?: string }) {
  const [draft, setDraft] = useState<{ id: string; path: string } | null>(null);
  const [error, setError] = useState('');
  const [signIn, setSignIn] = useState(false);
  const navigate = useNavigate();

  function openPreview() {
    setError('');
    try {
      const path = startSparkReadingDraft(reading);
      const id = new URL(path, window.location.origin).searchParams.get('reading');
      if (!id) throw new Error('Could not prepare your post.');
      setDraft({ id, path });
      setSignIn(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not prepare your post. Try again.');
    }
  }

  function closePreview() { if (draft) clearSparkReadingDraft(draft.id); setDraft(null); setSignIn(false); }

  return <>
    <Button type="button" variant="outline" className="min-h-11" onClick={openPreview}>{label}</Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Dialog open={!!draft} onOpenChange={open => { if (!open) closePreview(); }}>
      <DialogContent className="reading-share-dialog !z-[102]" overlayClassName="!z-[101]">
        <DialogTitle className="sr-only">{signIn ? 'Sign in to post your reading' : 'Share to feed'}</DialogTitle>
        <DialogDescription className="sr-only">Review your reading, caption and audience.</DialogDescription>
        {draft && (signIn ? <>
          <Button variant="ghost" onClick={() => setSignIn(false)}>Back to reading preview</Button>
          <LoginPage returnTo={draft.path} onSignedIn={() => setSignIn(false)} />
        </> : <SparkComposer key={draft.id} readingDraft={draft.id} onSignIn={() => setSignIn(true)} onClose={closePreview}
          onPublished={(id, audience) => {
            closePreview();
            navigate(publishedFeed(audience), { state: { publishedPost: id, audience } });
          }} />)}
      </DialogContent>
    </Dialog>
  </>;
}
