import { describe, expect, it, vi } from 'vitest';
import { readMessage } from '../dm-history';

vi.mock('../dm-crypto', () => ({
  decryptMessage: async (value: string) => {
    if (value === 'unreadable') throw new Error('Failed');
    return 'New message';
  },
}));

describe('older direct messages', () => {
  it('isolates unreadable rows from valid history and never exposes undecoded bytes', async () => {
    const results = await Promise.all([
      { iv: 'plain', ciphertext: 'Y2Fmw6k=' },
      { iv: 'plain', ciphertext: 'not valid base64!' },
      { iv: 'plain', ciphertext: '/w==' },
      { iv: 'example', ciphertext: 'unreadable' },
      { iv: 'example', ciphertext: 'current' },
      { iv: '', ciphertext: '', systemMessage: 'Welcome' },
    ].map(row => readMessage(row, 'peer', 'me')));
    expect(results).toEqual(['café', null, null, null, 'New message', 'Welcome']);
  });

  it('preserves announcements and legacy text while waiting for a key', async () => {
    expect(await readMessage({ iv: 'iv', ciphertext: 'current' }, null, 'me')).toBeNull();
    expect(await readMessage({ iv: 'plain', ciphertext: 'SGk=' }, null, 'me')).toBe('Hi');
    expect(await readMessage({ iv: '', ciphertext: '', systemMessage: 'Hi' }, null, 'me')).toBe('Hi');
  });
});
