import { afterEach, expect, it, vi } from 'vitest';
const store = vi.hoisted(() => ({ getProducts: vi.fn(), purchaseProduct: vi.fn(), restorePurchases: vi.fn(), getPurchases: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' } }));
vi.mock('@capgo/native-purchases', () => ({ NativePurchases: store, PURCHASE_TYPE: { SUBS: 'subs' } }));
import { fetchPlusProduct, purchasePlus, restorePurchases } from '../storekit';
import { PLAY_PRODUCT } from '../google-play';
const account = '12345678-abcd-abcd-abcd-123456789abc';
const transaction = { productIdentifier: PLAY_PRODUCT, purchaseToken: 'fixture', purchaseState: '1' };
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });
it('shows the price for the configured monthly base plan', async () => {
  store.getProducts.mockResolvedValue({ products: [
    { identifier: 'annual', planIdentifier: PLAY_PRODUCT, priceString: '$30' },
    { identifier: 'monthly', planIdentifier: PLAY_PRODUCT, priceString: '€4,99' },
  ] });
  expect(await fetchPlusProduct()).toMatchObject({ productId: PLAY_PRODUCT, displayPrice: '€4,99' });
});
it('binds the purchase to the member and verifies completed purchases and restores on the server', async () => {
  const verify = vi.fn().mockImplementation(() => Promise.resolve(Response.json({ ok: true, isPlus: true })));
  vi.stubGlobal('fetch', verify);
  store.purchaseProduct.mockResolvedValue(transaction);
  store.getPurchases.mockResolvedValue({ purchases: [transaction] });
  expect((await purchasePlus(account)).isPlus).toBe(true);
  expect(store.purchaseProduct).toHaveBeenCalledWith(expect.objectContaining({ planIdentifier: 'monthly', appAccountToken: account, autoAcknowledgePurchases: false }));
  expect((await restorePurchases()).isPlus).toBe(true);
  expect(verify).toHaveBeenCalledTimes(2);
  expect(verify).toHaveBeenCalledWith('/api/plus/verify-google', expect.objectContaining({ body: '{"purchaseToken":"fixture"}' }));
});
it('waits for Google Play to finish a pending payment', async () => {
  const verify = vi.fn(); vi.stubGlobal('fetch', verify);
  store.purchaseProduct.mockResolvedValue({ ...transaction, purchaseState: '2' });
  expect(await purchasePlus(account)).toMatchObject({ isPlus: false, error: 'PAYMENT_PENDING' });
  expect(verify).not.toHaveBeenCalled();
});
