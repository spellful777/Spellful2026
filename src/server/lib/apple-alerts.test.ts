import { afterEach, expect, it, vi } from 'vitest';
import { alertPayload, appleAlertsConfigured, sendAppleAlert, validDeviceToken } from './apple-alerts';
import { db } from '@/server/db/client.js';
vi.mock('@/server/db/client.js',()=>({db:{execute:vi.fn()}}));
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks();});
it('accepts only bounded hex device tokens',()=>{
  expect(validDeviceToken('fe'.repeat(32))).toBe(true);
  for(const value of [NaN,'','zz'.repeat(32),'aa'.repeat(129),'aa'.repeat(20)+'/path']) expect(validDeviceToken(value)).toBe(false);
});
it('uses a generic payload with no actor or account metadata',()=>{
  for(const kind of ['reply','invitation'] as const) {
    const data=JSON.parse(alertPayload(kind));
    expect(data).toEqual({aps:{sound:'default',alert:{title:'Spellful',body:expect.any(String)}}});
  }
});
it('does not query devices or attempt delivery when credentials are absent',async()=>{
  vi.stubEnv('SPELLFUL_APNS_PRIVATE_KEY','');
  expect(appleAlertsConfigured()).toBe(false);
  await sendAppleAlert('test','reply');
  expect(db.execute).not.toHaveBeenCalled();
});
