/** DM delivery uses browser Web Crypto. Only a public JWK is registered.
 * Keep one stable pair per account. A new browser must link to the existing
 * key, never silently replace it and strand both participants' history.
 */
const curve = { name: 'ECDH', namedCurve: 'P-256' };
const slot = (id: string) => {
  if (!id) throw new Error('Sign in to use messages.');
  return 'spellful_dm_v2:' + encodeURIComponent(id);
};
const settingUp = new Map<string, Promise<void>>();
const unavailable = 'Unable to check messaging keys. Please try again.';
export const linkRequired = 'Link this device with a messaging backup from your original device.';

function publicPart(jwk: JsonWebKey) {
  const { x, y, kty, crv } = jwk;
  if (kty !== 'EC' || crv !== 'P-256' || !x || !y) throw new Error('Invalid messaging key.');
  return JSON.stringify({ kty, crv, x, y });
}

async function registered(userId: string) {
  const response = await fetch('/api/keys?userId=' + encodeURIComponent(userId), {
    credentials: 'include', cache: 'no-store',
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(unavailable);
  const { publicKey } = await response.json();
  return publicPart(JSON.parse(publicKey));
}

async function importPrivate(jwk: JsonWebKey, exportable = false) {
  if (!jwk.d) throw new Error(linkRequired);
  return crypto.subtle.importKey('jwk', jwk, curve, exportable, ['deriveKey']);
}

async function setup(userId: string) {
  const name = slot(userId);
  const expected = await registered(userId);
  const saved = localStorage.getItem(name);
  if (expected) {
    // A legacy key is adopted only when this account already registered it.
    // Leave the old copy intact so an interrupted upgrade cannot destroy it.
    const local = saved ?? localStorage.getItem('spellful_dm_privkey');
    if (!local) throw new Error(linkRequired);
    const jwk = JSON.parse(local);
    if (publicPart(jwk) !== expected) throw new Error(linkRequired);
    await importPrivate(jwk);
    if (!saved) localStorage.setItem(name, local);
    return;
  }

  // Save before registration to survive offline retries and a lost response.
  let local = saved;
  if (!local) {
    const pair = await crypto.subtle.generateKey(curve, true, ['deriveKey']);
    const generated = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey));
    local = localStorage.getItem(name) ?? generated;
    localStorage.setItem(name, local);
  }
  const jwk = JSON.parse(local);
  await importPrivate(jwk);
  const res = await fetch('/api/keys', {
    credentials:'include', method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({userId, publicKey:publicPart(jwk)}),
  });
  if (res.status === 409) throw new Error(linkRequired);
  if (!res.ok || !(await res.json()).ok) throw new Error(unavailable);
}

export function ensureMessagingKeys(userId: string): Promise<void> {
  const existing = settingUp.get(userId);
  if (existing) return existing;
  const pending = setup(userId).finally(() => settingUp.delete(userId));
  settingUp.set(userId, pending);
  return pending;
}

async function getPrivateKey(userId: string, exportable = false) {
  const local = localStorage.getItem(slot(userId));
  if (!local) throw new Error(linkRequired);
  return importPrivate(JSON.parse(local), exportable);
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

async function deriveSharedKey(theirPublicKey: CryptoKey, userId:string): Promise<CryptoKey> {
  const myPriv = await getPrivateKey(userId);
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
 * Returns { ciphertext, iv } — both base64 strings safe to store on the server.
 */
export async function encryptMessage(
  plaintext: string,
  recipientPublicKeyJwk: string,
  userId: string,
): Promise<{ ciphertext: string; iv: string }> {
  const theirKey = await importPublicKey(recipientPublicKeyJwk);
  const sharedKey = await deriveSharedKey(theirKey, userId);

  const ivBytes = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes },
    sharedKey,
    encoded,
  );

  return {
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
    const sharedKey = await deriveSharedKey(theirKey, userId);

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
  await ensureMessagingKeys(userId);
  const key = await getPrivateKey(userId, true);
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
  if (!expected || publicPart(jwk) !== expected) throw new Error(linkRequired);
  const name = slot(userId);
  const previous = localStorage.getItem(name);
  // Preserve a mismatched local key from a failed first registration.
  if (previous && previous !== JSON.stringify(jwk)) localStorage.setItem(name + ':previous',previous);
  localStorage.setItem(name, JSON.stringify(jwk));
}
