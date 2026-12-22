import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { LibraryItem } from './GrimoireSaved';
import { GrimoireReader } from './GrimoireReader';
import { feel } from '@/lib/sensory';

vi.mock('@/lib/sensory', () => ({
  feel: vi.fn(),
  useSensory: () => ({ animations: false, reduced: true }),
}));
vi.mock('./GrimoireSaved', () => ({
  itemLink: (item: LibraryItem) => item.destination,
  itemTitle: (item: LibraryItem) => item.title,
  ReadingDetail: ({ item }: { item: LibraryItem }) => <p>{item.detail?.content}</p>,
}));

const first: LibraryItem = {
  kind: 'entry', id: 1, title: 'One', savedAt: '2026-01-01', destination: null,
  detail: { content: 'First page' }, starred: false, ownEntry: true,
};
const items: LibraryItem[] = [
  first,
  { ...first, kind: 'post', destination: '/community/post/1' },
  { ...first, kind: 'ritual', title: 'Two', detail: { content: 'Second page' } },
];

function Book() {
  const [item, setItem] = useState(first);
  return <GrimoireReader item={item} items={items} onTurn={setItem} onEdit={vi.fn()} onClose={vi.fn()} />;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('skips linked pages, respects boundaries and works with keys and buttons', () => {
  render(<Book />);
  const previous = screen.getByRole('button', { name: 'Previous page' });
  fireEvent.click(previous);
  expect(feel).not.toHaveBeenCalled();
  fireEvent.keyDown(previous, { key: 'ArrowRight' });
  expect(screen.getByText('Second page')).toBeTruthy();
  expect(screen.getByRole('article').getAttribute('data-turn')).toBe('0');
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(feel).toHaveBeenCalledTimes(1);
  fireEvent.click(previous);
  expect(screen.getByText('First page')).toBeTruthy();
  expect(feel).toHaveBeenLastCalledWith('page');
});

it('ignores vertical scrolling and accepts a horizontal swipe', () => {
  render(<Book />);
  const page = screen.getByRole('article');
  const pointer = { pointerType: 'touch', pointerId: 4, isPrimary: true };
  fireEvent.pointerDown(page, { ...pointer, clientX: 120, clientY: 0 });
  fireEvent.pointerUp(page, { ...pointer, clientX: 60, clientY: 90 });
  expect(feel).not.toHaveBeenCalled();
  fireEvent.pointerDown(page, { ...pointer, clientX: 120, clientY: 0 });
  fireEvent.pointerUp(page, { ...pointer, clientX: 50, clientY: 10 });
  expect(screen.getByText('Second page')).toBeTruthy();
});
