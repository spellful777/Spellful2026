import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { dropIntent, peekIntent, type HeldReply, type HeldVote } from '@/lib/guest-intent';
import { pendingSignup } from '@/lib/pending-signup';
import { queueNudge } from '@/lib/profile-nudge';
import { bridgePrimary, bridgeSecondary } from './ToolBridge';

/** Brings back what a guest started: an unposted answer, an uncounted vote or an unfinished signup. */
export default function HeldIntent({ viewerId }: { viewerId?: string }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Saved work lives on this device, so the server can’t know about it. Wait for the page to load.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [hidden, setHidden] = useState(false);
  // A member can choose to be private, and a private member’s replies are hidden from everyone else.
  const [profileHidden, setProfileHidden] = useState<boolean>();
  const answering = !!viewerId && ready && !!peekIntent('reply');
  useEffect(() => {
    if (!answering) return;
    let live = true;
    fetch('/api/account/profile').then(response => response.ok ? response.json() : null)
      .then(data => { if (live && data) setProfileHidden(data.profile.visibility === 'private'); })
      .catch(() => {}).finally(() => { if (live) setProfileHidden(value => value ?? false); });
    return () => { live = false; };
  }, [answering]);
  if (hidden || !ready) return null;

  if (!viewerId) {
    const pending = pendingSignup();
    if (!pending) return null;
    return <Bar label="Finish joining" text={`Your code is on its way to ${pending.email}.`}>
      <button type="button" className={bridgePrimary} onClick={() => navigate('/signup')}>Enter code</button>
      <button type="button" className={bridgeSecondary} onClick={() => setHidden(true)}>Later</button>
    </Bar>;
  }

  const held: HeldReply | HeldVote | null = peekIntent('reply') ?? peekIntent('vote');
  if (!held) return null;
  const done = () => { dropIntent(held.kind); setError(''); refresh(n => n + 1); };
  async function publish() {
    if (busy || !held) return;
    setBusy(true); setError('');
    try {
      if (held.kind === 'reply' && profileHidden) {
        const opened = await fetch('/api/account/privacy-settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profileVisibility: 'public' }) });
        if (!opened.ok) throw Error('Couldn’t change your profile setting. Nothing was posted.');
        setProfileHidden(false);
      }
      let postId = held.kind === 'vote' ? held.postId : held.postId ?? null;
      if (!postId && held.kind === 'reply' && held.source) {
        const opened = await fetch('/api/community/conversation?' + new URLSearchParams({ source: held.source }), { method: 'POST' });
        if (!opened.ok) throw Error();
        postId = (await opened.json()).id;
      }
      if (!postId) throw Error();
      const response = held.kind === 'vote'
        ? await fetch(`/api/community/posts/${postId}/poll/vote`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ choiceIndex: held.choice }) })
        : await fetch(`/api/community/posts/${postId}/replies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: held.body, draftToken: held.token }) });
      if (!response.ok && !(held.kind === 'vote' && response.status === 409)) {
        const problem = await response.json().catch(() => ({}));
        throw Error(problem.error);
      }
      done();
      queueNudge(held.kind === 'vote' ? { kind: 'moon' } : { kind: 'avatar' });
      void client.invalidateQueries({ queryKey: ['coven-conversation'] });
      void client.invalidateQueries({ queryKey: ['community-voices'] });
      void client.invalidateQueries({ queryKey: ['moon-poll'] });
      navigate('/community/post/' + postId);
      // A thread that is already open needs telling. One that isn’t will load fresh.
      window.dispatchEvent(new CustomEvent('spellful:thread-changed', { detail: postId }));
    } catch (problem) { setError((problem instanceof Error && problem.message) || 'That didn’t go through. Please try again.'); }
    finally { setBusy(false); }
  }
  return <Bar label={held.kind === 'vote' ? 'Your vote' : 'Your answer'} text={held.kind === 'vote' ? held.label : `“${held.body}”`}>
    {held.kind === 'reply' && profileHidden && <p className="w-full text-sm text-muted-foreground">Your profile is private, so nobody else would see this. Posting makes your profile and posts public. Your Grimoire stays private.</p>}
    <button type="button" className={bridgePrimary} disabled={busy || (held.kind === 'reply' && profileHidden === undefined)} onClick={() => void publish()}>{busy ? 'Sending…' : held.kind === 'vote' ? 'Count my vote' : profileHidden ? 'Go public and post' : 'Post it publicly'}</button>
    <button type="button" className={bridgeSecondary} disabled={busy} onClick={done}>Discard</button>
    {error && <p role="alert" className="w-full text-sm">{error}</p>}
  </Bar>;
}

function Bar({ label, text, children }: { label: string; text: string; children: React.ReactNode }) {
  return <aside aria-label={label} className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg rounded-2xl border border-primary/50 bg-card p-4 shadow-2xl md:bottom-6">
    <p className="text-xs text-primary">{label}</p>
    <p className="mt-0.5 line-clamp-3 text-sm text-foreground [overflow-wrap:anywhere]">{text}</p>
    <div className="mt-2 flex flex-wrap items-center gap-2">{children}</div>
  </aside>;
}
