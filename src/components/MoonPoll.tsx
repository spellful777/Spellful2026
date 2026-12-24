import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/lib/auth/auth-client';
import { holdIntent } from '@/lib/guest-intent';
import { joinPath } from '@/lib/join-path';
import { queueNudge } from '@/lib/profile-nudge';
import { VISIBLE_COUNT } from '@/lib/quick-reactions';

interface Poll { postId: number; title: string; choices: string[]; tallies: number[]; total: number; myVote: number | null }

/** Appears only around a full moon. */
export function MoonPoll() {
  const { session, isPending } = useSession();
  const viewer = session?.user.id;
  const navigate = useNavigate();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const { data: poll, refetch } = useQuery({ queryKey: ['moon-poll', viewer ?? 'guest'], enabled: !isPending, staleTime: 60_000, retry: 1,
    queryFn: async ({ signal }): Promise<Poll | null> => {
      const response = await fetch('/api/community/moon-poll', { signal });
      if (!response.ok) throw Error();
      return (await response.json()).poll;
    } });
  if (!poll) return null;
  async function vote(choice: number) {
    if (!poll || state === 'busy') return;
    if (!viewer) {
      holdIntent({ kind: 'vote', postId: poll.postId, choice, label: poll.title + ' ' + poll.choices[choice] });
      navigate(joinPath('/community/post/' + poll.postId, 'moon'));
      return;
    }
    setState('busy');
    try {
      const response = await fetch(`/api/community/posts/${poll.postId}/poll/vote`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ choiceIndex: choice }) });
      if (!response.ok && response.status !== 409) throw Error();
      await refetch(); setState('idle'); queueNudge({ kind: 'moon' });
    } catch { setState('failed'); }
  }
  const voted = poll.myVote !== null;
  return <section aria-labelledby="moon-poll" className="rounded-2xl border border-primary/40 bg-card p-4">
    <h2 id="moon-poll" className="font-heading text-2xl text-foreground">🌕 {poll.title}</h2>
    <div className="mt-3 grid grid-cols-2 gap-2">{poll.choices.map((choice, index) =>
      <button key={choice} type="button" disabled={voted || state === 'busy'} aria-pressed={poll.myVote === index} onClick={() => void vote(index)}
        className="min-h-11 rounded-xl border border-border px-3 text-sm text-foreground aria-pressed:border-primary aria-pressed:bg-primary/15">
        {choice}{voted && poll.total >= VISIBLE_COUNT && <span className="ml-2 text-muted-foreground">{Math.round((poll.tallies[index] ?? 0) / poll.total * 100)}%</span>}
      </button>)}</div>
    {state === 'failed' && <p role="alert" className="mt-2 text-sm">Couldn’t save your vote. Try again.</p>}
    <Link className="mt-1 inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4" to={'/community/post/' + poll.postId}>{voted ? 'Tell us more' : 'Read the thread'}</Link>
  </section>;
}
