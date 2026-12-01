import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { applySubscriptionDraft, draftOperation, createDraftWriter } from './app-store-subscription-draft.mjs';
import { SUBSCRIPTION_PLAN as P } from './app-store-subscription-plan.mjs';

function fixture({ blockPrice = false } = {}) {
  const state = { group: null, product: null, groupVersions: [], productVersions: [], prices: [], availability: [] };
  const writes = [];
  const usa = { type: 'territories', id: 'USA', attributes: { currency: 'USD' } };
  const point = { type: 'subscriptionPricePoints', id: 'real-apple-price-id', attributes: { customerPrice: '4.99' },
    relationships: { territory: { data: { type: 'territories', id: 'USA' } } } };
  const get = async path => {
    if (path === '/v1/apps') return { data: [{ id: 'app-1', attributes: { bundleId: P.bundleId } }] };
    if (path === '/v1/apps/app-1/subscriptionGroups') return { data: state.group ? [state.group] : [] };
    if (path === '/v1/subscriptionGroups/group-1/subscriptions') return { data: state.product ? [state.product] : [] };
    if (path === '/v1/apps/app-1/appAvailabilityV2') return { data: { id: 'availability-1', attributes: { availableInNewTerritories: false } } };
    if (path === '/v2/appAvailabilities/availability-1/territoryAvailabilities') return { data: [{ attributes: { available: true }, relationships: { territory: { data: { type: 'territories', id: 'USA' } } } }] };
    if (path === '/v1/subscriptionGroups/group-1/versions') return { data: state.groupVersions };
    if (path === '/v1/subscriptions/sub-1/versions') return { data: state.productVersions };
    if (path === '/v1/subscriptionGroups/group-1/subscriptionGroupLocalizations' || path === '/v1/subscriptions/sub-1/subscriptionLocalizations') return { data: [] };
    if (path === '/v1/subscriptionGroupVersions/group-version-1/localizations') return { data: state.groupVersions[0]?.localizations ?? [] };
    if (path === '/v1/subscriptionVersions/sub-version-1/localizations') return { data: state.productVersions[0]?.localizations ?? [] };
    if (path === '/v1/subscriptions/sub-1/planAvailabilities') return { data: state.availability };
    if (path === '/v1/subscriptionPlanAvailabilities/available-plan/availableTerritories') return { data: [usa] };
    if (path === '/v1/subscriptions/sub-1/pricePoints') return { data: [point], included: [usa] };
    if (path === '/v1/subscriptions/sub-1/prices') return { data: state.prices, included: [point, usa] };
    throw new Error(`Unexpected fixture path ${path}`);
  };
  const write = async (operation, ids) => {
    const { body } = draftOperation(operation, ids);
    writes.push({ operation, ids, body });
    let id;
    switch (operation) {
      case 'createGroup':
        id = 'group-1'; state.group = { id, type: body.data.type, attributes: body.data.attributes }; break;
      case 'createProduct':
        id = 'sub-1'; state.product = { id, type: body.data.type, attributes: { ...body.data.attributes, state: 'MISSING_METADATA' } }; break;
      case 'setMonthlyDuration':
        id = 'sub-1'; state.product.attributes.subscriptionPeriod = 'ONE_MONTH'; break;
      case 'createGroupVersion':
        id = 'group-version-1'; state.groupVersions.push({ id, type: body.data.type, attributes: { state: 'PREPARE_FOR_SUBMISSION' }, localizations: [] }); break;
      case 'createProductVersion':
        id = 'sub-version-1'; state.productVersions.push({ id, type: body.data.type, attributes: { state: 'PREPARE_FOR_SUBMISSION' }, localizations: [] }); break;
      case 'createGroupLocalization':
        id = 'group-locale-1'; state.groupVersions[0].localizations.push({ id, attributes: body.data.attributes }); break;
      case 'createProductLocalization':
        id = 'sub-locale-1'; state.productVersions[0].localizations.push({ id, attributes: body.data.attributes }); break;
      case 'createUsPrice':
        if (blockPrice) { const error = new Error('App Store Connect returned HTTP 409 for a draft operation.'); error.territoryRequired = true; throw error; }
        id = 'configured-price-1'; state.prices.push({ id, type: body.data.type, attributes: { ...body.data.attributes, preserved: false },
          relationships: { territory: { data: { type: 'territories', id: 'USA' } }, subscriptionPricePoint: { data: { type: 'subscriptionPricePoints', id: ids.pricePointId } } } }); break;
      default: throw new Error('Unexpected write.');
    }
    return { data: { type: body.data.type, id } };
  };
  return { state, writes, get, write };
}

test('creates and verifies the sole monthly draft, then reuses every resource without another write', async () => {
  const f = fixture();
  const first = await applySubscriptionDraft(f.get, f.write);
  assert.equal(first.status, 'DRAFT_CONFIGURATION_VERIFIED');
  assert.equal(f.writes.length, 7);
  assert.equal(first.verification.intendedDraft.description.length, 53);
  assert.equal(f.state.product.attributes.availableInAllTerritories, false);
  assert.deepEqual(first.verification.subscriptionAvailability.saleTerritories, []);
  assert.equal(first.productionBillingActivated, false);
  const second = await applySubscriptionDraft(f.get, f.write);
  assert.equal(second.status, 'DRAFT_CONFIGURATION_VERIFIED');
  assert.equal(f.writes.length, 7);
  assert.deepEqual(second.actions, []);
  assert.ok(f.writes.every(row => !/availability|review|release|offer|agreement/i.test(row.operation)));
});

test('an Apple price-availability requirement leaves verified draft metadata and never enables a market', async () => {
  const f = fixture({ blockPrice: true });
  const report = await applySubscriptionDraft(f.get, f.write);
  assert.equal(report.status, 'DRAFT_METADATA_VERIFIED_PRICE_BLOCKED');
  assert.match(report.priceGate, /No availability was changed/);
  assert.equal(f.state.prices.length, 0);
  assert.equal(f.state.availability.length, 0);
  assert.equal(f.writes.filter(row => row.operation === 'createUsPrice').length, 1);
  assert.equal(report.verification.productMetadata.versions[0].localizations[0].descriptionMatches, true);
});

test('refuses reviewed products, conflicting metadata, annual durations, prices and sale markets before writing', async () => {
  const changes = [
    f => { f.state.product.attributes.state = 'APPROVED'; },
    f => { f.state.product.attributes.subscriptionPeriod = 'ONE_YEAR'; },
    f => { f.state.productVersions[0].localizations[0].attributes.description = 'Another benefit promise'; },
    f => { f.state.prices[0].attributes.startDate = '2027-01-01'; },
    f => { delete f.state.prices[0].attributes.startDate; },
    f => { f.state.availability.push({ id: 'available-plan', attributes: { planType: 'UPFRONT', availableInNewTerritories: false } }); },
  ];
  for (const change of changes) {
    const f = fixture(); await applySubscriptionDraft(f.get, f.write);
    const count = f.writes.length; change(f);
    await assert.rejects(applySubscriptionDraft(f.get, f.write));
    assert.equal(f.writes.length, count);
  }
});

test('the writer cannot construct availability, submission, arbitrary URL or injected attribute mutations', async () => {
  for (const operation of ['setAvailability', 'submitForReview', 'https://outside.example', 'DELETE', 'release']) {
    assert.throws(() => draftOperation(operation, { appId: 'app-1' }), /not allowed/);
  }
  assert.throws(() => draftOperation('createProduct', { groupId: 'group-1', availableInAllTerritories: true }), /not allowed/);
  assert.throws(() => draftOperation('createGroup', { appId: 'secret\nvalue' }), /not allowed/);
  const price = draftOperation('createUsPrice', { subscriptionId: 'sub-1', pricePointId: 'canonical-price' });
  assert.equal(price.path, '/v1/subscriptionPrices');
  assert.deepEqual(price.body.data.attributes, { startDate: null, planType: 'UPFRONT' });
});

test('API failures expose neither private bodies nor credentials and do not retry writes', async () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  let calls = 0;
  const privateValue = 'PRIVATE_REVIEW_CONTACT_OR_CREDENTIAL';
  const write = createDraftWriter({ ASC_KEY_ID: 'key', ASC_ISSUER_ID: 'issuer', ASC_PRIVATE_KEY: privateKey }, async (url, options) => {
    calls++;
    assert.equal(url.origin, 'https://api.appstoreconnect.apple.com');
    assert.equal(options.redirect, 'error');
    assert.equal(options.method, 'POST');
    return { ok: false, status: 409, json: async () => ({ errors: [{ code: 'UNSUPPORTED_TERRITORY', detail: privateValue }] }) };
  });
  await assert.rejects(write('createUsPrice', { subscriptionId: 'sub-1', pricePointId: 'canonical-price' }), error => {
    assert.equal(error.territoryRequired, true);
    assert.ok(!error.message.includes(privateValue));
    assert.ok(!error.message.includes(privateKey));
    return true;
  });
  assert.equal(calls, 1);
});
