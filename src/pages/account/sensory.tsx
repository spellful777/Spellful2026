import { useEffect, useState } from 'react';
import { Bell, LockKeyhole } from 'lucide-react';
import SensorySettings from '@/components/SensorySettings';
import { Switch } from '@/components/ui/switch';
import { useSession } from '@/lib/auth/auth-client';
import { iosBridge, optedIn, readReminders, schedule, setCommunityPush, type Authorization, type PrivacyStatus } from '@/lib/spell-native';

const row = 'flex min-h-14 items-center justify-between gap-4 px-4 py-3 text-sm';
const panel = 'divide-y divide-border rounded-2xl border border-border bg-card';
const title = 'mb-2 mt-6 flex items-center gap-2 font-serif text-lg font-semibold';
function DeviceSettings() {
  const bridge = iosBridge();
  const {user} = useSession();
  const [privacy,setPrivacy] = useState<PrivacyStatus>();
  const [permission,setPermission] = useState<Authorization>();
  const [prefs,setPrefs] = useState(readReminders);
  const [social,setSocial] = useState(()=>optedIn(user?.id));
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  useEffect(()=>setSocial(optedIn(user?.id)),[user?.id]);
  useEffect(()=>{
    if (!bridge) return;
    const refresh = () => {
      void bridge.privacyStatus().then(setPrivacy).catch(()=>setError('Could not check your device lock.'));
      void bridge.notificationStatus().then(({status})=>setPermission(status)).catch(()=>setError('Could not check notification settings.'));
    };
    refresh();
    document.addEventListener('visibilitychange',refresh);
    return ()=>document.removeEventListener('visibilitychange',refresh);
  },[bridge]);
  if (!bridge) return null;

  async function change(operation:()=>Promise<void>) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { await operation(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Change not saved. Please try again.'); }
    finally { setBusy(false); }
  }
  async function authorize() {
    if (permission==='granted') return;
    const result = await bridge!.requestNotifications();
    setPermission(result.status);
    if (result.status!=='granted') throw Error('To receive alerts, allow notifications in iOS Settings for Spellful.');
  }
  return <>
    <h2 className={title}><LockKeyhole size={16} className="text-primary"/>Private spaces</h2>
    <div className={panel}>
      <div className={row}>
        <div>
          <label htmlFor="device-lock">Require {privacy?.biometry==='face'?'Face ID':privacy?.biometry==='touch'?'Touch ID':'device unlock'}</label>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Lock your Grimoire, Dream Journal, Shadow Work and messages when you leave. Your device passcode also works.</p>
        </div>
        <Switch id="device-lock" disabled={busy || !privacy?.available} checked={!!privacy?.enabled}
          onCheckedChange={enabled=>void change(async()=>{
            await bridge.setPrivacy({enabled});
            setPrivacy(await bridge.privacyStatus());
          })}/>
      </div>
      {privacy && !privacy.available && <p className="p-4 text-sm">Set up a device passcode to use this lock.</p>}
    </div>
    <h2 className={title}><Bell size={16} className="text-primary"/>iPhone notifications</h2>
    <div className={panel}>
      <div className={row}>
        <label htmlFor="practice-daily">Daily ritual reminder</label>
        <Switch id="practice-daily" checked={prefs.daily} disabled={busy} onCheckedChange={daily=>setPrefs({...prefs,daily})}/>
      </div>
      <div className={row}>
        <label htmlFor="practice-lunar">New and full moons</label>
        <Switch id="practice-lunar" checked={prefs.lunar} disabled={busy} onCheckedChange={lunar=>setPrefs({...prefs,lunar})}/>
      </div>
      {(prefs.daily || prefs.lunar) && <div className={row}>
        <label htmlFor="practice-time">Local time</label>
        <input className="min-h-11 rounded-lg border border-border bg-background px-2" type="time" id="practice-time" value={prefs.time}
          disabled={busy} onChange={event=>setPrefs({...prefs,time:event.currentTarget.value})}/>
      </div>}
      <div className="px-4 py-3">
        <p className="mb-3 text-xs leading-relaxed text-muted-foreground">Reminders stay on this device. Moon alerts arrive at your chosen time on the local day of each phase.</p>
        <button disabled={busy || !prefs.time} className="min-h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          onClick={()=>void change(async()=>{
            if (prefs.daily || prefs.lunar) await authorize();
            await schedule(prefs);
            setNotice(prefs.daily || prefs.lunar ? 'Reminders saved.' : 'Reminders turned off.');
          })}>Save reminders</button>
      </div>
      {user?.id && <div className={row}>
        <div><label htmlFor="social-alert">Coven invitations and replies</label>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Alerts hide names and message text. Enabling them registers this device for this sign-in.</p>
        </div>
        <Switch id="social-alert" checked={social} disabled={busy} onCheckedChange={enabled=>void change(async()=>{
          if (enabled) await authorize();
          await setCommunityPush(user.id,enabled);
          setSocial(enabled);
        })}/>
      </div>}
    </div>
    {permission==='denied' && <p className="mt-3 text-sm">Notifications are off in iOS Settings.</p>}
    {notice && <p role="status" className="mt-3 text-sm text-primary">{notice}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
  </>;
}

export default function SensoryPage() {
  return <SensorySettings><DeviceSettings/></SensorySettings>;
}
