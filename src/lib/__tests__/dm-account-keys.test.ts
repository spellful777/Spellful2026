import { webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { getOrCreateKeyPair } from '../dm-crypto';

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

it('reopens the registered key after a reload and after switching accounts', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const first = await getOrCreateKeyPair('first', null);
  const second = await getOrCreateKeyPair('second', null);
  expect(second.publicKeyJwk).not.toBe(first.publicKeyJwk);
  expect(await getOrCreateKeyPair('first', first.publicKeyJwk)).toEqual(first);
  expect(await getOrCreateKeyPair('second', second.publicKeyJwk)).toEqual(second);
  expect(localStorage.getItem('spellful_dm_pubkey')).toBeNull();
  await expect(getOrCreateKeyPair('third', first.publicKeyJwk)).rejects.toThrow('another device');
});
