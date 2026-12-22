import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { createMessagingBackup, linkMessagingDevice, needsDeviceLink, resetMessagingKey } from '@/lib/dm-crypto';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

type Props = { userId: string; error: unknown; onReady: () => void; checking?: boolean };
type Action = 'backup' | 'link' | 'reset';

export default function KeyRecovery({ userId, error, onReady, checking }: Props) {
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [backup, setBackup] = useState('');
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('');
  const canLink = !!error && needsDeviceLink(error);

  function close() {
    setCode(''); setBackup(''); setStatus(''); setAction(null);
  }

  async function transfer() {
    if (busy || !action) return;
    setBusy(true);
    setStatus('');
    try {
      if (action === 'backup') {
        const data = await createMessagingBackup(userId);
        setBackup(data.backup);
        setCode(data.code);
      } else {
        if (action === 'link') await linkMessagingDevice(userId, backup, code);
        else await resetMessagingKey(userId, error);
        close();
        onReady();
      }
    } catch {
      if (action === 'reset') {
        // The response may have been lost after a successful replacement.
        close();
        onReady();
      } else {
        setStatus(action === 'link'
          ? 'Could not link this device. Check your account, backup, recovery code and connection.'
          : 'Could not create a backup. Check your connection and retry on your original device.');
      }
    } finally { setBusy(false); }
  }

  const inputStyle = 'mt-1 w-full rounded-xl border border-border bg-muted p-2 text-base';
  return <>
    {error ? (
      <section aria-label="Private messaging setup" className="shrink-0 border-y border-border/60 bg-muted/50 px-4 py-2 text-xs">
        <p className="text-muted-foreground">{canLink
          ? 'Link this device to read and send private messages.'
          : 'Couldn’t verify your messaging key. Check your connection and device storage.'}</p>
        <div className="flex flex-wrap items-center gap-x-4 font-medium text-primary [&_button]:min-h-9">
          {canLink && <>
            <button disabled={checking} onClick={() => setAction('link')}>Link this device</button>
            <button disabled={checking} onClick={() => setAction('reset')}>Reset / generate new key</button>
          </>}
          <button disabled={checking} onClick={onReady}>{checking ? 'Checking…' : 'Retry'}</button>
        </div>
      </section>
    ) : (
      <button className="flex min-h-12 w-full items-center gap-3 text-sm" onClick={() => setAction('backup')}>
        <KeyRound className="size-5 text-muted-foreground" />Back up messaging key
      </button>
    )}
    <Dialog open={!!action} onOpenChange={open => { if (!open && !busy) close(); }}>
      <DialogContent className="z-[91] max-h-[85dvh] w-[92vw] max-w-md overflow-y-auto rounded-2xl" overlayClassName="z-[90]">
        <DialogTitle className="pr-5 font-serif">
          {action === 'link' ? 'Link this device' : action === 'reset' ? 'Reset messaging key?' : 'Back up messaging key'}
        </DialogTitle>
        <DialogDescription>
          {action === 'link'
            ? 'On your original device, open Messages → Settings → Back up messaging key. Paste both parts below.'
            : action === 'reset'
              ? 'This replaces your account’s messaging key for all devices. Earlier messages may become unreadable for you and your contacts. Other devices must link again. Link with your original backup instead if you still have it.'
              : 'Save both parts before changing devices. Store the code separately from the encrypted backup. Never share either part. Closing this window clears the displayed copy.'}
        </DialogDescription>
        {(action === 'link' || !!backup) && <>
          <label className="text-sm">Encrypted backup<textarea className={inputStyle} readOnly={action === 'backup'} value={backup} rows={3}
            onFocus={event => event.currentTarget.select()} onChange={event => setBackup(event.target.value)}
            spellCheck={false} autoComplete="off" maxLength={4096}/></label>
          <label className="text-sm">Recovery code<input className={inputStyle} readOnly={action === 'backup'} value={code} type={action === 'link' ? 'password' : 'text'}
            onFocus={event => event.currentTarget.select()} onChange={event => setCode(event.target.value)}
            autoComplete="off" spellCheck={false} maxLength={100}/></label>
        </>}
        {status && <p role="alert" className="text-sm">{status}</p>}
        {(action !== 'backup' || !backup) && (
          <button disabled={busy || (action === 'link' && !(backup.trim() && code.trim()))}
            className="min-h-11 rounded-full bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            onClick={() => void transfer()}>
            {busy ? 'Working…' : action === 'link' ? 'Link device' : action === 'reset' ? 'Generate new key for this device' : 'Create backup'}
          </button>
        )}
        {action === 'reset' && <button disabled={busy} onClick={close} className="min-h-10 text-sm">Cancel</button>}
      </DialogContent>
    </Dialog>
  </>;
}
