import { useEffect, useState } from 'react';
import { Folder, Check, Plus } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { LibraryItem } from './GrimoireSaved';

export async function organize(action: object) {
  const result = await fetch('/api/grimoire/organize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(action),
  });
  if (!result.ok) throw Error('Could not update Grimoire');
  return result.json();
}
type Collection = { id: number; name: string; containsItem: number };
export function GrimoireCollections({
  item,
  onClose,
  onSelect,
  onChange,
}: {
  item: LibraryItem | null;
  onClose: () => void;
  onSelect: (id: number) => void;
  onChange: () => void;
}) {
  const [rows, setRows] = useState<Collection[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    fetch('/api/grimoire/organize' + (item ? '?kind=' + item.kind + '&id=' + item.id : ''), {
      signal: stop.signal,
      cache: 'no-store',
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!stop.signal.aborted) setRows(data.collections);
      })
      .catch(() => {
        if (!stop.signal.aborted) setError('Couldn’t load your collections.');
      });
    return () => stop.abort();
  }, [item, attempt]);
  async function update(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch {
      setError('Couldn’t update your collections. Try again.');
    } finally {
      setBusy(false);
    }
  }
  async function membership(id: number, enabled: boolean) {
    if (!item) return;
    await organize({ action: 'membership', collection: id, kind: item.kind, id: item.id, enabled });
    onChange();
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="grim-dialog">
        <DialogHeader>
          <DialogTitle>{item ? 'Organize in collections' : 'Collections'}</DialogTitle>
          <DialogDescription>
            {item
              ? 'Choose the private collections for this item.'
              : 'Keep entries and saves together by theme.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || busy) return;
            void update(async () => {
              const collection: Collection = await organize({ action: 'create', name: name.trim() });
              if (item) await membership(collection.id, true);
              setName('');
              setAttempt((v) => v + 1);
            });
          }}
        >
          <Input
            aria-label="Collection name"
            placeholder="Collection name"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" disabled={busy || !name.trim()}>
            <Plus size={16} />
            Create
          </Button>
        </form>
        {error && (
          <p role="alert">
            {error}{' '}
            <button
              className="underline"
              onClick={() => {
                setError('');
                setAttempt((v) => v + 1);
              }}
            >
              Retry
            </button>
          </p>
        )}
        <ul className="grim-folders">
          {rows?.map((row) => (
            <li key={row.id}>
              <button
                disabled={busy}
                aria-pressed={item ? !!row.containsItem : undefined}
                onClick={() => {
                  if (!item) {
                    onSelect(row.id);
                    return;
                  }
                  void update(async () => {
                    const enabled = !row.containsItem;
                    await membership(row.id, enabled);
                    setRows(
                      (list) =>
                        list?.map((c) => (c.id === row.id ? { ...c, containsItem: Number(enabled) } : c)) ??
                        null,
                    );
                  });
                }}
              >
                <Folder size={18} />
                {row.name}
                {item && !!row.containsItem && <Check size={16} />}
              </button>
            </li>
          ))}
        </ul>
        {rows?.length === 0 && (
          <p className="text-sm text-muted-foreground">Create your first collection above.</p>
        )}
        {!rows && !error && <p role="status">Loading collections…</p>}
        {item && (
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Done
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
