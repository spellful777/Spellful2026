import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nativeFeel } from '@/lib/spell-native';
import {
  SensoryProvider, feel, getSensory, pauseAmbience, playAmbience, updateSensory, useAmbiencePlaying,
} from './sensory';

vi.mock('@/lib/spell-native', () => ({ nativeFeel: vi.fn() }));

const stop = vi.fn();
const start = vi.fn();
const close = vi.fn(async () => {});
class TestAudio {
  state = 'running';
  close = close;
  createBuffer = (_channels: number, size: number) => ({ getChannelData: () => new Float32Array(size) });
  createBufferSource = () => ({ start, stop, disconnect: vi.fn(), connect: vi.fn() });
}

function Playback() {
  return <span>{useAmbiencePlaying() ? 'Playing' : 'Paused'}</span>;
}

function screenFor(id?: string) {
  return <SensoryProvider viewerId={id}><Playback /></SensoryProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('AudioContext', TestAudio);
  Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { hasBeenActive: true } });
  localStorage.clear();
  updateSensory({
    reduced: false, haptics: true, intensity: 'light', animations: true,
    motion: false, sound: false, ambience: 'off',
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'userActivation');
  vi.restoreAllMocks();
  localStorage.clear();
  document.documentElement.classList.remove('reduce-motion');
});

describe('sensory preferences', () => {
  it('uses the selected intensity and skips disabled feedback', () => {
    render(screenFor('a'));
    updateSensory({ haptics: false });
    feel('shuffle');
    expect(nativeFeel).not.toHaveBeenCalled();
    updateSensory({ haptics: true, intensity: 'strong' });
    feel('reveal');
    expect(nativeFeel).toHaveBeenCalledWith('reveal', 'strong');
    expect(start).not.toHaveBeenCalled();
  });

  it('preserves choices while Accessibility overrides them', () => {
    render(screenFor('a'));
    updateSensory({ motion: true, reduced: true });
    expect(localStorage.getItem('spellful-reduced-motion')).toBe('true');
    expect(getSensory()).toMatchObject({ animations: false, motion: false, reduced: true });
    expect(document.documentElement.dataset.sensory).toBe('reduced');
    updateSensory({ reduced: false });
    expect(getSensory()).toMatchObject({ animations: true, motion: true, reduced: false });
  });

  it('respects a system motion preference even when the app switch is off', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(screenFor('a'));
    updateSensory({ reduced: false, motion: true, animations: true });
    expect(getSensory()).toMatchObject({ animations: false, motion: false, reduced: true });
  });

  it('does not autoplay a saved scene and releases audio on sign out', async () => {
    updateSensory({ ambience: 'rain' });
    const view = render(screenFor('a'));
    expect(view.getByText('Paused')).toBeTruthy();
    expect(start).not.toHaveBeenCalled();
    await act(async () => { expect(await playAmbience()).toBe(true); });
    expect(view.getByText('Playing')).toBeTruthy();
    view.rerender(screenFor());
    expect(view.getByText('Paused')).toBeTruthy();
    expect(stop).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
  });

  it('pauses when hidden and stays silent on return', async () => {
    updateSensory({ ambience: 'fire' });
    const view = render(screenFor('a'));
    await act(async () => { await playAmbience(); });
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    hidden.mockReturnValue(false);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(view.getByText('Paused')).toBeTruthy();
    expect(start).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('cancels a pending Play even when the audio device takes time to wake up', async () => {
    vi.stubGlobal('AudioContext', class extends TestAudio {
      state = 'suspended';
      async resume() { this.state = 'running'; }
    });
    updateSensory({ ambience: 'night' });
    render(screenFor('a'));
    const pending = playAmbience();
    pauseAmbience();
    expect(await pending).toBe(false);
    expect(start).not.toHaveBeenCalled();
  });
});
