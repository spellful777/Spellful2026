import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { PeerSafety } from '@/components/PeerSafety';
import { profileAvatar } from '@/lib/default-avatars';
import { maxNoteLength, type MessagingNote, type NoteMember } from '@/lib/messaging-notes';
import { uploadedMediaUrl } from '@/lib/native-api';

type Member = Omit<NoteMember, 'note' | 'online'>;
type Props = {
  user: Pick<Member, 'id'> & Partial<Member>;
  onMessage: (member: Member) => void | Promise<void>;
};

const endpoint = '/api/messaging/notes';
const displayName = (member: Member) => member.name?.trim() || member.username || 'Member';

export default function NotesRail(props: Props) {
  return <MemberNotes key={props.user.id} {...props} />;
}

function MemberNotes({ user, onMessage }: Props) {
  const [members, setMembers] = useState<NoteMember[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, select] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const clockOffset = useRef(0);

  const load = useCallback(async () => {
    if (document.hidden) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch(endpoint, { credentials: 'include', cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (data.viewer !== user.id || !Number.isFinite(data.now) || !Array.isArray(data.members)) throw new Error();
      clockOffset.current = data.now - Date.now();
      setMembers(data.members);
      setFailed(false);
    } catch {
      if (!controller.signal.aborted) {
        setMembers([]);
        setFailed(true);
      }
    }
  }, [user.id]);

  useEffect(() => {
    function resetFriends() {
      // Hide previous friends immediately, even if the refresh fails or runs in a background tab.
      request.current?.abort();
      setMembers(rows => rows?.filter(member => member.id === user.id) ?? null);
      select(id => id === user.id ? id : null);
      void load();
    }
    void load();
    const refresh = window.setInterval(load, 120_000);
    document.addEventListener('visibilitychange', load);
    window.addEventListener('online', load);
    window.addEventListener('spellful:peer-safety', resetFriends);
    window.addEventListener('spellful:coven-changed', resetFriends);
    return () => {
      request.current?.abort();
      clearInterval(refresh);
      document.removeEventListener('visibilitychange', load);
      window.removeEventListener('online', load);
      window.removeEventListener('spellful:peer-safety', resetFriends);
      window.removeEventListener('spellful:coven-changed', resetFriends);
    };
  }, [user.id, load]);

  useEffect(() => {
    if (!members) return;
    const expires = Math.min(...members.map(member => member.note?.expiresAt ?? Infinity));
    if (!Number.isFinite(expires)) return;
    const timer = setTimeout(() => {
      const now = Date.now() + clockOffset.current;
      setMembers(rows => rows?.map(member =>
        member.note && member.note.expiresAt <= now ? { ...member, note: null } : member) ?? null);
    }, Math.max(0, expires - clockOffset.current - Date.now()));
    return () => clearTimeout(timer);
  }, [members]);

  const me = members?.find(member => member.id === user.id) ?? {
    id: user.id, name: user.name ?? null, image: user.image ?? null, username: user.username ?? null,
    online: false, note: null,
  };
  const friends = members?.filter(member => member.id !== user.id) ?? [];
  const selected = friends.find(member => member.id === selectedId);
  const editing = selectedId === user.id;
  const length = [...draft].length;

  useEffect(() => {
    if (!editing && selectedId && !selected?.note) select(null);
  }, [editing, selectedId, selected?.note]);

  function message({id, name, username, image}: Member) {
    // Keep transient notes out of conversation state.
    select(null);
    void onMessage({id, name, username, image});
  }

  function open(member: NoteMember) {
    setDraft(member.id === user.id ? member.note?.text ?? '' : '');
    select(member.id);
    setError('');
  }

  async function save(text: string | null) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(endpoint, {
        method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, text }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || 'Could not save your note. Try again.');
        return;
      }
      // A refresh started before this write must not resurrect an old note.
      request.current?.abort();
      const note: MessagingNote | null = result.note;
      setMembers(rows => [{ ...me, note }, ...(rows ?? []).filter(row => row.id !== user.id)]);
      select(null);
      setDraft('');
    } catch {
      setError('Could not save your note. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!members) return (
    <div role="status" aria-label="Loading notes" className="flex shrink-0 gap-3 overflow-hidden px-4 py-2 motion-safe:animate-pulse">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex w-20 shrink-0 flex-col items-center gap-2">
          <span className="mt-3 h-5 w-16 rounded-full bg-muted/60" />
          <span className="size-16 rounded-full bg-muted" />
          <span className="h-3 w-12 rounded-full bg-muted/60" />
        </div>
      ))}
    </div>
  );

  return (
    <section aria-label="Friends and notes" className="min-w-0 shrink-0">
      <div className="flex gap-3 overflow-x-auto overscroll-x-contain px-4 py-2 scrollbar-none">
        {[me, ...friends].map(member => {
          const own = member.id === user.id;
          const name = displayName(member);
          const note = member.note?.text;
          const bubble = own ? note || 'Your note' : note;
          return (
            <div key={member.id} className="relative flex w-20 shrink-0 flex-col items-center pt-10">
              {bubble && (
                <button type="button" onClick={() => open(member)}
                  aria-label={own ? 'Your note' : `Read ${name}’s note`}
                  className="absolute bottom-[5.25rem] z-10 max-w-full rounded-2xl border border-border/60 bg-card px-2 py-1 text-xs text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                  <span dir="auto" className="line-clamp-2 break-words leading-[14px]">{bubble}</span>
                  <span className="absolute -bottom-1 left-5 size-1.5 rounded-full bg-card" />
                  <span className="absolute -bottom-2 left-4 size-1 rounded-full bg-card" />
                </button>
              )}
              <button type="button" onClick={() => own ? open(member) : message(member)}
                aria-label={own ? (note ? 'Edit your note' : 'Add a note') : `Message ${name}${member.online ? ', online now' : ''}`}
                className="group flex w-full flex-col items-center gap-1.5 rounded-lg focus-visible:ring-2 focus-visible:ring-ring">
                <span className="relative">
                  <Avatar className="size-16 border border-border/60 group-hover:ring-1 group-hover:ring-primary/60">
                    <AvatarImage src={uploadedMediaUrl(profileAvatar(member.image))} alt="" className="object-cover" />
                    <AvatarFallback className="font-serif text-lg">{name.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  {own ? (
                    <span className="absolute bottom-0 right-0 rounded-full border-2 border-background bg-primary p-0.5 text-primary-foreground">
                      <Plus className="size-3.5" strokeWidth={3} aria-hidden="true" />
                    </span>
                  ) : member.online && (
                    <span className="absolute bottom-0.5 right-0.5 size-3.5 rounded-full border-2 border-background bg-success" />
                  )}
                </span>
                <span className="w-full truncate text-center text-xs text-muted-foreground">{own ? 'You' : name.split(/\s+/)[0]}</span>
              </button>
            </div>
          );
        })}
        {failed && <button type="button" onClick={() => void load()} className="shrink-0 self-center p-2 text-xs text-muted-foreground underline">Retry notes</button>}
      </div>
      <Dialog open={editing || !!selected?.note} onOpenChange={value => { if (!value && !busy) select(null); }}>
        <DialogContent overlayClassName="z-[70]" className="z-[71] max-h-[85dvh] w-[92vw] max-w-sm overflow-y-auto rounded-2xl">
          {editing ? (
            <>
              <DialogTitle>Your note</DialogTitle>
              <DialogDescription>
                Visible for 24 hours to Coven friends who can see your profile and exchange messages with you. Spellful can read notes.
              </DialogDescription>
              <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void save(draft.trim()); }}>
                <input aria-label="Note text" placeholder="Today’s pull, mood, or intention…" value={draft}
                  disabled={busy} maxLength={2 * maxNoteLength} onChange={event => setDraft(event.target.value)}
                  className="w-full rounded-xl border border-border bg-muted/50 px-3 py-3 text-base focus-visible:ring-2 focus-visible:ring-ring" />
                <span className={`text-right text-xs ${length > maxNoteLength ? 'text-destructive' : 'text-muted-foreground'}`}>
                  {length}/{maxNoteLength}
                </span>
                {error && <p role="alert" className="text-sm">{error}</p>}
                <Button type="submit" disabled={busy || !draft.trim() || length > maxNoteLength}>{me.note ? 'Update note' : 'Share note'}</Button>
                {me.note && <Button type="button" variant="ghost" disabled={busy} onClick={() => void save(null)}>Remove note</Button>}
              </form>
            </>
          ) : selected?.note && (
            <>
              <DialogTitle className="break-words pr-5">{displayName(selected)}’s note</DialogTitle>
              <DialogDescription dir="auto" className="break-words text-base text-foreground">{selected.note.text}</DialogDescription>
              <div className="flex items-center justify-between gap-2">
                <PeerSafety userId={selected.id} />
                <Button onClick={() => message(selected)}>Reply in Messages</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
