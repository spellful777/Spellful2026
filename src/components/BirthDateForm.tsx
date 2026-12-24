import { useState, type FormEvent } from 'react';
import { bridgePrimary } from './ToolBridge';

/** Asks for the one thing a daily horoscope needs, on the page that needs it. */
export default function BirthDateForm({ onSaved }: { onSaved: () => void }) {
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !date) return;
    setBusy(true); setError('');
    try {
      // Saving replaces every astrology field, so send back the ones already there.
      const current = await fetch('/api/account/astrology', { cache: 'no-store' });
      if (!current.ok) throw Error();
      const { astrology } = await current.json();
      const saved = await fetch('/api/account/astrology', { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...astrology, birthDate: date }) });
      if (!saved.ok) throw Error();
      onSaved();
    } catch { setError('Couldn’t save your birth date. Please try again.'); setBusy(false); }
  }
  return <form onSubmit={event => void save(event)} className="mx-auto max-w-xs space-y-3 text-left">
    <label htmlFor="horoscope-birth-date" className="block text-sm text-foreground">Your birth date</label>
    <input id="horoscope-birth-date" type="date" required min="1900-01-01" max={new Date().toISOString().slice(0, 10)} value={date}
      onChange={event => setDate(event.target.value)} autoComplete="bday"
      className="min-h-12 w-full min-w-0 rounded-xl border border-border bg-muted px-3 text-base text-foreground" />
    <button className={bridgePrimary + ' w-full'} disabled={busy || !date}>{busy ? 'Saving…' : 'Show my horoscope'}</button>
    <p className="text-xs text-muted-foreground">Other members never see your birth date. You can change it in your account.</p>
    {error && <p role="alert" className="text-sm text-foreground">{error}</p>}
  </form>;
}
