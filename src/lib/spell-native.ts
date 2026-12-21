import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type Authorization = 'granted'|'denied'|'prompt';
export type PrivacyStatus = {enabled:boolean; available:boolean; biometry:'face'|'touch'|'passcode'|'none'};
interface SpellfulNative {
  haptic(data: {cue:string; intensity:string}): Promise<void>;
  privacyStatus(): Promise<PrivacyStatus>;
  setPrivacy(options:{enabled:boolean}):Promise<{enabled:boolean}>;
  setPrivateScreen(options:{active:boolean}):Promise<void>;
  lock():Promise<void>;
  notificationStatus():Promise<{status:Authorization}>;
  requestNotifications():Promise<{status:Authorization}>;
  scheduleReminders(options:{daily?:{hour:number;minute:number};lunar?:Array<{at:number;title:string}>}):Promise<{scheduled:number}>;
  registerPush():Promise<{token:string}>;
  updateTimer(options:{endMilliseconds:number|null;quiet:boolean}):Promise<void>;
  syncRituals(options:{count:number}):Promise<void>;
  addListener(event:'openRoute', listener:(value:{path:string})=>void):Promise<PluginListenerHandle>;
  addListener(event:'pushRegistered', listener:(value:{token:string})=>void):Promise<PluginListenerHandle>;
}

let plugin: SpellfulNative | undefined;
// Never call native modules during SSR or when browsing Spellful on the web.
export function iosBridge() {
  if (typeof window === 'undefined' || window.location.protocol !== 'capacitor:') return;
  const cap = (window as Window & { Capacitor?: {getPlatform?():string} }).Capacitor;
  if (cap?.getPlatform?.() !== 'ios') return;
  return plugin ??= registerPlugin<SpellfulNative>('SpellfulNative');
}

export function nativeFeel(cue:string, intensity:string) {
  void iosBridge()?.haptic({cue,intensity}).catch(() => {});
}
export function setRitualActivity(endTimeMs:number|null, quiet = false) {
  void iosBridge()?.updateTimer({endMilliseconds:endTimeMs, quiet}).catch(() => {});
}
export function syncRitualProgress(count:number) {
  if (Number.isInteger(count) && count >= 0 && count <= 7) {
    void iosBridge()?.syncRituals({count}).catch(() => {});
  }
}

const destinations = new Map([
  ['practice','/circles?view=practice'],['tarot','/tarot?daily=1#reading'],['moon','/moon-calendar'],
  ['grimoire','/grimoire'],['/circles?view=practice','/circles?view=practice'],
  ['/tarot?daily=1','/tarot?daily=1#reading'],['/tarot?daily=1#reading','/tarot?daily=1#reading'],
  ['/grimoire','/grimoire'],['/moon-calendar','/moon-calendar'],
  ['/community/notifications','/community/notifications'],['/community?view=friends','/community?view=friends']
]);
export function nativeDestination(path:string) { return destinations.get(path); }
export function privatePath(path:string) {
  // Match the router's case-insensitive paths, encoded characters and aliases.
  try { path = decodeURIComponent(path); } catch { return true; }
  return /^\/+(grimoire|dream-journal|shadow-work|messages|community\/bookmarks)(\/|$)/i.test(path);
}

export interface ReminderChoice { daily: boolean; time: string; lunar: boolean }
const localKey = 'spellful:ios:reminders:v1';
export function readReminders(): ReminderChoice {
  try {
    const stored = JSON.parse(localStorage.getItem(localKey) || 'null');
    if (stored && /^([01]\d|2[0-3]):[0-5]\d$/.test(stored.time)) {
      return { daily: stored.daily === true, time: stored.time, lunar: stored.lunar === true };
    }
  } catch { /* Missing preferences use the off state. */ }
  return {daily:false,time:'19:00',lunar:false};
}

export async function schedule(choice:ReminderChoice, persist=true) {
  const native = iosBridge();
  if (!native) throw Error('This setting requires the Spellful iOS app.');
  const [hour,minute] = choice.time.split(':').map(Number);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(choice.time)) throw Error('Choose a valid reminder time.');
  const lunar: Array<{at:number;title:string}> = [];
  if (choice.lunar) {
    const {getUpcomingPhaseDates} = await import('./moon-phase-engine');
    let from = new Date(Date.now()+60_000);
    for (let month=0; month<12; month++) {
      const next = getUpcomingPhaseDates(from).filter(p=>p.phase === 'Full Moon' || p.phase === 'New Moon');
      if (!next.length) break;
      for (const p of next) {
        const local = new Date(p.date);
        local.setHours(hour,minute,0,0);
        if (local.getTime()>Date.now()+60_000) lunar.push({at:local.getTime(),title:p.phase});
      }
      from = new Date(next[next.length-1].date.getTime()+3600000);
    }
  }
  const result = await native.scheduleReminders({daily:choice.daily ? {hour,minute}:undefined, lunar});
  if (persist) localStorage.setItem(localKey,JSON.stringify(choice));
  return result;
}

// The APNs token is held by iOS. Keep only this opt-in preference in the client.
const pushKey = 'spellful:ios:push:viewer';
export function optedIn(viewer?:string) {
  try { return !!viewer && localStorage.getItem(pushKey) === viewer; } catch { return false; }
}
export async function setCommunityPush(viewer:string, enabled:boolean) {
  const native = iosBridge();
  if (!native) throw Error('Open Spellful on iPhone to change these alerts.');
  const token = enabled ? (await native.registerPush()).token : undefined;
  const response = await fetch('/api/push/apple',{method:'POST',credentials:'include',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled,token,viewer})});
  if (!response.ok) throw Error(response.status === 503 ? 'Community alerts are unavailable on this server.' : 'Could not save your notification preference.');
  if (enabled) localStorage.setItem(pushKey,viewer);
  else localStorage.removeItem(pushKey);
}
