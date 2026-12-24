import { queueNudge } from '@/lib/profile-nudge';
import { joinPath } from '@/lib/join-path';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { Check } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useSession } from '@/lib/auth/auth-client';

type Status = { following: boolean; followersCount?: number; available?: boolean };
const intentKey = 'spellful:follow-intent';
const pending = new Map<string, Promise<Status>>();
export type FollowPosition = {
  id?: number; y: number; top?: number; focus?: boolean; newest?: number;
  starts?: ({id:number; createdAt:string; feedRank?:number} | null)[];
};
type Intent = FollowPosition & { token: string; author: string; path: string; pages: number; created: number };

export function returningFollow(): Intent | undefined {
  try {
    const intent = JSON.parse(sessionStorage.getItem(intentKey) || 'null');
    const url = new URL(window.location.href);
    if (!intent || url.searchParams.get('followIntent') !== intent.token || Date.now() - intent.created > 1800000) return;
    url.searchParams.delete('followIntent');
    if (url.pathname + url.search + url.hash === intent.path) return intent;
  } catch { /* An unavailable draft never starts a follow. */ }
}

export default function FollowMember({ author, name, initial, onChanged, feedPosition }: {
  feedPosition?: () => FollowPosition;
  author: string; name: string; initial?: boolean; onChanged?: (state: Status) => void;
}) {
  const { session, isPending } = useSession();
  const viewer = session?.user.id;
  const location = useLocation();
  const client = useQueryClient();
  const key = ['member-follow',viewer ?? 'guest', author];
  const [dialog, setDialog] = useState<'signin'|'unfollow'|null>(null);
  const [token] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const status = useQuery<Status>({queryKey:key, enabled:!!viewer && viewer !== author,
    initialData: initial === undefined ? undefined : { following: initial }, staleTime: 30000,
    queryFn: async ({signal}) => {
      const r = await fetch('/api/community/follows?targetUserId=' + encodeURIComponent(author), {signal, cache:'no-store'});
      if (r.status === 404 || r.status === 403) return { following: false, available: false };
      if (!r.ok) throw Error();
      return r.json();
    }
  });
  const active = !!viewer && !!status.data?.following;
  async function setFollow(following: boolean) {
    if (!viewer || viewer === author) return;
    const lock = JSON.stringify(key);
    if (pending.has(lock)) return;
    setBusy(true); setDialog(null); setError('');
    const promise = (async () => {
      await client.cancelQueries({queryKey:key});
      const r = await fetch('/api/community/follows',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({targetUserId:author,following})});
      if (!r.ok) throw Error();
      return r.json() as Promise<Status>;
    })();
    pending.set(lock,promise);
    try {
      const state = await promise;
      client.setQueryData(key,state);
      if (following) queueNudge({ kind: 'bio' });
      onChanged?.(state);
      window.dispatchEvent(new CustomEvent('spellful:following-changed',{detail:{author,...state}}));
    } catch {
      setError('Couldn’t update following. Try again.');
      await client.invalidateQueries({queryKey:key});
    } finally { pending.delete(lock); setBusy(false); }
  }
  useEffect(() => {
    const intent = returningFollow();
    if (!viewer || intent?.author !== author) return;
    sessionStorage.removeItem(intentKey);
    void setFollow(true);
  }, [viewer,author,location.key]);
  if (viewer === author || !author || status.data?.available === false) return null;
  if (viewer && status.isError && !status.data) {
    return <button type="button" className="follow-capsule" onClick={() => void status.refetch()}>Retry follow status</button>;
  }
  const path = location.pathname + location.search + location.hash;
  const dest = new URL(path,'https://spellful.com');
  dest.searchParams.set('followIntent',token);
  function remember() {
    const pages = Number(document.querySelector('[data-feed-pages]')?.getAttribute('data-feed-pages')) || 1;
    try { sessionStorage.setItem(intentKey,JSON.stringify({token,author,path,y:window.scrollY,...feedPosition?.(),pages,created:Date.now()})); }
    catch { /* The sign-in route still returns to this item. */ }
  }
  return <div className="follow-control">
    <button type="button" className="follow-capsule" disabled={busy || isPending || (!!viewer && !status.data)} aria-pressed={active}
      onClick={() => !viewer ? setDialog('signin') : active ? setDialog('unfollow') : void setFollow(true)}>
      {active && <Check size={14}/>} {busy ? 'Saving…' : active ? 'Following' : 'Follow'}
    </button>
    {error && <small role="alert">{error}</small>}
    <Dialog open={!!dialog} onOpenChange={open => !open && setDialog(null)}>
      <DialogContent className="social-prompt">
        <DialogTitle>{dialog === 'unfollow' ? 'Unfollow ' + name + '?' : 'Join free to follow ' + name + '.'}</DialogTitle>
        <DialogDescription>{dialog === 'unfollow' ? 'Your Coven friendships stay the same.' : 'You’ll return here after a quick email code.'}</DialogDescription>
        <div className="social-prompt-actions">{dialog === 'unfollow'
          ? <button className="social-primary" onClick={() => void setFollow(false)}>Unfollow</button>
          : <><Link className="social-primary" onClick={remember} to={joinPath(dest.pathname + dest.search + dest.hash)}>Join free</Link>
            <Link className="inline-flex min-h-11 items-center text-sm text-primary" onClick={remember} to={'/login?redirect=' + encodeURIComponent(dest.pathname + dest.search + dest.hash)}>Sign in</Link></>}
          <button className="follow-capsule" onClick={() => setDialog(null)}>{dialog === 'unfollow' ? 'Cancel' : 'Keep browsing'}</button>
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}
