import { useCallback, useEffect, useMemo, useState } from 'react';

type Summary = {
  id: number;
  unreadCount: number;
  isArchived?: boolean;
  lastMessage: { id?: number; createdAt: string } | null;
};

type ReadPosition = { throughId: number; createdAt: string };
type Reminders = Record<number, true | undefined>;

function loadReminders(key: string): Reminders {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(ids)) {
      return Object.fromEntries(ids.filter(id => Number.isSafeInteger(id) && id > 0).map(id => [id, true]));
    }
  } catch { /* Private browsing may disable storage. */ }
  return {};
}

function isReading(row: Summary, position?: ReadPosition) {
  if (!position) return false;
  if (!row.lastMessage) return true;
  // Group summaries have a timestamp but no message id.
  return row.lastMessage.id != null ? row.lastMessage.id <= position.throughId
    : Date.parse(row.lastMessage.createdAt) <= Date.parse(position.createdAt);
}

// MemberInbox remounts on account change. Keep pending changes separate from
// server rows so a poll or rollback cannot reinsert a blocked or deleted peer.
export function useInboxIndicators<D extends Summary, G extends Summary>(
  myId: string, direct: D[], circles: G[],
) {
  const key = 'spellful:messages:reminders:' + encodeURIComponent(myId);
  const [unreadReminders, setReminders] = useState<Reminders>(() => myId ? loadReminders(key) : {});
  const [reading, setReading] = useState<Record<string, ReadPosition>>({});
  const [archiving, setArchiving] = useState<Record<number, boolean | undefined>>({});

  useEffect(() => {
    if (!myId) return;
    try {
      const ids = Object.keys(unreadReminders).map(Number);
      if (ids.length) localStorage.setItem(key, JSON.stringify(ids));
      else localStorage.removeItem(key);
    } catch { /* The reminder is still usable during this session. */ }
  }, [key, myId, unreadReminders]);

  // Local reminders are independent of server-side read receipts.
  const clearUnreadReminder = useCallback((id: number) => {
    setReminders(prev => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  function toggleUnreadReminder(id: number) {
    if (unreadReminders[id]) clearUnreadReminder(id);
    else setReminders(prev => ({ ...prev, [id]: true }));
  }

  const beginRead = useCallback((kind: 'group' | 'direct', id: number, throughId: number, createdAt: string) => {
    const path = kind + id;
    const position = { throughId, createdAt };
    setReading(prev => ({ ...prev, [path]: position }));
    return () => setReading(prev => {
      if (prev[path] !== position) return prev;
      const next = { ...prev };
      delete next[path];
      return next;
    });
  }, []);

  function beginArchive(id: number, value: boolean) {
    setArchiving(prev => ({ ...prev, [id]: value }));
    return () => setArchiving(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  const conversations = useMemo(() => direct.map(row => {
    const count = isReading(row, reading['direct' + row.id]) ? 0 : row.unreadCount;
    const unreadCount = unreadReminders[row.id] ? Math.max(1, count) : count;
    const isArchived = archiving[row.id] ?? row.isArchived;
    return unreadCount === row.unreadCount && isArchived === row.isArchived ? row : { ...row, unreadCount, isArchived };
  }), [direct, reading, archiving, unreadReminders]);

  const groups = useMemo(() => circles.map(row => isReading(row, reading['group' + row.id])
    ? { ...row, unreadCount: 0 } : row), [circles, reading]);

  return { conversations, groups, beginRead, archiving, beginArchive, unreadReminders, toggleUnreadReminder, clearUnreadReminder };
}
