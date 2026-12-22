import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useInboxIndicators } from './useInboxIndicators';

const direct = { id: 3, unreadCount: 2, isArchived: false, lastMessage: { id: 21, createdAt: '2026-01-01T18:00:00Z' } };
const group = { ...direct, lastMessage: { createdAt: direct.lastMessage.createdAt } };

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('rolls back failed archive and read overlays without undoing a new message or a block', () => {
  const { result, rerender } = renderHook(rows => useInboxIndicators('me', rows, [group]), { initialProps: [direct] });
  let finishRead!: () => void;
  let finishArchive!: () => void;
  act(() => {
    finishRead = result.current.beginRead('direct', 3, 21, direct.lastMessage.createdAt);
    finishArchive = result.current.beginArchive(3, true);
  });
  expect(result.current.conversations[0]).toMatchObject({ unreadCount: 0, isArchived: true });
  expect(result.current.groups[0].unreadCount).toBe(2);
  rerender([{ ...direct, unreadCount: 3, lastMessage: { ...direct.lastMessage, id: 22 } }]);
  expect(result.current.conversations[0].unreadCount).toBe(3);
  act(finishRead);
  expect(result.current.conversations[0].unreadCount).toBe(3);
  rerender([]);
  act(finishArchive);
  expect(result.current.conversations).toEqual([]);
});

it('ignores an older read completion and returns to the latest server count after a failed read', () => {
  const { result } = renderHook(() => useInboxIndicators('me', [direct], [group]));
  let first!: () => void;
  let last!: () => void;
  act(() => {
    first = result.current.beginRead('group', 3, 21, group.lastMessage.createdAt);
    last = result.current.beginRead('group', 3, 22, group.lastMessage.createdAt);
  });
  act(first);
  expect(result.current.groups[0].unreadCount).toBe(0);
  act(last);
  expect(result.current.groups[0].unreadCount).toBe(2);
});

it('keeps unread reminders local to the signed-in account and preserves real unread counts', () => {
  const open = (me: string, count = 0) => renderHook(() => useInboxIndicators(me, [{ ...direct, unreadCount: count }], [group]));
  const one = open('one');
  act(() => one.result.current.toggleUnreadReminder(3));
  expect(one.result.current.conversations[0].unreadCount).toBe(1);
  one.unmount();
  expect(open('two').result.current.conversations[0].unreadCount).toBe(0);
  expect(open('one').result.current.conversations[0].unreadCount).toBe(1);
  const updated = open('one', 3);
  act(() => updated.result.current.clearUnreadReminder(3));
  expect(updated.result.current.conversations[0].unreadCount).toBe(3);
  expect(open('one').result.current.conversations[0].unreadCount).toBe(0);
});
