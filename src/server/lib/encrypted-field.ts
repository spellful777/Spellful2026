type Fields = Record<string, unknown>;
const record = (v: unknown): v is Fields => v !== null && typeof v === 'object' && !Array.isArray(v);

export function encryptedField(value: unknown): boolean {
  if (!record(value) || typeof value.iv !== 'string' || typeof value.ciphertext !== 'string') return false;
  const base64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  return Object.keys(value).every(k => k === 'iv' || k === 'ciphertext')
    && /^[A-Za-z0-9+/]{16}$/.test(value.iv) && value.ciphertext.length >= 24
    && base64.test(value.ciphertext) && Buffer.from(value.ciphertext, 'base64').length >= 16;
}
