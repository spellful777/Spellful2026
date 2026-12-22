// @vitest-environment node
import { describe,it,expect,vi,beforeEach,afterEach } from 'vitest';
import { createMessagingBackup, decryptMessage, encryptMessage, ensureMessagingKeys, linkMessagingDevice } from '../dm-crypto';

const directory = new Map<string,string>();
const device = new Map<string,string>();

beforeEach(()=>{
  directory.clear();device.clear();
  vi.stubGlobal('localStorage',{
    getItem: (name:string)=>device.get(name) ?? null,
    setItem: (name:string,value:string)=>device.set(name,value),
  });
  vi.stubGlobal('fetch',vi.fn(async (url:string,init:RequestInit)=>{
    if (init.method==='POST') {
      const {userId,publicKey}=JSON.parse(String(init.body));
      expect(JSON.parse(publicKey)).not.toHaveProperty('d');
      if (directory.has(userId)) return new Response(null,{status:409});
      directory.set(userId,publicKey);
      return Response.json({ok:true});
    }
    const userId=new URL(url,'https://test.invalid').searchParams.get('userId')!;
    if (!directory.has(userId)) return new Response(null,{status:404});
    return Response.json({publicKey:directory.get(userId)});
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
  it('never registers a replacement after a failed directory lookup',async()=>{
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null,{status:503}));
    await expect(ensureMessagingKeys('old')).rejects.toThrow();
    expect(device.size).toBe(0);
    expect(fetch).toHaveBeenCalledOnce();
  });
});
