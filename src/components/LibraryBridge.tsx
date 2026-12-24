import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useSession } from '@/lib/auth/auth-client';
import { countTool } from '@/lib/funnel';
import { joinPath } from '@/lib/join-path';
import { ToolBridge, bridgePrimary, bridgeSecondary } from './ToolBridge';

const ask = '/community/new?kind=spark&forum=witches-lounge';

export function LibraryBridge({ name, question, returnTo, saved, busy, failed, onSave }: {
  name: string; question: string; returnTo: string; saved: boolean; busy: boolean; failed?: boolean; onSave: () => void;
}) {
  const { isAuthenticated } = useSession();
  useEffect(() => countTool('library'), [name]);
  return <ToolBridge title={question} note="Tell a beginner what you’d do differently.">
    {isAuthenticated ? <button type="button" className={bridgePrimary} disabled={busy} aria-pressed={saved} onClick={onSave}>{saved ? 'Saved to your Grimoire' : 'Save to Grimoire'}</button>
      : <Link className={bridgePrimary} to={joinPath(returnTo, 'library')}>Save to Grimoire</Link>}
    <Link className={bridgeSecondary} to={isAuthenticated ? ask : joinPath(ask, 'library')}>Ask the Lounge</Link>
    {failed && <p role="alert" className="w-full text-sm">Couldn’t save that. Try again.</p>}
  </ToolBridge>;
}

export function HerbBridge({ name, summary }: { name: string; summary: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'failed'>('idle');
  const path = '/herbs?' + new URLSearchParams({ tab: 'herbs', q: name });
  async function save() {
    if (state === 'busy' || state === 'saved') return;
    setState('busy');
    try {
      const response = await fetch('/api/grimoire', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'journal', title: name, tags: 'herbs', content: summary + '\n\nSource: https://spellful.com' + path }) });
      if (!response.ok) throw Error();
      setState('saved');
    } catch { setState('failed'); }
  }
  return <div className="mt-4"><LibraryBridge name={name} question={`Worked with ${name.toLowerCase()}?`} returnTo={path}
    saved={state === 'saved'} busy={state === 'busy'} failed={state === 'failed'} onSave={() => void save()} /></div>;
}
