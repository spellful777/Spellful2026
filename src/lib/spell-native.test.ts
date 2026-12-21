import { describe, it, expect } from 'vitest';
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
