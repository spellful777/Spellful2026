import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { BookOpen, BookMarked, ChevronLeft } from 'lucide-react';
import { SPREADS, TAROT_CARDS } from '@/lib/tarot-data';
import { publicGuides, guideStorageKey, readGuideIds, saveGuideIds, type GuideId } from '@/lib/offline-guides';
import { feel } from '@/lib/sensory';

export function OfflineGuidesLink() {
  return (
    <Link className="inline-flex min-h-11 items-center gap-2 text-sm text-primary underline underline-offset-4"
      to="/grimoire?view=offline">
      <BookMarked size={17} aria-hidden="true" /> Offline guides
    </Link>
  );
}

function Guide({ id }: { id: GuideId }) {
  if (id === 'spreads') return (
    <>
      {SPREADS.map((spread) => (
        <details key={spread.id} className="border-t border-border/60">
          <summary className="min-h-11 cursor-pointer py-3 font-medium">{spread.name}</summary>
          <p className="text-muted-foreground">{spread.description}</p>
          <p className="my-3 italic text-primary">{spread.intention}</p>
          <ol className="mb-4 list-decimal space-y-2 pl-5">
            {spread.positions.map((position) => (
              <li key={position.id}><strong>{position.label}</strong> · {position.description}</li>
            ))}
          </ol>
        </details>
      ))}
    </>
  );
  return (
    <>
      {TAROT_CARDS.filter((card) => id === 'major' ? card.arcana === 'major' : card.suit === id).map((card) => (
        <details key={card.id} className="border-t border-border/60">
          <summary className="min-h-11 cursor-pointer py-3 font-medium">{card.name}</summary>
          <p className="mb-3 text-muted-foreground">{card.keywords.join(' · ')}</p>
          <dl className="mb-4">
            <dt className="text-primary">Upright</dt>
            <dd>{card.uprightMeaning}</dd>
            <dt className="mt-3 text-primary">Reversed</dt>
            <dd>{card.reversedMeaning}</dd>
          </dl>
        </details>
      ))}
    </>
  );
}

export function GrimoireOffline() {
  const [saved, setSaved] = useState<GuideId[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    const refresh = () => {
      setSaved(readGuideIds());
      setConfirmClear(false);
    };
    function storageChanged(event: StorageEvent) {
      if (event.key === guideStorageKey || event.key === null) refresh();
    }
    refresh();
    window.addEventListener('storage', storageChanged);
    return () => window.removeEventListener('storage', storageChanged);
  }, []);

  function change(next: GuideId[], status: string) {
    setConfirmClear(false);
    if (!saveGuideIds(next)) {
      setMessage('');
      setError(true);
      return;
    }
    setSaved(next);
    setMessage(status);
    setError(false);
    feel('save');
  }

  return (
    <main className="grim-library">
      <Helmet>
        <title>Offline guides — Spellful</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Link to="/grimoire" className="inline-flex min-h-11 items-center gap-1 text-sm text-primary">
        <ChevronLeft size={17} aria-hidden="true" /> Grimoire
      </Link>
      <header className="grim-head">
        <div className="grim-heading">
          <span className="grim-seal"><BookOpen aria-hidden="true" /></span>
          <h1>Offline guides</h1>
        </div>
      </header>
      <p className="my-4 text-sm leading-relaxed text-muted-foreground">
        In the installed app, saved guides work offline even when signed out. On the web, keep this page open.
        Anyone using this device can see which public guides you save. Private entries and readings stay out of this list.
      </p>
      <p role="status" className="mb-2 text-sm text-primary">{message}</p>
      {error && <p role="alert">Storage is unavailable. Your changes weren’t saved.</p>}
      {saved.length > 0 && (
        <section aria-label="Saved offline" className="mb-6 space-y-3">
          <h2 className="font-heading text-2xl">Saved offline</h2>
          {publicGuides.filter(({ id }) => saved.includes(id)).map(({ id, title }) => (
            <div key={id} className="rounded-xl border border-primary/25 bg-card px-4">
              <details>
                <summary className="min-h-12 cursor-pointer py-3 font-heading text-xl text-primary">{title}</summary>
                <div className="text-sm leading-relaxed"><Guide id={id} /></div>
              </details>
              <button type="button" className="text-sm text-muted-foreground underline"
                aria-label={'Remove ' + title} onClick={() => change(saved.filter((item) => item !== id), title + ' removed.')}>
                Remove
              </button>
            </div>
          ))}
          {confirmClear ? (
            <div>
              <p>Remove all saved guide choices from this device?</p>
              <button className="mr-6 text-primary underline" onClick={() => change([], 'Offline choices cleared.')}>Clear all</button>
              <button onClick={() => setConfirmClear(false)}>Cancel</button>
            </div>
          ) : (
            <button className="text-sm underline" onClick={() => setConfirmClear(true)}>Turn off and clear offline guides</button>
          )}
        </section>
      )}
      {saved.length < publicGuides.length && (
        <section aria-label="Available guides">
          <h2 className="mb-2 font-heading text-2xl">Available guides</h2>
          {publicGuides.filter(({ id }) => !saved.includes(id)).map(({ id, title }) => (
            <div key={id} className="flex items-center justify-between gap-2 border-t border-border/60 py-1">
              <span>{title}</span>
              <button type="button" className="text-sm text-primary underline underline-offset-4"
                aria-label={'Save ' + title + ' offline'} onClick={() => change([...saved, id], title + ' saved offline.')}>
                Save offline
              </button>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
