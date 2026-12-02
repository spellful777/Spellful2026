import { describe, expect, it } from 'vitest';
import { interpretPlaySubscription, type PlaySubscription } from './google-play-api';
import { PLAY_BASE_PLAN, PLAY_PRODUCT } from '@/lib/google-play';

const purchase: PlaySubscription = {
  externalAccountIdentifiers: { obfuscatedExternalAccountId: 'member-A' },
  lineItems: [{ productId: PLAY_PRODUCT, offerDetails: { basePlanId: PLAY_BASE_PLAN }, expiryTime: '2030-01-01T00:00:00Z' }],
};
describe('Google Play subscription verification', () => {
  it.each([
    ['ACTIVE', 'active'], ['CANCELED', 'active'], ['IN_GRACE_PERIOD', 'grace_period'],
    ['ON_HOLD', 'inactive'], ['PAUSED', 'inactive'], ['EXPIRED', 'inactive'], ['PENDING', 'pending'],
  ])('maps %s from Play', (state, status) => {
    const result = interpretPlaySubscription({ ...purchase, subscriptionState: 'SUBSCRIPTION_STATE_' + state }, 'member-A');
    expect(result).toEqual({ status, isTest: false, expiresAt: new Date('2030-01-01') });
  });
  it('separates test purchases and rejects different or missing account bindings', () => {
    expect(interpretPlaySubscription({ ...purchase, testPurchase: {} }, 'member-A').isTest).toBe(true);
    expect(() => interpretPlaySubscription(purchase, 'member-B')).toThrow('ACCOUNT_MISMATCH');
    expect(() => interpretPlaySubscription({ ...purchase, externalAccountIdentifiers: undefined }, 'member-A')).toThrow('ACCOUNT_MISMATCH');
  });
  it('requires the correct plan and a valid expiry to grant access', () => {
    expect(() => interpretPlaySubscription({ ...purchase, lineItems: [] }, 'member-A')).toThrow('UNKNOWN_PRODUCT');
    expect(() => interpretPlaySubscription({ ...purchase, subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
      lineItems: [{ productId: PLAY_PRODUCT, offerDetails: { basePlanId: PLAY_BASE_PLAN } }] }, 'member-A')).toThrow('INVALID_EXPIRY');
  });
});
