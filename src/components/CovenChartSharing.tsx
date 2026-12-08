import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { CovenChart } from '@/lib/coven-reading';

export default function CovenChartSharing({ chart }: { chart?: CovenChart }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    fetch('/api/coven/chart', { credentials: 'include', cache: 'no-store' })
      .then(async res => { if (!res.ok) throw new Error(); return res.json() as Promise<{ sharing: boolean }>; })
      .then(data => { if (active) { setEnabled(data.sharing); setNotice(''); } })
      .catch(() => { if (active) setNotice('Couldn’t load your sharing setting.'); });
    return () => { active = false; };
  }, [retry]);
  async function change(share: boolean) {
    setBusy(true);
    try {
      const res = await fetch('/api/coven/chart', { method: share ? 'PUT' : 'DELETE', credentials: 'include',
        ...(share ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(chart) } : {}) });
      if (!res.ok) throw new Error();
      setEnabled(share);
      setNotice(share ? 'These placements are shared for Coven readings.' : 'Your shared placements were removed.');
    } catch { setNotice('Couldn’t save your setting. Try again.'); }
    finally { setBusy(false); }
  }
  return <section className="rounded-xl border border-border bg-card p-4 text-left">
    <h3 className="font-heading text-xl">Coven chart sharing</h3>
    <p className="mb-2 mt-1 text-sm text-muted-foreground">{chart?.kind === 'timed'
      ? 'Use this as your own chart to share Sun, Moon, Mercury and Venus positions with accepted Coven friends who also opt in.'
      : chart ? 'Use this as your own chart to share only your Sun sign with accepted Coven friends who also opt in.'
      : 'Choose which chart you use for connection readings on Home.'} Profiles and zodiac signs must be visible to your Coven. Birth details stay private.</p>
    {enabled === null ? notice && <button type="button" className="min-h-11 text-primary underline" onClick={() => setRetry(n => n + 1)}>Retry</button> : <>
      {chart ? <button type="button" className="min-h-11 text-primary underline" disabled={busy} onClick={() => void change(true)}>
        {enabled ? 'Use these placements instead' : 'Share these placements for Coven Updates'}
      </button> : <Link className="inline-flex min-h-11 items-center text-primary underline" to="/birth-chart">{enabled ? 'Choose a different chart' : 'Choose my natal chart'}</Link>}
      {enabled && <button type="button" className="ml-3 min-h-11 underline" disabled={busy} onClick={() => void change(false)}>Stop sharing</button>}
    </>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
  </section>;
}
