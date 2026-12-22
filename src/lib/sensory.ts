import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { nativeFeel } from '@/lib/spell-native';

export type SensoryCue = 'select' | 'shuffle' | 'reveal' | 'runes' | 'like' | 'save' |
  'invite' | 'complete' | 'message' | 'refresh' | 'breathIn' | 'breathOut' | 'page' | 'light' | 'post';

export interface SensorySettings {
  haptics: boolean;
  intensity: 'light' | 'medium' | 'strong';
  sound: boolean;
  animations: boolean;
  motion: boolean;
  ambience: 'off' | 'rain' | 'fire' | 'night';
  reduced: boolean;
}

const storageKey = 'spellful-sensory-v1';
// Share the existing Accessibility preference so there is only one source of truth.
const reducedKey = 'spellful-reduced-motion';
type Preferences = Omit<SensorySettings, 'reduced'>;
const defaultPreferences: Preferences = {
  haptics: true, intensity: 'light', sound: false, animations: true,
  motion: false, ambience: 'off',
};
const defaults: SensorySettings = { ...defaultPreferences, reduced: false };

function readPreferences(): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '{}');
    return {
      haptics: value.haptics !== false,
      intensity: value.intensity === 'medium' || value.intensity === 'strong' ? value.intensity : 'light',
      sound: value.sound === true,
      animations: value.animations !== false,
      motion: value.motion === true,
      ambience: ['rain', 'fire', 'night'].includes(value.ambience) ? value.ambience : 'off',
    };
  } catch {
    return defaultPreferences;
  }
}

function readReduced() {
  try { return localStorage.getItem(reducedKey) === 'true'; }
  catch { return false; }
}

const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

let preferences = readPreferences();
let appReduced = readReduced();
let systemReduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function effectiveSettings(): SensorySettings {
  const reduced = appReduced || systemReduced;
  return {
    ...preferences, reduced,
    animations: preferences.animations && !reduced,
    motion: preferences.motion && !reduced,
  };
}

let snapshot = effectiveSettings();
function publish() {
  snapshot = effectiveSettings();
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.sensory = snapshot.animations ? 'full' : 'reduced';
  }
  for (const notify of listeners) notify();
}

export const getSensory = () => snapshot;
export function useSensory() {
  return useSyncExternalStore(subscribe, getSensory, () => defaults);
}

export function useSystemReducedMotion() {
  return useSyncExternalStore(subscribe, () => systemReduced, () => false);
}

export function updateSensory({ reduced, ...patch }: Partial<SensorySettings>) {
  if (typeof window === 'undefined') return;
  if (reduced !== undefined) {
    appReduced = reduced;
    document.documentElement.classList.toggle('reduce-motion', reduced);
    try { localStorage.setItem(reducedKey, String(reduced)); } catch { /* Session only. */ }
  }
  preferences = { ...preferences, ...patch };
  try { localStorage.setItem(storageKey, JSON.stringify(preferences)); } catch { /* Session only. */ }
  if (patch.ambience !== undefined && patch.ambience !== snapshot.ambience) pauseAmbience();
  if (patch.sound === false) silenceEffects();
  publish();
}

let audio: AudioContext | undefined;
let effects: GainNode | undefined;
let ambient: AudioBufferSourceNode | undefined;
let playbackRequest = 0;
let noise: AudioBuffer | undefined;
let lastCue = -Infinity;

function context() {
  if (document.hidden || navigator.userActivation?.hasBeenActive === false) return;
  if (!audio || audio.state === 'closed') {
    if (!window.AudioContext) return;
    audio = new window.AudioContext();
  }
  return audio;
}

function silenceEffects() {
  effects?.disconnect();
  effects = undefined;
}

export function useAmbiencePlaying() {
  return useSyncExternalStore(subscribe, () => !!ambient, () => false);
}

export function pauseAmbience() {
  playbackRequest++;
  if (!ambient) return;
  ambient.stop();
  ambient.disconnect();
  ambient = undefined;
  publish();
}

function shutdown() {
  pauseAmbience();
  silenceEffects();
  noise = undefined;
  lastCue = -Infinity;
  if (audio && audio.state !== 'closed') void audio.close().catch(() => {});
  audio = undefined;
}

// Build a short mono loop only on Play. No network, repeating timers, or audio files.
function landscape(ctx: AudioContext, kind: Exclude<Preferences['ambience'], 'off'>) {
  const rate = 16000;
  const buffer = ctx.createBuffer(1, rate * 12, rate);
  const samples = buffer.getChannelData(0);
  let low = 0;
  let crackle = 0;
  for (let i = 0; i < samples.length; i++) {
    const white = Math.random() * 2 - 1;
    low += (white - low) * 0.055;
    const t = i / rate;
    if (kind === 'rain') {
      samples[i] = (low * 0.13 + white * 0.018) * (0.87 + 0.13 * Math.cos(Math.PI * t / 3));
    } else if (kind === 'fire') {
      if (Math.random() < 0.00045) crackle = Math.random() * 0.09;
      samples[i] = low * 0.16 + white * crackle;
      crackle *= 0.987;
    } else {
      // Paired cricket calls over a low breeze.
      const pulse = t % 1.5;
      const chirp = pulse < 0.36 ? Math.sin(Math.PI * pulse / 0.09) ** 4 : 0;
      samples[i] = low * 0.06 + chirp * 0.009 * Math.sin(2 * Math.PI * 3650 * t);
    }
    samples[i] *= Math.min(1, i / 160, (samples.length - 1 - i) / 160);
  }
  return buffer;
}

// Playback is deliberately separate from saving a scene. A restored preference,
// storage event, or return from the background must never start a loop.
export async function playAmbience(): Promise<boolean> {
  const kind = preferences.ambience;
  if (kind === 'off') return false;
  const request = ++playbackRequest;
  try {
    const ctx = context();
    if (!ctx) return false;
    if (ctx.state !== 'running') await ctx.resume();
    if (request !== playbackRequest || audio !== ctx || document.hidden ||
        kind !== preferences.ambience || ctx.state !== 'running') return false;
    pauseAmbience();
    const source = ctx.createBufferSource();
    source.buffer = landscape(ctx, kind);
    source.loop = true;
    source.connect(ctx.destination);
    source.start();
    ambient = source;
    publish();
    return true;
  } catch {
    return false;
  }
}

function effect(ctx: AudioContext, cue: SensoryCue) {
  if (!effects) {
    effects = ctx.createGain();
    effects.connect(ctx.destination);
  }
  const output = effects;
  const now = ctx.currentTime;
  function voice(node: AudioScheduledSourceNode, delay: number, attack: number, duration: number, peak: number, filter?: BiquadFilterNode) {
    const start = now + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    if (filter) node.connect(filter).connect(gain);
    else node.connect(gain);
    gain.connect(output);
    node.start(start);
    node.stop(start + duration);
  }
  function bell(hz: number, delay = 0, duration = 0.46, peak = 0.044) {
    const tone = ctx.createOscillator();
    tone.frequency.value = hz;
    voice(tone, delay, 0.009, duration, peak);
  }
  function rustle(delay: number, duration: number, from: number, to: number) {
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const paper = ctx.createBufferSource();
    paper.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, now + delay);
    filter.frequency.exponentialRampToValueAtTime(to, now + delay + duration);
    voice(paper, delay, duration * 0.26, duration, 0.095, filter);
  }

  switch (cue) {
    case 'shuffle':
      for (let i = 0; i < 5; i++) rustle(i * 0.054, 0.12, 2900 - i * 220, 620);
      break;
    case 'page': rustle(0, 0.32, 850, 3900); rustle(0.15, 0.19, 2200, 520); break;
    case 'runes': bell(420, 0, 0.09); bell(586, 0.06, 0.1); bell(352, 0.15, 0.14); break;
    case 'breathIn': rustle(0, 0.92, 260, 1600); break;
    case 'breathOut': rustle(0, 0.92, 1300, 240); break;
    case 'refresh': rustle(0, 0.34, 430, 2100); break;
    case 'reveal': rustle(0, 0.45, 340, 2400); bell(660, 0.12, 0.8); bell(990, 0.21, 0.92, 0.024); break;
    case 'light': rustle(0, 0.16, 1500, 240); bell(1180, 0.05, 0.48, 0.02); break;
    case 'complete': bell(440, 0, 0.76); bell(660, 0.1, 0.76); bell(880, 0.2, 0.9, 0.025); break;
    case 'like': bell(740, 0, 0.18); bell(988, 0.048, 0.25, 0.026); break;
    case 'post': case 'invite': bell(494); bell(740, 0.084); break;
    case 'message': bell(660, 0, 0.22); bell(880, 0.072, 0.22); break;
    case 'save': bell(880, 0, 0.18); bell(660, 0.055, 0.3); break;
    case 'select': bell(580, 0, 0.13, 0.032); break;
  }
}

export function feel(cue: SensoryCue): void {
  if (typeof document === 'undefined' || document.hidden) return;
  const { sound, haptics, intensity } = snapshot;
  const now = performance.now();
  if (now - lastCue < 65 || (!haptics && !sound)) return;
  lastCue = now;
  if (haptics) {
    try {
      nativeFeel(cue, intensity);
      // iOS has no Vibration API. Browsers with no actuator simply stay quiet.
      const ms = { light: 8, medium: 15, strong: 24 }[intensity];
      navigator.vibrate?.(cue === 'complete' || cue === 'reveal' ? [ms, 45, ms] : ms);
    } catch { /* Device or permissions policy blocked vibration. */ }
  }
  if (!sound) return;
  try {
    const ctx = context();
    if (!ctx) return;
    if (ctx.state === 'running') effect(ctx, cue);
    else void ctx.resume().then(() => {
      if (ctx === audio && snapshot.sound && !document.hidden && performance.now() - now < 350) effect(ctx, cue);
    }).catch(() => {});
  } catch { /* Optional feedback must never block the underlying action. */ }
}

export function SensoryProvider({ children, viewerId }: { children: ReactNode; viewerId?: string | null }) {
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    function syncMotion() {
      systemReduced = !!media?.matches;
      appReduced = root.classList.contains('reduce-motion') || readReduced();
      publish();
    }
    function syncStorage(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) {
        preferences = readPreferences();
        if (!preferences.sound) silenceEffects();
        if (preferences.ambience !== snapshot.ambience) pauseAmbience();
        publish();
      }
      if (event.key === reducedKey || event.key === null) {
        root.classList.toggle('reduce-motion', readReduced());
        syncMotion();
      }
    }
    function visibility() {
      if (document.hidden) shutdown();
    }
    // The existing Accessibility page updates the root class in the same tab.
    const observer = new MutationObserver(syncMotion);
    observer.observe(root, { attributeFilter: ['class'] });
    media?.addEventListener?.('change', syncMotion);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', shutdown);
    window.addEventListener('storage', syncStorage);
    syncMotion();
    return () => {
      observer.disconnect();
      media?.removeEventListener?.('change', syncMotion);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', shutdown);
      window.removeEventListener('storage', syncStorage);
      shutdown();
      delete root.dataset.sensory;
    };
  }, []);
  // On logout, account change or unmount, discard every waiting or playing sound.
  useEffect(() => { shutdown(); }, [viewerId]);
  return children;
}
