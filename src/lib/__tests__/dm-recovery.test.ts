// @vitest-environment node
import { describe,it,expect,vi,beforeEach,afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import {
  createMessagingBackup, decryptMessage, encryptMessage, ensureMessagingKeys, linkMessagingDevice,
  messagingPublicKey, needsDeviceLink, resetMessagingKey,
} from '../dm-crypto';

const directory = new Map<string,string>();
const device = new Map<string,string>();
const version = (key: string) => createHash('sha256').update(key).digest('hex');
let losePost = false;

beforeEach(()=>{
  directory.clear();device.clear();losePost = false;
  vi.stubGlobal('localStorage',{
    getItem: (name:string)=>device.get(name) ?? null,
    setItem: (name:string,value:string)=>device.set(name,value),
    removeItem: (name:string)=>device.delete(name),
  });
  vi.stubGlobal('fetch',vi.fn(async (url:string,init:RequestInit)=>{
    if (init.method==='POST') {
      const {userId,publicKey,reset,expectedKeyVersion}=JSON.parse(String(init.body));
      expect(JSON.parse(publicKey)).not.toHaveProperty('d');
      const current = directory.get(userId);
      if (reset ? !current || expectedKeyVersion !== version(current) : current) return new Response(null,{status:409});
      directory.set(userId,publicKey);
      if (losePost) throw new Error("Response lost");
      return Response.json({ok:true});
    }
    const userId = new URL(url,'https://test.invalid').searchParams.get('self')!;
    expect(userId).toBeTruthy();
    expect(init).toMatchObject({cache:'no-store', credentials:'include'});
    const publicKey = directory.get(userId) ?? null;
    return Response.json({publicKey,keyVersion:publicKey ? version(publicKey) : null});
  }));
});
afterEach(()=>vi.unstubAllGlobals());

describe('account and device boundaries',()=>{
  it('keeps two accounts separate, links a fresh device and preserves existing history for both peers',async()=>{
    await Promise.all([ensureMessagingKeys('a'),ensureMessagingKeys('a'),ensureMessagingKeys('b')]);
    expect(fetch).toHaveBeenCalledTimes(4);
    const a=directory.get('a')!,b=directory.get('b')!;
    expect(a).not.toBe(b);
    const {ciphertext,iv}=await encryptMessage('Moon 🌙',b,'a');
    expect(await decryptMessage(ciphertext,iv,a,'b')).toBe('Moon 🌙');
    const {backup,code}=await createMessagingBackup('b');
    const original=new Map(device);
    device.clear();
    await expect(ensureMessagingKeys('b')).rejects.toThrow(/link/i);
    expect(directory.get('b')).toBe(b);
    await expect(linkMessagingDevice('a',backup,code)).rejects.toThrow();
    await expect(linkMessagingDevice('b',backup,code.slice(1))).rejects.toThrow();
    expect(device.size).toBe(0);
    await linkMessagingDevice('b',backup,code);
    await ensureMessagingKeys('b');
    expect(await decryptMessage(ciphertext,iv,a,'b')).toBe('Moon 🌙');
    expect(await decryptMessage(ciphertext,iv,b,'a')).toBeNull();
    for (const [k,v] of original) device.set(k,v);
    expect(await decryptMessage(ciphertext,iv,b,'a')).toBe('Moon 🌙');
    expect(await decryptMessage(ciphertext,iv,a,'b')).toBe('Moon 🌙');
  });
  it('adopts a matching legacy pair only for its registered account',async()=>{
    await ensureMessagingKeys('old');
    const legacy=[...device.values()][0];
    device.clear();
    device.set('spellful_dm_privkey',legacy);
    await ensureMessagingKeys('new');
    expect(directory.get('new')).not.toBe(directory.get('old'));
    await ensureMessagingKeys('old');
    expect(device.get('spellful_dm_v2:old')).toBe(legacy);
  });
  it.each([401, 404, 409, 503])('never registers after a failed directory lookup (%i)',async status=>{
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null,{status}));
    await expect(ensureMessagingKeys('old')).rejects.toThrow();
    expect(device.size).toBe(0);
    expect(fetch).toHaveBeenCalledOnce();
  });
  it('can send first, then reload and exchange messages with the original private key', async () => {
    const recipient = await messagingPublicKey('recipient');
    device.set('spellful_dm_v2:legacy', 'bad local data');
    const first = await encryptMessage('hello', recipient, 'legacy');
    expect(first).toMatchObject({senderPublicKey:directory.get('legacy'),recipientPublicKey:recipient});
    expect(device.get('spellful_dm_v2:legacy:previous')).toBe('bad local data');
    expect(await decryptMessage(first.ciphertext, first.iv, first.senderPublicKey, 'recipient')).toBe('hello');
    vi.resetModules();
    const reloaded = await import('../dm-crypto');
    expect(await reloaded.messagingPublicKey('legacy')).toBe(first.senderPublicKey);
    const reply = await reloaded.encryptMessage('welcome', first.senderPublicKey, 'recipient');
    expect(await reloaded.decryptMessage(reply.ciphertext, reply.iv, recipient, 'legacy')).toBe('welcome');
  });

  it('never registers an unusable pair when device storage is blocked', async () => {
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {});
    await expect(ensureMessagingKeys('legacy')).rejects.toThrow(/storage/);
    expect(directory.size).toBe(0);
  });

  it('provisions once even if the registration response is lost', async () => {
    losePost = true;
    await expect(ensureMessagingKeys('a')).rejects.toThrow(/lost/);
    expect(await messagingPublicKey('a')).toBe(directory.get('a'));
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('only resets after a verified mismatch and prevents the old device from sending', async () => {
    const a = await messagingPublicKey('a');
    const b = await messagingPublicKey('b');
    const first = await encryptMessage('before reset', b, 'a');
    const previous = device.get('spellful_dm_v2:a')!;
    device.set('spellful_dm_v2:a', 'invalid JSON');
    const mismatch = await ensureMessagingKeys('a').catch(error => error);
    expect(needsDeviceLink(mismatch)).toBe(true);
    expect(directory.get('a')).toBe(a);
    await expect(resetMessagingKey('b', mismatch)).rejects.toThrow();
    await expect(resetMessagingKey('a', new Error('network'))).rejects.toThrow();
    await resetMessagingKey('a', mismatch);
    const next = await messagingPublicKey('a');
    expect(next).not.toBe(a);
    expect(await decryptMessage(first.ciphertext, first.iv, b, 'a')).toBeNull();
    const reply = await encryptMessage('after reset', next, 'b');
    expect(await decryptMessage(reply.ciphertext, reply.iv, b, 'a')).toBe('after reset');
    await expect(resetMessagingKey('a', mismatch)).rejects.toThrow(/changed/);
    expect(await messagingPublicKey('a')).toBe(next);
    device.set('spellful_dm_v2:a', previous);
    await expect(encryptMessage('stale device', b, 'a')).rejects.toThrow(/link/i);
    expect(directory.get('a')).toBe(next);
  });

  it('adopts a committed reset after the response is lost, without a second rotation', async () => {
    const before = await messagingPublicKey('a');
    device.clear();
    const mismatch = await ensureMessagingKeys('a').catch(error => error);
    losePost = true;
    await expect(resetMessagingKey('a', mismatch)).rejects.toThrow(/lost/);
    const after = directory.get('a');
    expect(after).not.toBe(before);
    expect(await messagingPublicKey('a')).toBe(after);
    expect([...device.keys()]).toEqual(['spellful_dm_v2:a']);
  });

  it('classifies a concurrent first-registration conflict by re-reading the directory', async () => {
    const otherDevice = await messagingPublicKey('a');
    device.clear();
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({publicKey:null, keyVersion:null}));
    const conflict = await ensureMessagingKeys('a').catch(error => error);
    expect(needsDeviceLink(conflict)).toBe(true);
    expect(directory.get('a')).toBe(otherDevice);
  });
});
