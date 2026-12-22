import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { syncRitualProgress } from '@/lib/spell-native';
import WeeklyRitual from './WeeklyRitual';

vi.mock('@/lib/sensory', () => ({feel: vi.fn()}));
vi.mock('@/lib/spell-native', () => ({syncRitualProgress: vi.fn()}));
vi.mock('./GuidedPractice', () => ({GuidedPractice: () => null}));
vi.mock('./CovenConversation', () => ({CovenConversation: () => null}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('keeps weekly challenge progress per viewer and refreshes when the next week starts', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-03-08T23:59:00Z'));
  const view = (viewer: string) => <MemoryRouter><WeeklyRitual viewer={viewer} /></MemoryRouter>;
  const {rerender} = render(view('first'));
  for (const step of screen.getAllByRole('button')) fireEvent.click(step);
  expect(screen.getByText('Weekly challenge complete')).toBeTruthy();
  expect(syncRitualProgress).toHaveBeenLastCalledWith(7);
  rerender(view('second'));
  expect(screen.queryByText('Weekly challenge complete')).toBeNull();
  expect(syncRitualProgress).toHaveBeenLastCalledWith(0);
  rerender(view('first'));
  expect(screen.getByText('Weekly challenge complete')).toBeTruthy();
  vi.setSystemTime(new Date('2026-03-09T00:00:01Z'));
  fireEvent(document, new Event('visibilitychange'));
  expect(screen.queryByText('Weekly challenge complete')).toBeNull();
  expect(syncRitualProgress).toHaveBeenLastCalledWith(0);
});
