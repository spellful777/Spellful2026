import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronRight, X } from 'lucide-react';
import { useSession } from '@/lib/auth/auth-client';
import { PUBLIC_COMPOSE } from '@/lib/community-navigation';
import { OWL_AVATAR, OWL_NAME } from '@/lib/owl-identity';
import { bridgeSecondary } from './ToolBridge';

// The session is read once per page load, so remember a dismissal until the next one.
const welcomed = new Set<string>();

type Steps = { card: boolean; hello: boolean; picture: boolean };
const STEPS = [
  { key: 'card', label: 'Pull your first card', done: 'Card saved', to: '/tarot#reading' },
  { key: 'hello', label: 'Say hello. A sentence is plenty', done: 'You said hello', to: PUBLIC_COMPOSE },
  { key: 'picture', label: 'Choose a picture', done: 'Picture chosen', to: '/account/edit-profile#profile-picture' },
] as const;

/** The one path new members are asked to follow. It ticks itself off and never covers the page. */
export default function NewMemberWelcome() {
  const { session } = useSession();
  const [, refresh] = useState(0);
  const member = session?.user as { id: string; username?: string | null; memberTourPending?: boolean } | undefined;
  const waiting = !!member && member.memberTourPending === true && !welcomed.has(member.id);
  const { data } = useQuery({
    queryKey: ['member-welcome', member?.id], enabled: waiting, staleTime: 0, retry: 1,
    queryFn: async ({ signal }): Promise<Steps> => {
      const response = await fetch('/api/account/member-tour', { signal });
      if (!response.ok) throw Error('Welcome steps unavailable');
      return response.json();
    },
  });
  const finished = !!data && STEPS.every(step => data[step.key]);
  const id = member?.id;
  useEffect(() => { if (waiting && finished && id) remember(id); }, [waiting, finished, id]);
  if (!member || !waiting || finished) return null;

  function dismiss() { remember(member!.id); refresh(n => n + 1); }
  return <section aria-label="Welcome to Spellful" className="rounded-2xl border border-primary/40 bg-card p-4">
    <div className="flex items-start gap-3">
      <img src={OWL_AVATAR} alt="" width={44} height={44} className="size-11 shrink-0 rounded-full border border-primary/45 object-cover" />
      <div className="min-w-0 flex-1">
        <h2 className="font-heading text-xl text-foreground [overflow-wrap:anywhere]">Welcome{member.username ? ', ' + member.username : ''}</h2>
        <p className="mt-1 text-sm text-muted-foreground">I’m {OWL_NAME}, the resident owl. Three small things to start, in any order.</p>
      </div>
      <button type="button" aria-label="Dismiss welcome" onClick={dismiss} className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center text-muted-foreground"><X size={18} /></button>
    </div>
    <ul className="mt-3 divide-y divide-border">
      {STEPS.map(step => <li key={step.key}>{data?.[step.key]
        ? <span className="flex min-h-11 items-center gap-3 text-sm text-muted-foreground"><Check size={18} className="text-primary" aria-hidden="true" />{step.done}</span>
        : <Link to={step.to} className="flex min-h-11 items-center gap-3 text-sm font-medium text-foreground"><span aria-hidden="true" className="size-[18px] shrink-0 rounded-full border border-primary/60" />
          <span className="flex-1">{step.label}</span><ChevronRight size={16} className="text-primary" aria-hidden="true" /></Link>}</li>)}
    </ul>
    <Link className={bridgeSecondary + ' !px-0'} to="/account?tour=welcome">Take the tour instead</Link>
  </section>;
}

function remember(memberId: string) {
  welcomed.add(memberId);
  // If this fails, the card simply returns on a later visit.
  void fetch('/api/account/member-tour', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memberId }) }).catch(() => {});
}
