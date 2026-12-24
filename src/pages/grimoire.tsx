import FolkloreLink from '@/components/FolkloreLink';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import {
  BookOpen,
  CircleHelp,
  Folder,
  LockKeyhole,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  Star,
} from 'lucide-react';
import { useSession } from '@/lib/auth/auth-client';
import { GrimoireOnboarding, GrimoireWelcomeFlow } from '@/components/GrimoireOnboarding';
import { GrimoireOffline, OfflineGuidesLink } from '@/components/GrimoireOffline';
import { GrimoireReader } from '@/components/GrimoireReader';
import { GrimoireSparks } from '@/components/GrimoireSparks';
import { EntryFormDialog, ENTRY_TYPES, type GrimoireEntry } from '@/components/GrimoireEntryForm';
import {
  GrimoireCard,
  unsaveItem,
  type LibraryItem,
} from '@/components/GrimoireSaved';
import { GrimoireCollections, organize } from '@/components/GrimoireCollections';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import grimoireWordmark from '@/assets/grimoire-wordmark.png';
import './grimoire.css';

const views = { all: 'All', entries: 'My entries', saved: 'Saved' } as const;
const filters = [
  ['all', 'All types'],
  ['post', 'Posts'],
  ['reply', 'Replies'],
  ['readings', 'Readings & rituals'],
  ['chart', 'Compatibility readings'],
  ['lesson', 'Academy lessons'],
  ...ENTRY_TYPES.map((type) => [type.value, type.label]),
];
const oldFilters: Record<string, string> = {
  posts: 'posts',
  spells: 'spell',
  lessons: 'lesson',
  readings: 'readings',
  entries: 'entries',
  dreams: 'dream',
};
type Batch = { items: LibraryItem[]; hasMore: boolean; collectionName: string | null };
export default function GrimoirePage() {
  const [params] = useSearchParams();
  if (params.get('view') === 'offline') return <GrimoireOffline />;
  return <OnlineGrimoire />;
}

function OnlineGrimoire() {
  const { session, isPending } = useSession();
  const [params] = useSearchParams();
  if (isPending) return <main className="grim-library">
    <OfflineGuidesLink />
    <p role="status">Loading Grimoire…</p>
  </main>;
  if (!session) return <>
    <div className="mx-auto max-w-lg px-6 pt-4"><OfflineGuidesLink /></div>
    <GrimoireOnboarding />
  </>;
  if (params.get('sparks') === 'favorite') return <GrimoireSparks key={session.user.id} kind="favorite" />;
  return <Library key={session.user.id} />;
}
function Library() {
  const [params, setParams] = useSearchParams();
  const legacy = params.get('saved');
  const requested = params.get('view');
  const view =
    legacy === 'entries' || legacy === 'dreams'
      ? 'entries'
      : legacy || params.get('sparks') === 'saved'
        ? 'saved'
        : requested === 'saved' || requested === 'entries'
          ? requested
          : 'all';
  const filter =
    params.get('type') ||
    (legacy ? oldFilters[legacy] : undefined) ||
    (params.get('sparks') === 'saved' ? 'posts' : 'all');
  const shadowView = view === 'entries' && filter === 'shadow-work';
  const starred = params.get('starred') === 'true';
  const collection = params.get('collection') || '';
  const page = Math.max(1, Math.floor(Number(params.get('page')) || 1));
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [editor, setEditor] = useState<GrimoireEntry | 'new' | null>(null);
  const [remove, setRemove] = useState<LibraryItem | null>(null);
  const [openItem, setOpenItem] = useState<LibraryItem | null>(null);
  const [folders, setFolders] = useState<LibraryItem | 'browse' | null>(null);
  const [result, setResult] = useState<{ query: string; data: Batch } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const reflectionShelf = shadowView && !term && !starred && !collection;
  const refresh = () => setAttempt((v) => v + 1);
  const query = new URLSearchParams({
    view,
    filter,
    starred: String(starred),
    collection,
    page: String(page),
    search: term,
  }).toString();
  const batch = result?.query === query ? result.data : null;
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 180);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    const stop = new AbortController();
    setLoadError('');
    fetch('/api/grimoire/saved?' + query, { signal: stop.signal, cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data: Batch = await r.json();
        if (!stop.signal.aborted) setResult({ query, data });
      })
      .catch(() => {
        if (!stop.signal.aborted) {
          setResult(null);
          setLoadError('Couldn’t load your Grimoire.');
        }
      });
    return () => stop.abort();
  }, [query, attempt]);
  useEffect(() => {
    const recheck = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const timer = setInterval(recheck, 60000);
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, []);
  function navigate(changes: Record<string, string>, replace = false) {
    const next = new URLSearchParams({
      view,
      type: filter,
      ...(starred ? { starred: 'true' } : {}),
      ...(collection ? { collection } : {}),
      ...changes,
    });
    if (next.get('view') === 'all') next.delete('view');
    if (next.get('type') === 'all') next.delete('type');
    for (const key of ['starred', 'collection', 'page'])
      if (!next.get(key) || next.get(key) === 'false' || (key === 'page' && next.get(key) === '1'))
        next.delete(key);
    setParams(next, { replace });
  }
  async function edit(id: number, signal?: AbortSignal) {
    setActionError('');
    try {
      const r = await fetch('/api/grimoire/' + id, { cache: 'no-store', signal });
      if (!r.ok) throw Error();
      const entry = await r.json();
      if (signal?.aborted) return;
      setEditor(entry);
      setOpenItem(null);
    } catch {
      if (!signal?.aborted) setActionError('Couldn’t open this entry. Try again.');
    }
  }
  const entryId = Number(params.get('entry'));
  useEffect(() => {
    if (!Number.isSafeInteger(entryId) || entryId < 1) return;
    const stop = new AbortController();
    void edit(entryId, stop.signal);
    return () => stop.abort();
  }, [entryId]);
  async function save(data: Partial<GrimoireEntry>) {
    const existing = editor && editor !== 'new';
    const r = await fetch('/api/grimoire' + (existing ? '/' + editor.id : ''), {
      method: existing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!r.ok) throw Error();
    if (!existing) {
      setSearch('');
      setTerm('');
      navigate({ view: 'entries', type: 'all', starred: '', collection: '' });
    }
    refresh();
  }
  const narrowed = filter !== 'all' || starred || !!collection || !!term;
  return (
    <main className="grim-library">
      <Helmet>
        <title>My Grimoire — Spellful</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <header className="grim-head">
        <div className="grim-heading">
          <span className="grim-seal">
            <BookOpen size={24} />
          </span>
          <div className="min-w-0">
            <h1>
              <img
                src={grimoireWordmark}
                alt="Grimoire"
                width={820}
                height={160}
                className="block h-auto w-[clamp(9rem,36vw,14rem)] max-w-full"
              />
            </h1>
            <p>
              <LockKeyhole size={13} />
              Only you
            </p>
          </div>
        </div>
        <Button className="grim-new gold-action" onClick={() => setEditor('new')}>
          <Plus size={17} />
          New entry
        </Button>
      </header>
      <div className="grim-toolbar">
        <label className="grim-search">
          <Search size={18} />
          <input
            type="search"
            aria-label="Search your Grimoire"
            placeholder="Search your Grimoire"
            value={search}
            maxLength={200}
            onChange={(e) => {
              setSearch(e.target.value);
              if (page > 1) navigate({ page: '1' }, true);
            }}
          />
        </label>
        <button
          className="grim-filter"
          aria-expanded={filterOpen}
          aria-controls="grim-filter-panel"
          onClick={() => setFilterOpen(!filterOpen)}
        >
          <SlidersHorizontal size={17} />
          Filter{(filter !== 'all' || starred) && <span aria-label="Active filters">•</span>}
        </button>
      </div>
      {filterOpen && (
        <section id="grim-filter-panel" className="grim-filter-panel">
          <label>
            Type
            <select value={filter} onChange={(e) => navigate({ type: e.target.value })}>
              {filter === 'posts' && <option value="posts">Posts & replies</option>}
              {filter === 'entries' && <option value="entries">Grimoire entries</option>}
              {filters.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button aria-pressed={starred} onClick={() => navigate({ starred: String(!starred) })}>
            <Star size={16} fill={starred ? 'currentColor' : 'none'} />
            Starred
          </button>
          <Link to="/grimoire?sparks=favorite">Liked posts</Link>
        </section>
      )}
      <nav className="grim-tabs" aria-label="Grimoire views">
        {Object.entries(views).map(([key, label]) => (
          <button
            key={key}
            aria-current={key === view && !shadowView ? 'page' : undefined}
            onClick={() => navigate({ view: key, type: 'all', starred: '', collection: '' })}
          >
            {label}
          </button>
        ))}
        <button aria-current={shadowView ? 'page' : undefined} onClick={() => navigate({ view: 'entries', type: 'shadow-work', starred: '', collection: '' })}>
          Shadow Work
        </button>
      </nav>
      {shadowView && <Link className="grim-shadow-practice" to="/shadow-work">Open a guided reflection</Link>}
      <div className="grim-list-head">
        <h2>
          {collection
            ? batch?.collectionName || 'Collection'
            : term
              ? 'Search results'
              : starred
                ? 'Starred'
                : view === 'all'
                  ? 'Recently added'
                  : shadowView ? 'Shadow work reflections' : views[view]}
        </h2>
        <div>
          {collection && (
            <button aria-label="Clear collection" onClick={() => navigate({ collection: '' })}>
              <X size={17} />
            </button>
          )}
          <button onClick={() => setFolders('browse')}>
            <Folder size={17} />
            Collections
          </button>
          <button aria-label="Grimoire help" onClick={() => setWelcome(true)}>
            <CircleHelp size={18} />
          </button>
        </div>
      </div>
      {actionError && <p role="alert">{actionError}</p>}
      {loadError ? (
        <p role="alert">
          {loadError}{' '}
          <button className="underline" onClick={refresh}>
            Retry
          </button>
        </p>
      ) : !batch ? (
        <p role="status">Loading Grimoire…</p>
      ) : batch.items.length ? (
        <ul className="grim-cards">
          {batch.items.map((item) => (
            <GrimoireCard
              key={item.kind + ':' + item.id}
              item={item}
              onRead={() => setOpenItem(item)}
              onOrganize={() => setFolders(item)}
              onEdit={() => void edit(item.id)}
              onDelete={() => setRemove(item)}
              onStar={async () => {
                await organize({ action: 'star', kind: item.kind, id: item.id, enabled: !item.starred });
                refresh();
              }}
              onUnsave={async () => {
                await unsaveItem(item);
                refresh();
              }}
            />
          ))}
        </ul>
      ) : (
        <section className="grim-empty">
          <BookOpen size={26} />
          <h2>
            {narrowed
              ? (reflectionShelf ? 'Your reflections will appear here' : 'No matching items')
              : view === 'entries'
                ? 'Write your first entry'
                : view === 'saved'
                  ? 'Your saved items will appear here'
                  : 'Your Book of Shadows awaits'}
          </h2>
          <p>
            {collection
              ? 'Use an item’s options to add it to this collection.'
              : narrowed
                ? (reflectionShelf ? 'Choose a guided reflection and save any words you want to return to.' : 'Try another search or clear your filters.')
                : view === 'entries'
                  ? 'Record a reflection, spell, or ritual in your own words.'
                  : 'Bookmark a Coven reply, save a reading, or bring a spell here from Explore.'}
          </p>
          {reflectionShelf ? null : narrowed ? (
            <Button
              variant="outline"
              onClick={() => {
                setSearch('');
                setTerm('');
                navigate({ type: 'all', starred: '', collection: '' });
              }}
            >
              Clear filters
            </Button>
          ) : view === 'entries' ? (
            <Button onClick={() => setEditor('new')}>Write an entry</Button>
          ) : (
            <Link to="/explore">Explore Spellful</Link>
          )}
        </section>
      )}
      {(page > 1 || batch?.hasMore) && (
        <nav className="grim-pager" aria-label="Library pages">
          {page > 1 && <button onClick={() => navigate({ page: String(page - 1) })}>Previous</button>}
          {batch?.hasMore && <button onClick={() => navigate({ page: String(page + 1) })}>Next</button>}
        </nav>
      )}
      <OfflineGuidesLink />
      <FolkloreLink description="Find sourced stories and save them to your private Grimoire as journal entries." />
      {welcome && <GrimoireWelcomeFlow onComplete={() => setWelcome(false)} />}
      {editor && (
        <EntryFormDialog
          open
          initial={editor === 'new' ? null : editor}
          onClose={() => setEditor(null)}
          onSave={save}
        />
      )}
      {folders && (
        <GrimoireCollections
          item={folders === 'browse' ? null : folders}
          onChange={refresh}
          onClose={() => setFolders(null)}
          onSelect={(id) => {
            setSearch('');
            setTerm('');
            navigate({ view: 'all', type: 'all', starred: '', collection: String(id) });
            setFolders(null);
          }}
        />
      )}
      {openItem && (
        <GrimoireReader
          item={openItem}
          items={batch?.items ?? [openItem]}
          onTurn={setOpenItem}
          onClose={() => setOpenItem(null)}
          onEdit={() => void edit(openItem.id)}
        />
      )}
      {remove && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v && !deleting) setRemove(null);
          }}
        >
          <DialogContent className="grim-dialog">
            <DialogHeader>
              <DialogTitle>Delete entry?</DialogTitle>
              <DialogDescription>This will delete “{remove.title}” from your Grimoire.</DialogDescription>
            </DialogHeader>
            <div className="flex gap-3">
              <Button variant="outline" disabled={deleting} onClick={() => setRemove(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    const r = await fetch('/api/grimoire/' + remove.id, { method: 'DELETE' });
                    if (!r.ok) throw Error();
                    setRemove(null);
                    refresh();
                  } catch {
                    setActionError('Couldn’t delete this entry. Try again.');
                    setRemove(null);
                  } finally {
                    setDeleting(false);
                  }
                }}
              >
                Delete entry
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </main>
  );
}
