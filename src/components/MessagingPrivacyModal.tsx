import { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const audiences = [
  ['everyone', 'Everyone'],
  ['connections', 'Coven connections only'],
  ['nobody', 'Nobody'],
] as const;

const selectors = [
  ['whoCanMessage', 'Who can message me'],
  ['presenceVisibility', 'Who can see when I’m online'],
  ['groupInvitePermission', 'Who can invite me to groups'],
] as const;
const toggles = [
  ['showTypingIndicators', 'Show when I’m typing'],
  ['showReadReceipts', 'Share read receipts'],
  ['notificationPreview', 'Show notification type and link to the conversation'],
] as const;

type Settings = Record<typeof selectors[number][0], string> & Record<typeof toggles[number][0], boolean>;

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export default function MessagingPrivacyModal({ open, onClose, onSaved }: Props) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const original = useRef<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setError('');
    setSaved(false);
    setSettings(null);
    void fetch('/api/messaging/privacy', { credentials: 'include', signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw new Error();
        const data = (await r.json()).settings as Settings;
        if (!data || selectors.some(([key]) => typeof data[key] !== 'string')
          || toggles.some(([key]) => typeof data[key] !== 'boolean')) throw new Error();
        if (!controller.signal.aborted) { original.current = data; setSettings(data); }
      })
      .catch(() => { if (!controller.signal.aborted) setError('Could not load messaging privacy.'); });
    return () => controller.abort();
  }, [open, reload]);

  async function handleSave() {
    if (!settings || saving) return;
    const changes = Object.fromEntries((Object.keys(settings) as (keyof Settings)[])
      .filter(key => original.current?.[key] !== settings[key])
      .map(key => [key, settings[key]]));
    if (!Object.keys(changes).length) { setSaved(true); return; }
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const result = await fetch('/api/messaging/privacy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(changes),
      });
      if (!result.ok || (await result.json()).ok !== true) throw new Error();
      original.current = settings;
      setSaved(true);
      onSaved?.();
    } catch {
      setError('Could not save your settings. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  function update(key: keyof Settings, value: string | boolean) {
    setSaved(false);
    setError('');
    setSettings(prev => prev ? { ...prev, [key]: value } : null);
  }

  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[92vw] max-w-md overflow-y-auto rounded-2xl">
        <DialogTitle className="font-serif">Messaging privacy</DialogTitle>
        <DialogDescription>Choose how members can reach you and what they can see.</DialogDescription>
        {settings ? (
          <fieldset disabled={saving} className="space-y-4">
            {selectors.map(([key, label]) => (
              <label key={key} className="block text-sm font-medium">{label}
                <select className="mt-1 min-h-11 w-full rounded-xl border bg-muted px-3 text-foreground"
                  value={settings[key]} onChange={event => update(key, event.target.value)}>
                  {key === 'whoCanMessage' && <option value="requests">Message requests required</option>}
                  {key === 'whoCanMessage' && <option value="mutuals">Mutual followers only</option>}
                  {audiences.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                </select>
              </label>
            ))}
            {toggles.map(([key, label]) => (
              <label key={key} className="flex min-h-10 items-center justify-between gap-3 text-sm font-medium">
                {label}
                <input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-primary"
                  checked={settings[key]} onChange={event => update(key, event.target.checked)} />
              </label>
            ))}
            <Button type="button" className="w-full" onClick={() => void handleSave()}>
              {saving ? 'Saving…' : 'Save settings'}
            </Button>
          </fieldset>
        ) : error
          ? <Button variant="outline" onClick={() => setReload(v => v + 1)}>Try again</Button>
          : <p role="status">Loading privacy settings…</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {saved && <p role="status" className="text-sm">Settings saved</p>}
      </DialogContent>
    </Dialog>
  );
}
