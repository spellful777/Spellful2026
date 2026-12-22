/** Only a public JWK is registered. Missing local material never authorizes
 * replacing a registered key. Link using a backup, or explicitly reset it.
 */
const curve = { name: 'ECDH', namedCurve: 'P-256' };
const slot = (id: string) => {
  if (!id) throw new Error('Sign in to use messages.');
  return 'spellful_dm_v2:' + encodeURIComponent(id);
};
const settingUp = new Map<string, Promise<JsonWebKey>>();
// A stalled request must release the shared setup promise so Retry can recheck.
const keyRequestSignal = () => AbortSignal.timeout?.(15_000);
const unavailable = 'Unable to check messaging keys. Please try again.';
export const linkRequired = 'Link this device with a messaging backup from your original device.';

class DeviceLinkRequired extends Error {
  constructor(readonly userId: string, readonly version: string) { super(linkRequired); }
}

export function needsDeviceLink(error: unknown) {
  return error instanceof DeviceLinkRequired;
}

function publicPart(jwk: JsonWebKey) {
  const { x, y, kty, crv } = jwk;
  if (kty !== 'EC' || crv !== 'P-256' || !x || !y) throw new Error('Invalid messaging key.');
  return JSON.stringify({ kty, crv, x, y });
}

type Registration = { point: string | null; version: string };

async function registered(userId: string): Promise<Registration | null> {
  const response = await fetch('/api/keys?self=' + encodeURIComponent(userId), {
    credentials: 'include', cache: 'no-store', signal: keyRequestSignal(),
  });
  if (!response.ok) throw new Error(unavailable);
  const { publicKey, keyVersion } = await response.json();
  // Never interpret an error, stale session or malformed response as "no key".
  if (publicKey === null && keyVersion === null) return null;
  if (typeof keyVersion !== 'string' || !/^[a-f0-9]{64}$/.test(keyVersion)) throw new Error(unavailable);
  return { point: publicKey === null ? null : publicPart(JSON.parse(publicKey)), version: keyVersion };
}

async function importPrivate(jwk: JsonWebKey, exportable = false) {
  if (!jwk.d) throw new Error(linkRequired);
  return crypto.subtle.importKey('jwk', jwk, curve, exportable, ['deriveKey']);
}

async function usable(value: string | null, expected?: string): Promise<JsonWebKey | null> {
  if (!value) return null;
  try {
    const jwk = JSON.parse(value);
    const point = publicPart(jwk);
    if (expected && point !== expected) return null;
    await importPrivate(jwk);
    return jwk;
  } catch { return null; }
}

async function generate() {
  const pair = await crypto.subtle.generateKey(curve, true, ['deriveKey']);
  return crypto.subtle.exportKey('jwk', pair.privateKey);
}

function store(name: string, value: string) {
  localStorage.setItem(name, value);
  if (localStorage.getItem(name) !== value) throw new Error('Enable storage to use private messages.');
}

function activate(name: string, jwk: JsonWebKey) {
  const previous = localStorage.getItem(name);
  const value = JSON.stringify(jwk);
  if (previous === value) return;
  if (previous) store(name + ':previous', previous);
  store(name, value);
}

// Stage a reset under its own public point before making the request. Two
// simultaneous tabs cannot lose the winning private key or activate a loser.
const candidate = (name: string, point: string) => name + ':pending:' + point;

async function adopt(userId: string, registration: Registration) {
  const name = slot(userId);
  const { point, version } = registration;
  if (point) {
    const pending = candidate(name, point);
    for (const source of [name, pending, name + ':previous', 'spellful_dm_privkey']) {
      const jwk = await usable(localStorage.getItem(source), point);
      if (!jwk) continue;
      // Only a matching registration can claim the old unscoped key.
      if (source !== name) activate(name, jwk);
      if (source === pending) localStorage.removeItem(pending);
      return jwk;
    }
  }
  throw new DeviceLinkRequired(userId, version);
}

async function publish(userId: string, jwk: JsonWebKey, version?: string) {
  const res = await fetch('/api/keys', {
    credentials: 'include', method: 'POST', signal: keyRequestSignal(), headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId, publicKey: publicPart(jwk), ...(version ? { reset: true, expectedKeyVersion: version } : {}),
    }),
  });
  if (res.status === 409) return false;
  if (!res.ok || (await res.json()).ok !== true) throw new Error(unavailable);
  return true;
}

async function setup(userId: string): Promise<JsonWebKey> {
  const name = slot(userId);
  const expected = await registered(userId);
  if (!globalThis.crypto?.subtle) throw new Error('Open Spellful in a secure browser to use private messages.');
  if (expected) return adopt(userId, expected);

  // Persist before registering, including on a first send without an inbox
  // visit. A retry after an offline/lost response reuses this same key.
  const saved = localStorage.getItem(name);
  let jwk = await usable(saved);
  if (!jwk) {
    const fresh = await generate();
    if (localStorage.getItem(name) !== saved) return setup(userId);
    activate(name, fresh);
    jwk = fresh;
  }
  if (await publish(userId, jwk)) return jwk;
  const winner = await registered(userId);
  if (!winner) throw new Error(unavailable);
  return adopt(userId, winner);
}

function currentKey(userId: string) {
  const existing = settingUp.get(userId);
  if (existing) return existing;
  const pending = setup(userId).finally(() => settingUp.delete(userId));
  settingUp.set(userId, pending);
  return pending;
}

export async function ensureMessagingKeys(userId: string): Promise<void> {
  await currentKey(userId);
}

export async function messagingPublicKey(userId: string): Promise<string> {
  return publicPart(await currentKey(userId));
}

export async function resetMessagingKey(userId: string, error: unknown): Promise<void> {
  if (!(error instanceof DeviceLinkRequired) || error.userId !== userId) throw new Error(unavailable);
  const name = slot(userId);
  const fresh = await generate();
  const pending = candidate(name, publicPart(fresh));
  store(pending, JSON.stringify(fresh));
  // Preserve the staged key on an ambiguous failure. Retry can complete
  // activation by matching it against the server, without another reset.
  if (!await publish(userId, fresh, error.version)) {
    localStorage.removeItem(pending);
    throw new Error('Messaging key changed. Check this device again.');
  }
  activate(name, fresh);
  localStorage.removeItem(pending);
}

async function getPrivateKey(userId: string) {
  const local = localStorage.getItem(slot(userId));
  if (!local) throw new Error(linkRequired);
  return importPrivate(JSON.parse(local));
}

async function importPublicKey(jwkString: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'jwk',
    JSON.parse(jwkString) as JsonWebKey,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
}

async function deriveSharedKey(theirPublicKey: CryptoKey, myPriv: CryptoKey): Promise<CryptoKey> {
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: theirPublicKey },
    myPriv,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

// ── Encrypt / Decrypt ─────────────────────────────────────────────────────────

function toBase64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
}

/**
 * Encrypt a plaintext string using the recipient's public key.
 * Include both public points so delivery can reject a concurrent rotation.
 */
export async function encryptMessage(
  plaintext: string,
  recipientPublicKeyJwk: string,
  userId: string,
) {
  const recipientPublicKey = publicPart(JSON.parse(recipientPublicKeyJwk));
  const theirKey = await importPublicKey(recipientPublicKey);
  const jwk = await currentKey(userId);
  const sharedKey = await deriveSharedKey(theirKey, await importPrivate(jwk));

  const ivBytes = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes },
    sharedKey,
    encoded,
  );

  return {
    senderPublicKey: publicPart(jwk),
    recipientPublicKey,
    ciphertext: toBase64(encrypted),
    iv: toBase64(ivBytes.buffer),
  };
}

/**
 * Decrypt a message using the sender's public key.
 * Returns the plaintext string, or null if decryption fails.
 */
export async function decryptMessage(
  ciphertext: string,
  iv: string,
  senderPublicKeyJwk: string,
  userId: string,
): Promise<string | null> {
  try {
    const theirKey = await importPublicKey(senderPublicKeyJwk);
    const sharedKey = await deriveSharedKey(theirKey, await getPrivateKey(userId));

    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(iv) as Uint8Array<ArrayBuffer> },
      sharedKey,
      fromBase64(ciphertext) as Uint8Array<ArrayBuffer>,
    );

    return new TextDecoder().decode(decrypted);
  } catch {
    return null;
  }
}

// The two parts travel separately. Neither the backup nor the random recovery
// code is posted to Spellful. The authenticated data binds it to this account.
function binding(userId: string, iv: Uint8Array<ArrayBuffer>) {
  return { name:'AES-GCM', iv, additionalData:new TextEncoder().encode(slot(userId)) };
}

export async function createMessagingBackup(userId: string) {
  const key = await importPrivate(await currentKey(userId), true);
  const secret = await crypto.subtle.generateKey({ name:'AES-GCM', length:256 }, true, ['wrapKey']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = await crypto.subtle.wrapKey('jwk', key, secret, binding(userId,iv));
  return {
    backup: ['S1',toBase64(iv.buffer),toBase64(wrapped)].join('.'),
    code: toBase64(await crypto.subtle.exportKey('raw', secret)),
  };
}

export async function linkMessagingDevice(userId: string, backup: string, code: string) {
  if (backup.length > 4096 || code.length > 100) throw new Error('Invalid backup.');
  const [version, iv, sealed, extra] = backup.trim().split('.');
  if (version !== 'S1' || extra !== undefined || !sealed || !iv) throw new Error('Invalid backup.');
  const secret = await crypto.subtle.importKey('raw', fromBase64(code.trim()), 'AES-GCM', false, ['unwrapKey']);
  const key = await crypto.subtle.unwrapKey('jwk', fromBase64(sealed), secret,
    binding(userId,fromBase64(iv)), curve, true, ['deriveKey']);
  const jwk = await crypto.subtle.exportKey('jwk', key);
  const expected = await registered(userId);
  if (!expected || publicPart(jwk) !== expected.point) throw new Error(linkRequired);
  activate(slot(userId), jwk);
}
