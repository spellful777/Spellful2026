import { connect, constants } from 'node:http2';
import { importPKCS8, SignJWT } from 'jose';
import { sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';

type EventKind = 'invitation'|'reply';
const topic = 'com.spellful.app';
export function validDeviceToken(value:unknown): value is string {
  return typeof value==='string' && /^(?:[0-9a-f]{2}){16,128}$/.test(value);
}
export function appleAlertsConfigured() {
  return !!(process.env.SPELLFUL_APNS_KEY_ID && process.env.SPELLFUL_APNS_TEAM_ID && process.env.SPELLFUL_APNS_PRIVATE_KEY &&
    ['production','sandbox'].includes(process.env.SPELLFUL_APNS_ENV ?? ''));
}

let auth: {until:number; value:Promise<string>} | undefined;
async function providerToken() {
  if (auth && Date.now()<auth.until) return auth.value;
  const value = (async()=>{
    const key = await importPKCS8(process.env.SPELLFUL_APNS_PRIVATE_KEY!.replace(/\\n/g,'\n'),'ES256');
    return new SignJWT({}).setProtectedHeader({alg:'ES256',kid:process.env.SPELLFUL_APNS_KEY_ID!})
      .setIssuer(process.env.SPELLFUL_APNS_TEAM_ID!).setIssuedAt().sign(key);
  })();
  auth = {until:Date.now()+45*60*1000,value};
  try { return await value; } catch (error) { auth=undefined; throw error; }
}

export function alertPayload(kind:EventKind) {
  // Do not send account identifiers, member names, message text or journal activity to APNs.
  return JSON.stringify({aps:{alert:{title:'Spellful',body:kind==='reply'?'You have a new reply.':'You have a new Coven invitation.'},sound:'default'}});
}

function deliver(token:string, authToken:string, kind:EventKind):Promise<number> {
  const origin = process.env.SPELLFUL_APNS_ENV === 'production' ? 'https://api.push.apple.com' : 'https://api.sandbox.push.apple.com';
  return new Promise((resolve)=>{
    const client = connect(origin);
    let status = 0;
    let finished = false;
    const finish = (code:number)=>{
      if (finished) return;
      finished=true;
      clearTimeout(timer);
      client.destroy();
      resolve(code);
    };
    const timer = setTimeout(()=>finish(0),6000);
    client.on('error',()=>finish(0));
    client.once('connect',()=>{
      if (finished) return;
      try {
        const request = client.request({
          [constants.HTTP2_HEADER_METHOD]:'POST', [constants.HTTP2_HEADER_PATH]:'/3/device/'+token,
          'apns-topic':topic, 'apns-push-type':'alert', 'apns-priority':'10', 'apns-expiration':'0',
          'apns-collapse-id':'spellful-'+kind, authorization:'bearer '+authToken,
        });
        request.on('response',headers=>{status=Number(headers[':status']);});
        request.on('error',()=>finish(0));
        request.on('end',()=>finish(status));
        request.resume();
        request.end(alertPayload(kind));
      } catch { finish(0); }
    });
  });
}

export async function sendAppleAlert(viewer:string, kind:EventKind) {
  if (!appleAlertsConfigured()) return;
  try {
    const key = kind==='reply' ? '$.communityReplies' : '$.covenInvitations';
    const [rows] = await db.execute(sql`SELECT d.token FROM spellful_apple_devices d
      JOIN session s ON s.id=d.session_id JOIN user u ON u.id=s.user_id
      WHERE s.user_id=${viewer} AND s.expires_at > NOW()
        AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(u.notification_preferences, ${key})), 'true') <> 'false'
      ORDER BY d.updated_at DESC LIMIT 8`);
    if (!Array.isArray(rows) || !rows.length) return;
    const authorization = await providerToken();
    await Promise.all(rows.map(async row=>{
      const token = (row as {token?:string}).token;
      if (!validDeviceToken(token)) return;
      const status = await deliver(token,authorization,kind);
      if (status===410) await db.execute(sql`DELETE FROM spellful_apple_devices WHERE token=${token}`);
      else if (status!==200) console.warn('apple.alert.delivery',status);
    }));
  } catch { console.warn('apple.alert.unavailable'); }
}
