import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSession } from '@/lib/auth/auth-client';
import { holdIntent, type GrimoireDraft } from '@/lib/guest-intent';
import { saveGrimoireEntry } from '@/lib/grimoire-entry';
import { joinPath } from '@/lib/join-path';
import { queueNudge } from '@/lib/profile-nudge';
import { ToolBridge, bridgePrimary, bridgeSecondary } from './ToolBridge';

const LOUNGE = '/community/new?kind=spark&forum=witches-lounge';

/** The same ending for every reading: keep it, share it, or ask the Lounge. Give it a new `key` for each new reading. */
export function ReadingBridge({ title, note, entry, children }: {
  title: ReactNode; note?: ReactNode; entry: () => GrimoireDraft; children?: ReactNode;
}) {
  const { isAuthenticated } = useSession();
  const navigate = useNavigate();
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'failed'>('idle');
  async function save() {
    if (state === 'busy' || state === 'saved') return;
    if (!isAuthenticated) {
      // The reading waits on this device while they join, then opens in their Grimoire.
      if (holdIntent({ kind: 'reading', entry: entry() })) navigate(joinPath('/you?keep=1'));
      else setState('failed');
      return;
    }
    setState('busy');
    try {
      await saveGrimoireEntry(entry());
      setState('saved');
      queueNudge({ kind: 'moon' });
    } catch { setState('failed'); }
  }
  return <ToolBridge title={title} note={note}>
    <button type="button" className={bridgePrimary} disabled={state === 'busy' || state === 'saved'} onClick={() => void save()}>
      {state === 'saved' ? 'Saved to your Grimoire' : state === 'busy' ? 'Saving…' : 'Save to Grimoire'}</button>
    {children}
    <Link className={bridgeSecondary} to={isAuthenticated ? LOUNGE : joinPath(LOUNGE)}>Ask the Lounge</Link>
    {state === 'failed' && <p role="alert" className="w-full text-sm">Couldn’t save that. Try again.</p>}
    <p className="w-full text-xs text-muted-foreground">{state === 'saved'
      ? <Link className="inline-flex min-h-11 items-center text-primary underline underline-offset-4" to="/you">See what you’ve kept</Link>
      : 'Free, and private to your Grimoire.'}</p>
  </ToolBridge>;
}
