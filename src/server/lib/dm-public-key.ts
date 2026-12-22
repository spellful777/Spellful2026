import { createHash, createPublicKey } from 'node:crypto';

// Accept only an actual public point and persist a minimal public JWK.
export function publicPoint(input: unknown) {
  if (typeof input !== 'string' || input.length > 2048) throw new Error('Invalid key');
  const jwk = JSON.parse(input);
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || 'd' in jwk ||
    ![jwk.x,jwk.y].every(coord => typeof coord === 'string' && /^[a-zA-Z0-9_-]{43}$/.test(coord))) {
    throw new Error('Invalid public key');
  }
  const key = createPublicKey({key:{kty:'EC', crv:'P-256', x:jwk.x, y:jwk.y},format:'jwk'});
  return JSON.stringify(key.export({format:'jwk'}));
}

// A version is bound to the exact stored value. Even an invalid legacy record
// requires explicit confirmation to replace. Never return the raw invalid row.
export const keyVersion = (value: string) => createHash('sha256').update(value).digest('hex');

export function storedPublicPoint(value: string): string | null {
  try { return publicPoint(value); }
  catch { return null; }
}
