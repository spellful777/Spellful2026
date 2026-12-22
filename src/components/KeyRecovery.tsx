import { useState } from 'react';
import { createMessagingBackup, linkMessagingDevice } from '@/lib/dm-crypto';

type Props = { userId:string; error:unknown; onReady:()=>void };

export default function KeyRecovery(props: Props) {
  return <BackupPanel key={props.userId} {...props} />;
}

function BackupPanel({userId,error,onReady}:Props) {
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const [backup,setBackup] = useState('');
  const [code,setCode] = useState('');
  const [status,setStatus] = useState('');
  const linking = !!error;
  function close() {
    setCode(''); setBackup(''); setStatus(''); setOpen(false);
  }
  async function transfer() {
    setBusy(true); setStatus('');
    try {
      if (linking) {
        await linkMessagingDevice(userId, backup, code);
        close(); onReady();
      } else {
        const data = await createMessagingBackup(userId);
        setBackup(data.backup); setCode(data.code);
      }
    } catch {
      setStatus(linking ? 'Could not link this device. Check your account, backup, recovery code and connection.' :
        'Could not create a backup. Check your connection and retry on your original device.');
    } finally { setBusy(false); }
  }
  const inputStyle='w-full rounded border border-border bg-background p-2 text-base';
  return <section className="shrink-0 text-sm px-3 py-1 text-foreground">
    {linking && <p role="alert">Private messages need this account’s messaging key. <button type="button" className="underline" onClick={onReady}>Retry</button></p>}
    <button type="button" className="underline py-1" aria-expanded={open} onClick={()=>open ? close():setOpen(true)}>
      {open?'Close':linking?'Link this device':'Back up messaging key'}
    </button>
    {open && <div className="space-y-2 max-h-[40dvh] overflow-y-auto pb-2">
      <p>{linking ? 'On your original device, open Messages and choose Back up messaging key. Paste both parts below. Spellful cannot restore a lost key.' :
        'Save both parts before changing devices. Store the code separately from the encrypted backup. Never send either to another person. Closing this panel clears the displayed copy.'}</p>
      {(linking || !!backup) && <>
        <label className="block">Encrypted backup<textarea className={inputStyle} readOnly={!linking} value={backup} rows={2}
          onFocus={event=>event.currentTarget.select()} onChange={event=>setBackup(event.target.value)}
          spellCheck={false} autoComplete="off" maxLength={4096}/></label>
        <label className="block">Recovery code<input className={inputStyle} readOnly={!linking} value={code} type={linking?'password':'text'}
          onFocus={event=>event.currentTarget.select()} onChange={event=>setCode(event.target.value)}
          autoComplete="off" spellCheck={false} maxLength={100}/></label>
      </>}
      {(linking || !backup) && <button type="button" disabled={busy || (linking && !(backup && code))}
        className="bg-primary text-primary-foreground rounded px-3 py-2 disabled:opacity-50"
        onClick={()=>void transfer()}>{busy?'Working…':linking?'Link device':'Create backup'}</button>}
      {status && <p role="alert">{status}</p>}
    </div>}
  </section>;
}
