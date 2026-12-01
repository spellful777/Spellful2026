import test from 'node:test';
import assert from 'node:assert/strict';
import { readAppStoreSubscriptionPlan, readUsPricePoint, readCollection } from './app-store-subscription-plan.mjs';

const privateValue = 'PRIVATE_CONTACT_CREDENTIAL_REVIEW_TEXT';
const app = { data: [{ id: 'app-1', attributes: { bundleId: 'com.spellful.app', contactEmail: privateValue } }] };
const territory = (code, available) => ({ attributes: { available }, relationships: { territory: { data: { type: 'territories', id: code } } } });

test('an absent product leaves its price point unresolved and never guesses sale markets', async () => {
  const calls = [];
  const get = async (path, params) => {
    calls.push({ path, params });
    if (path === '/v1/apps') return app;
    if (path.endsWith('/subscriptionGroups')) return { data: [] };
    if (path.endsWith('/appAvailabilityV2')) return { data: { id: 'availability-1', attributes: { availableInNewTerritories: false } } };
    if (path === '/v2/appAvailabilities/availability-1/territoryAvailabilities') {
      return params.cursor ? { data: [territory('CAN', false)] }
        : { data: [territory('USA', true)], links: { next: `https://api.appstoreconnect.apple.com${path}?cursor=next` } };
    }
    throw new Error(`Unexpected fixture path ${path}`);
  };
  const report = await readAppStoreSubscriptionPlan(get);
  assert.equal(report.inventory.productCount, 0);
  assert.equal(report.pricePoint.status, 'unresolved');
  assert.equal(report.intendedDraft.saleTerritories, null);
  assert.equal(report.appAvailability.usaAvailable, true);
  assert.deepEqual(report.appAvailability.territories, [{ territory: 'CAN', available: false }, { territory: 'USA', available: true }]);
  assert.ok(!calls.some(row => row.path.includes('pricePoints')));
  assert.ok(!JSON.stringify(report).includes(privateValue));
  assert.ok(!JSON.stringify(calls).match(/contactEmail|reviewNote|demoAccount/));
});

test('price lookup requires the exact USA currency and decimal price and refuses ambiguity', async () => {
  const point = (id, amount, territory = 'USA') => ({ id, type: 'subscriptionPricePoints',
    attributes: { customerPrice: amount, proceeds: privateValue }, relationships: { territory: { data: { type: 'territories', id: territory } } } });
  let points = [point('price-us', '4.990'), point('price-near', '4.999'), point('price-ca', '4.99', 'CAN')];
  let currency = 'USD';
  const get = async (path, params) => {
    assert.equal(path, '/v1/subscriptions/sub-1/pricePoints');
    assert.equal(params['filter[territory]'], 'USA');
    assert.equal(params['filter[planType]'], 'UPFRONT');
    return { data: points, included: [{ type: 'territories', id: 'USA', attributes: { currency } }] };
  };
  const exact = await readUsPricePoint(get, 'sub-1');
  assert.equal(exact.resolved, true);
  assert.deepEqual(exact.matchingPricePointIds, ['price-us']);
  points = [...points, point('second-us', '4.99')];
  assert.equal((await readUsPricePoint(get, 'sub-1')).resolved, false);
  points = [point('price-us', '4.99')]; currency = 'CAD';
  assert.equal((await readUsPricePoint(get, 'sub-1')).resolved, false);
  assert.ok(!JSON.stringify(exact).includes(privateValue));
});

test('unreadable collections are not reported as empty, and pagination cannot leave Apple or change collections', async () => {
  const get = async path => {
    if (path === '/v1/apps') return app;
    throw new Error(`App Store Connect returned HTTP 403 for ${privateValue}`);
  };
  const report = await readAppStoreSubscriptionPlan(get);
  assert.equal(report.inventory.status, 'unavailable');
  assert.equal(report.inventory.httpStatus, 403);
  assert.equal(report.inventory.groupCount, undefined);
  assert.ok(!JSON.stringify(report).includes(privateValue));
  for (const next of ['https://outside.example/v1/subscriptions/sub-1/prices', 'https://api.appstoreconnect.apple.com/v1/users']) {
    let calls = 0;
    await assert.rejects(readCollection(async () => { calls++; return { data: [], links: { next } }; }, '/v1/subscriptions/sub-1/prices'), /Unexpected subscription pagination endpoint/);
    assert.equal(calls, 1);
  }
});
