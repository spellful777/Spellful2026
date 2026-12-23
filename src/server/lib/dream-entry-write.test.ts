// @vitest-environment node
import { expect, it } from 'vitest';
import { generateVaultKey, encryptDreamEntry, decryptDreamEntry, wrapVaultKey, unwrapVaultKey } from '../../lib/dream-crypto';
import { isEncryptedDreamWrite } from './dream-entry-write';

it('accepts the journal’s encrypted envelope and rejects plaintext mixed into the write', async () => {
  const key = await generateVaultKey();
  const write = await encryptDreamEntry('Moon', 'Dream body', 'water', 'lucid', 'calm', key);
  expect(isEncryptedDreamWrite(write)).toBe(true);
  expect(isEncryptedDreamWrite({...write, notes: 'Dream body'})).toBe(false);
  expect(isEncryptedDreamWrite({...write, metadata:{...write.metadata, tags:{ciphertext:'water',iv:''}}})).toBe(false);
  const wrapped = await wrapVaultKey(key, 'fixture-old');
  const rewrapped = await wrapVaultKey(await unwrapVaultKey(wrapped, 'fixture-old', true), 'fixture-new');
  const restored = await unwrapVaultKey(rewrapped, 'fixture-new');
  expect(restored.extractable).toBe(false);
  expect((await decryptDreamEntry(write.metadata, restored)).content).toBe('Dream body');
});
