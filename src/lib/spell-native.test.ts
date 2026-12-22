import { describe, it, expect, vi } from 'vitest';
import { iosBridge, nativeDestination, privatePath, readReminders, syncRitualProgress, nativeFeel, setRitualActivity } from './spell-native';
describe('device boundaries',()=>{
  it('requires a native bridge and does not prompt in a browser',()=>{
    expect(iosBridge()).toBeUndefined();
    nativeFeel('save','light'); syncRitualProgress(1); setRitualActivity(null);
    expect(readReminders()).toEqual({daily:false,lunar:false,time:'19:00'});
  });
  it('accepts only known widget and shortcut destinations',()=>{
    expect(nativeDestination('tarot')).toBe('/tarot?daily=1#reading');
    expect(nativeDestination('practice')).toBe('/circles?view=practice');
    for(const path of ['https://example.org','//example.org','javascript:alert(1)','__proto__','/account','/login?redirect=x']) {
      expect(nativeDestination(path)).toBeUndefined();
    }
  });
  it('protects private routes including saved items, aliases and different case',()=>{
    for (const path of ['/messages','/messages/','/dream-journal','/shadow-work','/Grimoire','/community/bookmarks','/%6dessages']) expect(privatePath(path)).toBe(true);
    for(const path of ['/','/community','/dream-symbols','/account/sensory','/circles']) expect(privatePath(path)).toBe(false);
  });
});

it('keeps a local evening reminder after the moon changes that morning, then retires it', async()=>{
  const { lunarReminders } = await import('./lunar-reminders');
  const { getUpcomingPhaseDates } = await import('./moon-phase-engine');
  const moon = getUpcomingPhaseDates(new Date(2026, 11, 1)).find(p =>
    ['New Moon','Full Moon'].includes(p.phase) && p.date.getHours() < 23)!;
  const morning = new Date(moon.date.getTime() + 1000);
  const evening = new Date(moon.date);
  evening.setHours(23, 30, 0, 0);
  const alerts = lunarReminders(morning, 23, 30);
  expect(alerts[0]).toEqual({at: evening.getTime(), title: moon.phase});
  expect(lunarReminders(evening, 23, 30)[0].at).toBeGreaterThan(evening.getTime());
  expect(alerts).toHaveLength(24);
  expect(alerts.every((item,i) => !i || item.at > alerts[i-1].at)).toBe(true);
});

it('does not let delayed device registration restore alerts after opt-out', async()=>{
  const { optedIn } = await import('./spell-native');
  const register = vi.fn().mockResolvedValue({ token: 'fe'.repeat(32) });
  const request = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal('window', {location: {protocol:'capacitor:'}, Capacitor:{getPlatform:()=>'ios'}});
  vi.stubGlobal('fetch', request);
  vi.doMock('@capacitor/core', () => ({registerPlugin: () => ({registerPush:register})}));
  try {
    // Load a fresh native bridge after installing the plugin mock.
    vi.resetModules();
    const native = await import('./spell-native');
    await native.setCommunityPush('member',true);
    expect(optedIn('member')).toBe(true);
    const optingOut = native.setCommunityPush('member',false);
    const staleRefresh = native.setCommunityPush('member',true,true);
    await Promise.all([optingOut,staleRefresh]);
    expect(optedIn('member')).toBe(false);
    expect(request).toHaveBeenCalledTimes(2);
    expect(register).toHaveBeenCalledTimes(1);
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({enabled:false,viewer:'member'});
  } finally {
    vi.unstubAllGlobals();
    vi.doUnmock('@capacitor/core');
    vi.resetModules();
    localStorage.removeItem('spellful:ios:push:viewer');
  }
});
