import type { GrimoireDraft } from './guest-intent';

export async function saveGrimoireEntry(entry: GrimoireDraft): Promise<void> {
  const response = await fetch('/api/grimoire', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) });
  if (!response.ok) throw new Error('Not saved');
}
