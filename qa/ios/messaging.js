async function runSpellfulCheck() {
  // Executed inside the shipped app's WKWebView by the hosted XCTest bundle.
  if (window.Capacitor.getPlatform() !== 'ios') throw Error('iOS bridge missing');
  async function request(path, method = 'GET', body, canRetry = true) {
    const response = await fetch('/api' + path, {
      method, credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    // Switching between both members can hit the three-sign-ins-per-ten-seconds limit.
    if (response.status === 429 && path === '/auth/sign-in/email' && canRetry) {
      const delay = Number(response.headers.get('X-Retry-After') || response.headers.get('Retry-After') || 10);
      if (delay >= 0 && delay <= 15) {
        await new Promise(resolve => setTimeout(resolve, (delay + 1) * 1000));
        return request(path, method, body, false);
      }
    }
    if (!response.ok) throw Error(method + ' ' + path.split('?')[0] + ' returned ' + response.status);
    return response.json();
  }
  async function login(account) {
    await request('/auth/sign-in/email', 'POST', account);
    const session = await request('/auth/get-session');
    if (session?.user?.email !== account.email || !session.user.emailVerified) throw Error('Session mismatch');
    return session.user.id;
  }
  // The two QA members must use independent registered device keys.
  const algorithm = { name:'ECDH', namedCurve:'P-256' };
  async function setup(userId) {
    const slot = 'spellful_dm_v2:' + encodeURIComponent(userId);
    if (!localStorage.getItem(slot)) {
      const pair = await crypto.subtle.generateKey(algorithm, true, ['deriveKey']);
      if (!localStorage.getItem(slot)) localStorage.setItem(slot, JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)));
    }
    const {kty,crv,x,y} = JSON.parse(localStorage.getItem(slot));
    await request('/keys','POST',{ userId, publicKey: JSON.stringify({ kty, crv, x, y }) });
    await request('/messaging/privacy','PATCH',{whoCanMessage:'everyone'});
  }
  async function shared(me, peer) {
    const local = JSON.parse(localStorage.getItem('spellful_dm_v2:' + encodeURIComponent(me)));
    const remote = JSON.parse((await request('/keys?userId=' + encodeURIComponent(peer))).publicKey);
    if (local.x === remote.x && local.y === remote.y) throw Error('QA keys must differ');
    const secret = await crypto.subtle.importKey('jwk',local,algorithm,false,['deriveKey']);
    const pub = await crypto.subtle.importKey('jwk',remote,algorithm,false,[]);
    return crypto.subtle.deriveKey({name:'ECDH',public:pub},secret,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  const first = await login(accounts[0]);
  await setup(first);
  const ent = await request('/plus/entitlement');
  if (ent.isPlus !== false) throw Error('Unexpected initial entitlement');
  await request('/auth/sign-out', 'POST', {});
  const second = await login(accounts[1]);
  if (first === second) throw Error('Test users must differ');
  await setup(second);
  const { id } = await request('/conversations', 'POST', { recipientId: first });
  const thread = '/conversations/' + id;
  const key = await shared(second, first);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = 'Spellful iOS simulator delivery';
  const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const decode = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const ciphertext = await crypto.subtle.encrypt({name: 'AES-GCM',iv},key,new TextEncoder().encode(plain));
  const sent = await request(thread + '/messages', 'POST', { ciphertext: encode(ciphertext), iv: encode(iv), idempotencyKey: crypto.randomUUID() });
  await request('/auth/sign-out','POST',{});
  await login(accounts[0]);
  const messages = await request(thread + '/messages');
  const got = messages.messages.find(m => m.id === sent.id);
  if (!got) throw Error('Recipient did not receive message');
  const decrypted = await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(got.iv)},await shared(first,second),decode(got.ciphertext));
  if (new TextDecoder().decode(decrypted) !== plain) throw Error('Received text differs');
  await request(thread + '/state','PATCH',{isPinned:true});
  const list = await request('/conversations');
  if (!list.conversations.find(c=>c.id===id)?.isPinned) throw Error('Pin was not persisted');
  await request(thread,'DELETE');
  if ((await request('/conversations')).conversations.some(c=>c.id===id)) throw Error('Conversation still visible');
  if ((await request(thread + '/messages')).messages.some(m => m.id === sent.id)) throw Error('Cleared message still visible');
  await request('/auth/sign-out', 'POST', {});
  await login(accounts[1]);
  if (!(await request(thread + '/messages')).messages.some(m => m.id === sent.id)) throw Error('Sender lost their copy');
  return 'passed';
}
