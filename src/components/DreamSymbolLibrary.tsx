import { ResourceFeedShare } from '@/components/ResourceFeedShare';
import { useMemo, useState } from 'react';
import { dream_journal } from 'virtual:content';
import { Link } from 'react-router';
import { BookOpen, ChevronDown, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import dreamSymbolLibraryWordmark from '@/assets/dream-symbol-library-wordmark.webp';
import { categories, dreamSymbols, findSymbols, SOURCED, traditions, type DreamSymbol } from '@/lib/dream-symbols';

const PAGE_SIZE = 20;
const featuredNames = ['Snake', 'Death', 'Visit from Someone Who Died', 'Flying', 'Water', 'Teeth Falling Out', 'Butterfly', 'Being Chased', 'Moon', 'House', 'Spider', 'Funeral'];
const featuredOrder = new Map(featuredNames.map((name, i) => [name, i]));
const browseOrder = [...dreamSymbols].sort((a, b) =>
  (featuredOrder.get(a.name) ?? featuredNames.length) - (featuredOrder.get(b.name) ?? featuredNames.length));

export function SymbolReading({ symbol }: { symbol: DreamSymbol }) {
  return (
    <div className="space-y-5">
      <p className="leading-relaxed text-foreground">{symbol.reflection}</p>
      <ResourceFeedShare path={'/dream-symbols/' + symbol.slug} title={symbol.name + ' · Dream Symbol Library'} />
      {symbol.notes.length > 0 && (
        <div className="space-y-4 border-l-2 border-primary/40 pl-4">
          {symbol.notes.map(note => (
            <section key={note.text} className="space-y-1">
              <p className="text-xs font-medium tracking-wide text-muted-foreground">{note.kind}</p>
              <h3 className="font-semibold text-foreground">{note.tradition}</h3>
              <p className="leading-relaxed text-card-foreground">{note.text}</p>
              <a href={note.url} target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-sm text-primary underline underline-offset-4">{note.sourceTitle}</a>
            </section>
          ))}
        </div>
      )}
      <div className="rounded-lg bg-muted/60 px-4 py-3">
        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold"><BookOpen aria-hidden="true" size={15} /> Journal prompt</h3>
        <p className="leading-relaxed">{symbol.prompt}</p>
      </div>
    </div>
  );
}

function BrowseFilter({ label, value, onChange, options, defaultLabel }: {
  label: string; value: string; onChange: (value: string) => void;
  options: { value: string; label: string }[]; defaultLabel: string;
}) {
  return (
    <label className="block min-w-0 text-sm font-medium">
      {label}
      <span className="relative mt-1 block">
        <select value={value} onChange={event => onChange(event.target.value)}
          className="h-11 w-full appearance-none truncate rounded-lg border border-border bg-card pl-3 pr-9 text-base text-foreground focus-visible:outline-primary">
          <option value="">{defaultLabel}</option>
          {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-primary" />
      </span>
    </label>
  );
}

const categoryOptions = categories.map(value => ({ value, label: value }));
const traditionOptions = [
  { value: SOURCED, label: 'All entries with sources' },
  ...traditions.map(value => ({ value, label: value })),
];

export default function DreamSymbolLibrary({ inJournal = false }: { inJournal?: boolean }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [tradition, setTradition] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const filtered = Boolean(query.trim() || category || tradition);
  const matches = useMemo(() => filtered ? findSymbols(query, category, tradition) : browseOrder, [filtered, query, category, tradition]);
  const Heading = inJournal ? 'h2' : 'h1';
  function changeFilter(setter: (value: string) => void, value: string) {
    setter(value);
    setVisible(PAGE_SIZE);
  }
  function clearFilters() {
    setQuery('');
    setCategory('');
    setTradition('');
    setVisible(PAGE_SIZE);
  }
  return (
    <section aria-label="Dream Symbol Library" className="space-y-5">
      <header>
        <Heading className="mx-auto mb-3 w-full max-w-md sm:max-w-lg">
          <img
            src={dreamSymbolLibraryWordmark}
            alt={dream_journal.symbolLibrary.heading}
            width={2172}
            height={724}
            className="block h-auto w-full"
          />
        </Heading>
        <p className="mt-2 max-w-prose leading-relaxed text-muted-foreground">
          Explore {dreamSymbols.length} dream symbols. {dream_journal.symbolLibrary.disclaimer}
        </p>
      </header>
      <div className="space-y-3">
        <div className="relative">
          <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Search dream symbols" value={query}
            onChange={event => changeFilter(setQuery, event.target.value)}
            placeholder="Search a symbol, dream, or tradition" className="h-12 rounded-lg bg-card pl-10 text-base md:text-base" />
        </div>
        <div className="grid gap-3 min-[420px]:grid-cols-2">
          <BrowseFilter label="Category" defaultLabel="All categories" value={category} options={categoryOptions} onChange={value => changeFilter(setCategory, value)} />
          <BrowseFilter label="Cultural tradition" defaultLabel="All entries" value={tradition} options={traditionOptions} onChange={value => changeFilter(setTradition, value)} />
        </div>
      </div>
      <div className="flex min-h-8 items-center justify-between gap-3">
        <p role="status" className="text-sm text-muted-foreground">{matches.length} {matches.length === 1 ? 'symbol' : 'symbols'}</p>
        {filtered && <button onClick={clearFilters} className="min-h-11 px-2 text-sm text-primary underline underline-offset-4">Clear filters</button>}
      </div>
      {matches.length === 0 && <p className="rounded-lg border border-border p-4">No matching symbols. Try a shorter phrase or choose a different category or tradition.</p>}
      <div className="space-y-2">
        {matches.slice(0, visible).map(symbol => (
          <details key={symbol.slug} className="group rounded-xl border border-border bg-card open:border-primary/50">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">
                <span className="block text-lg font-semibold text-foreground">{symbol.name}</span>
                <span className="block text-sm text-muted-foreground">{symbol.themes.join(' · ')}</span>
              </span>
              <ChevronDown size={17} aria-hidden="true" className="shrink-0 text-primary group-open:rotate-180" />
            </summary>
            <div className="space-y-4 border-t border-border px-4 py-4">
              <SymbolReading symbol={symbol} />
              <Link to={'/dream-symbols/' + symbol.slug} aria-label={'Open full entry for ' + symbol.name}
                className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Open full entry</Link>
            </div>
          </details>
        ))}
      </div>
      {matches.length > visible && <Button type="button" variant="outline" className="min-h-11 w-full"
        onClick={() => setVisible(count => count + PAGE_SIZE)}>Show {Math.min(PAGE_SIZE, matches.length - visible)} more symbols</Button>}
    </section>
  );
}
