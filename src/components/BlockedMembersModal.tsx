import { notifyPeerSafety } from '@/lib/peer-safety';
import { uploadedMediaUrl } from '@/lib/native-api';
import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface BlockedUser {
  blockedId: string;
  name: string | null;
  username: string | null;
  image: string | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onUnblocked?: () => void;
}

export default function BlockedMembersModal({ open, onClose, onUnblocked }: Props) {
  const [blocked, setBlocked] = useState<BlockedUser[] | null>(null);
  const [unblocking, setUnblocking] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setError('');
    setBlocked(null);
    void fetch('/api/blocks', { credentials: 'include', signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw new Error();
        const data = await r.json() as { blocks?: BlockedUser[] };
        if (!Array.isArray(data.blocks) || data.blocks.some(u => !u.blockedId)) throw new Error();
        if (!controller.signal.aborted) setBlocked(data.blocks);
      })
      .catch(() => { if (!controller.signal.aborted) setError('Could not load blocked members.'); });
    return () => controller.abort();
  }, [open, reload]);

  async function unblock(userId: string) {
    if (unblocking) return;
    setUnblocking(userId);
    setError('');
    try {
      const res = await fetch('/api/blocks/' + encodeURIComponent(userId), { method: 'DELETE', credentials: 'include' });
      if (!res.ok || (await res.json()).ok !== true) throw new Error();
      setBlocked(prev => prev?.filter(u => u.blockedId !== userId) ?? null);
      notifyPeerSafety({userId,action:'unblock'});
      onUnblocked?.();
    } catch {
      setError('Could not unblock this member. Please try again.');
    } finally {
      setUnblocking(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent className="max-h-[85dvh] w-[92vw] max-w-md overflow-y-auto rounded-2xl">
        <DialogTitle className="font-serif">Blocked members</DialogTitle>
        <DialogDescription>Unblocking allows contact again. It won’t restore a Coven connection.</DialogDescription>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!blocked && (error
          ? <Button variant="outline" onClick={() => setReload(v => v + 1)}>Try again</Button>
          : <p role="status">Loading blocked members…</p>)}
        {blocked?.length === 0 && <p className="text-sm">No blocked members</p>}
        {blocked?.map(u => (
          <div key={u.blockedId} className="flex min-w-0 items-center gap-3 rounded-2xl bg-muted p-3">
            {u.image && <img src={uploadedMediaUrl(u.image)} alt="" className="h-10 w-10 rounded-full object-cover" />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{u.name ?? u.username ?? 'Member'}</p>
              {u.username && <p className="truncate text-xs text-muted-foreground">@{u.username}</p>}
            </div>
            <Button variant="outline" disabled={!!unblocking} onClick={() => void unblock(u.blockedId)}>
              {unblocking === u.blockedId ? 'Unblocking…' : 'Unblock'}
            </Button>
          </div>
        ))}
      </DialogContent>
    </Dialog>
  );
}
