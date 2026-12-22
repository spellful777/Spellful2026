import { decryptMessage } from './dm-crypto';

export const earlierUnavailable = 'Earlier message unavailable on this device';

export async function readMessage(
  message: { ciphertext: string; iv: string; systemMessage?: string | null },
  peerKey: string | null | undefined,
  userId: string,
): Promise<string | null> {
  if (message.systemMessage) return message.systemMessage;
  try {
    // A small number of pre-encryption rows used base64-encoded UTF-8.
    // Never substitute the stored bytes on a decoding failure.
    if (message.iv === 'plain') {
      const bytes = Uint8Array.from(atob(message.ciphertext), ch => ch.charCodeAt(0));
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes) || null;
    }
    if (!peerKey || !message.ciphertext) return null;
    return await decryptMessage(message.ciphertext, message.iv, peerKey, userId);
  } catch {
    return null;
  }
}
