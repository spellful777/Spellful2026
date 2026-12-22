import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GuidedPractice } from './GuidedPractice';
import { feel } from '@/lib/sensory';
import { setRitualActivity } from '@/lib/spell-native';

vi.mock('@/lib/sensory', () => ({
  feel: vi.fn(),
  useSensory: () => ({ animations: false, reduced: true }),
}));
vi.mock('@/lib/spell-native', () => ({ setRitualActivity: vi.fn() }));

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1000);
  render(<GuidedPractice question="What will you carry forward?" />);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

it('requires a sustained touch and cancels a broken hold', () => {
  const wick = screen.getByRole('button', { name: 'Light candle' });
  const press = () => fireEvent.pointerDown(wick, { button: 0, pointerType: 'touch', isPrimary: true });
  press();
  advance(400);
  fireEvent.pointerCancel(wick);
  advance(1000);
  expect(feel).not.toHaveBeenCalled();
  press();
  advance(850);
  expect(feel).toHaveBeenCalledTimes(1);
  expect(feel).toHaveBeenCalledWith('light');
  expect(screen.getByText('Your candle is lit')).toBeTruthy();
});

it('keeps the timer and cues aligned across pause and early finish', () => {
  click('Light now');
  click('Start breathing');
  expect(setRitualActivity).toHaveBeenLastCalledWith(61000);
  expect(feel).toHaveBeenLastCalledWith('breathIn');
  advance(4000);
  expect(feel).toHaveBeenLastCalledWith('breathOut');
  click('Pause');
  expect(setRitualActivity).toHaveBeenLastCalledWith(null);
  advance(20000);
  expect(screen.getByText('0:56 left')).toBeTruthy();
  click('Resume');
  expect(setRitualActivity).toHaveBeenLastCalledWith(81000);
  advance(6000);
  expect(feel).toHaveBeenLastCalledWith('breathIn');
  click('Finish');
  expect(setRitualActivity).toHaveBeenLastCalledWith(null);
  expect(feel).toHaveBeenLastCalledWith('complete');
  expect(screen.getByText('What will you carry forward?')).toBeTruthy();
});

it('reconciles a background deadline without playing skipped breaths', () => {
  click('Light now');
  click('Start breathing');
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  advance(61000);
  expect(feel).toHaveBeenCalledTimes(2);
  hidden.mockReturnValue(false);
  fireEvent(document, new Event('visibilitychange'));
  expect(feel).toHaveBeenCalledTimes(3);
  expect(feel).toHaveBeenLastCalledWith('complete');
  expect(setRitualActivity).toHaveBeenLastCalledWith(null);
  expect(screen.getByText('Ritual complete')).toBeTruthy();
});

it('stops on cancel and unmount without completion feedback', () => {
  click('Light now');
  click('Start breathing');
  click('Cancel');
  expect(setRitualActivity).toHaveBeenLastCalledWith(null);
  click('Light now');
  click('Start breathing');
  cleanup();
  expect(setRitualActivity).toHaveBeenLastCalledWith(null);
  advance(70000);
  expect(feel).not.toHaveBeenCalledWith('complete');
});

it('preserves the quiet five-minute countdown across a pause without breath cues', () => {
  click('Light now');
  click('Meditate · 5 min');
  expect(setRitualActivity).toHaveBeenLastCalledWith(301000, true);
  expect(screen.getByText('5:00 left')).toBeTruthy();
  advance(10000);
  click('Pause');
  advance(15000);
  expect(screen.getByText('4:50 left')).toBeTruthy();
  click('Resume');
  expect(setRitualActivity).toHaveBeenLastCalledWith(316000, true);
  advance(290000);
  expect(feel).not.toHaveBeenCalledWith('breathIn');
  expect(feel).not.toHaveBeenCalledWith('breathOut');
  expect(feel).toHaveBeenLastCalledWith('complete');
  expect(setRitualActivity).toHaveBeenLastCalledWith(null);
});
