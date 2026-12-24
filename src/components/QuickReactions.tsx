import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { joinPath } from '@/lib/join-path';
import { quickReactions, VISIBLE_COUNT, type QuickReaction } from '@/lib/quick-reactions';

interface State { counts: Partial<Record<QuickReaction, number>>; mine: QuickReaction | null }

export function QuickReactions({ postId, viewer }: { postId: number; viewer?: string }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const queryKey = ['quick-reactions', postId, viewer ?? 'guest'];
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const url = `/api/community/posts/${postId}/reactions`;
  const { data } = useQuery({ queryKey, staleTime: 30_000, retry: 1, queryFn: async ({ signal }): Promise<State> => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw Error();
    return response.json();
  } });
  async function react(kind: QuickReaction) {
    if (!viewer) { navigate(joinPath('/community/post/' + postId)); return; }
    if (busy) return;
    setBusy(true); setFailed(false);
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reaction: data?.mine === kind ? null : kind }) });
      if (!response.ok) throw Error();
      client.setQueryData(queryKey, await response.json());
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  return <div role="group" aria-label="Quick reactions" className="flex flex-wrap items-center gap-2 py-2">
    {quickReactions.map(({ key, emoji, label }) => {
      const total = data?.counts?.[key] ?? 0;
      return <button key={key} type="button" aria-pressed={data?.mine === key} disabled={busy} onClick={() => void react(key)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border px-3 text-sm text-foreground aria-pressed:border-primary aria-pressed:bg-primary/15">
        <span aria-hidden="true">{emoji}</span>{label}{total >= VISIBLE_COUNT && <span className="text-muted-foreground">{total}</span>}
      </button>;
    })}
    {failed && <p role="alert" className="text-sm">Couldn’t save that. Try again.</p>}
  </div>;
}
