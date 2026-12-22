import { afterEach, describe, expect, it, vi } from 'vitest';
import { PLUS_PRODUCT_ID, restorePurchases } from './storekit';

const store = vi.hoisted(() => ({
  restorePurchases: vi.fn(),
  getPurchases: vi.fn(),
  finishTransaction: vi.fn(),
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'ios' } }));
vi.mock('@capgo/native-purchases', () => ({ NativePurchases: store, PURCHASE_TYPE: { SUBS: 'subs' } }));

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('Spellful Plus restore', () => {
  const receipt = { productIdentifier: PLUS_PRODUCT_ID, transactionId: '123', needsFinish: true, jwsRepresentation: 'signed' };

  it('ignores unrelated products and requests current subscriptions only', async () => {
    store.getPurchases.mockResolvedValue({ purchases: [{ ...receipt, productIdentifier: 'other' }] });
    vi.stubGlobal('fetch', vi.fn());
    expect((await restorePurchases()).error).toBe('NO_TRANSACTIONS');
    expect(store.getPurchases).toHaveBeenCalledWith({ productType: 'subs', onlyCurrentEntitlements: true });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('leaves an account mismatch unfinished', async () => {
    store.getPurchases.mockResolvedValue({ purchases: [receipt] });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'ACCOUNT_MISMATCH' }) }));
    expect((await restorePurchases()).error).toBe('ACCOUNT_MISMATCH');
    expect(store.finishTransaction).not.toHaveBeenCalled();
  });

  it('retains verified access when finishing a restored purchase must be retried', async () => {
    store.getPurchases.mockResolvedValue({ purchases: [receipt] });
    store.finishTransaction.mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, isPlus: true }) }));
    expect((await restorePurchases()).isPlus).toBe(true);
    expect(store.finishTransaction).toHaveBeenCalledWith({ transactionId: '123' });
  });

  it('handles cancellation without submitting anything', async () => {
    store.restorePurchases.mockRejectedValue(new Error('User cancelled'));
    expect((await restorePurchases()).error).toBe('USER_CANCELLED');
    expect(store.getPurchases).not.toHaveBeenCalled();
  });
});
