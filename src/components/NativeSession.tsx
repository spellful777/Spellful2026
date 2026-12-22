import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { iosBridge, nativeDestination, privatePath, readReminders, schedule, setCommunityPush, optedIn } from '@/lib/spell-native';

export default function NativeSession({viewerId,children}:{viewerId?:string;children:ReactNode}) {
  const bridge = iosBridge();
  const navigate = useNavigate();
  const {pathname} = useLocation();
  const sensitive = !!bridge && privatePath(pathname);
  const [protectedView,setProtectedView] = useState<'loading'|'ready'|'failed'>('loading');
  const [retry,setRetry] = useState(0);

  useEffect(()=>{
    if (!bridge) return;
    let active = true;
    setProtectedView('loading');
    // Wait until the native privacy screen is in place before mounting personal data.
    bridge.setPrivateScreen({active:sensitive})
      .then(()=>{if (active && sensitive) setProtectedView('ready');})
      .catch(()=>{if (active && sensitive) setProtectedView('failed');});
    return ()=>{active=false;};
  },[bridge,sensitive,retry]);
  useEffect(()=>{
    if (!bridge) return;
    const listener = bridge.addListener('openRoute', ({path})=>{
      const destination = nativeDestination(path);
      if (destination) void navigate(destination);
    });
    return ()=>{void listener.then(handle=>handle.remove()).catch(()=>{});};
  },[bridge,navigate]);

  useEffect(()=>{
    if (!bridge) return;
    const choice = readReminders();
    if (choice.lunar) void bridge.notificationStatus().then(({status})=>{
      if (status==='granted') return schedule(choice,false);
    }).catch(()=>{});
  },[bridge]);
  useEffect(()=>{
    if (bridge && viewerId && optedIn(viewerId)) {
      void bridge.notificationStatus().then(({status})=>{
        if (status==='granted') return setCommunityPush(viewerId, true, true);
      }).catch(()=>{});
    }
  },[bridge,viewerId]);

  if (!sensitive || protectedView==='ready') return <>{children}</>;
  if (protectedView==='loading') return <div className="p-8 text-center" role="status">Opening private space…</div>;
  return <section role="alert" className="mx-auto max-w-md space-y-4 px-5 py-12">
    <p>Spellful couldn’t check your device lock. Your private space is hidden.</p>
    <button className="min-h-11 text-primary underline" onClick={()=>setRetry(n=>n+1)}>Try again</button>
    <Link className="ml-5 text-primary underline" to="/">Go home</Link>
  </section>;
}
