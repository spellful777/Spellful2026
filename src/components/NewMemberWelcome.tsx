import { useState } from 'react';
import { Link } from 'react-router';
import { X } from 'lucide-react';
import { useSession } from '@/lib/auth/auth-client';
import { OWL_AVATAR, OWL_NAME } from '@/lib/owl-identity';
import { bridgePrimary, bridgeSecondary } from './ToolBridge';

// The session is read once per page load, so remember a dismissal until the next one.
const welcomed = new Set<string>();

/** Greets a new member inside the feed. Unlike a pop-up, it never covers what they came for. */
export default function NewMemberWelcome({ onCompose }: { onCompose: () => void }) {
  const { session } = useSession();
  const [, refresh] = useState(0);
  const member = session?.user as { id: string; username?: string | null; memberTourPending?: boolean } | undefined;
  if (!member || member.memberTourPending !== true || welcomed.has(member.id)) return null;

  function dismiss() {
    welcomed.add(member!.id);
    refresh(n => n + 1);
    // If this fails, the card simply returns on a later visit.
    void fetch('/api/account/member-tour', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberId: member!.id }) }).catch(() => {});
  }
  return <section aria-label="Welcome to Spellful" className="my-2 rounded-xl border border-primary/40 bg-card p-4">
    <div className="flex items-start gap-3">
      <img src={OWL_AVATAR} alt="" width={44} height={44} className="size-11 shrink-0 rounded-full border border-primary/45 object-cover" />
      <div className="min-w-0 flex-1">
        <h2 className="font-heading text-xl text-foreground [overflow-wrap:anywhere]">Welcome{member.username ? ', ' + member.username : ''}</h2>
        <p className="mt-1 text-sm text-muted-foreground">I’m {OWL_NAME}, the resident owl. Say hello and tell us what you’re curious about. A sentence is plenty.</p>
      </div>
      <button type="button" aria-label="Dismiss welcome" onClick={dismiss} className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center text-muted-foreground"><X size={18} /></button>
    </div>
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" className={bridgePrimary} onClick={() => { dismiss(); onCompose(); }}>Say hello</button>
      <Link className={bridgeSecondary} to="/account?tour=welcome">Take the tour</Link>
    </div>
  </section>;
}
