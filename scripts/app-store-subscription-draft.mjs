#!/usr/bin/env node
// Narrow draft setup only. There is deliberately no sale-availability, review,
// release, agreement, offer, or arbitrary request operation in this writer.
import { sign } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createAppStoreClient } from './app-store-status.mjs';
import { SUBSCRIPTION_PLAN as P, readAppStoreSubscriptionPlan, readSubscriptionInventory,
  readDraftVersions, readSubscriptionAvailability, readConfiguredPrices,
  readUsPricePoint, resourceId, safeFailure } from './app-store-subscription-plan.mjs';

const ORIGIN = 'https://api.appstoreconnect.apple.com';
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const link = (type, id) => ({ data: { type, id } });
const draftStates = new Set(['MISSING_METADATA', 'READY_TO_SUBMIT', 'PREPARE_FOR_SUBMISSION']);
class DraftSetupError extends Error {}

function requireCondition(condition, message) {
  if (!condition) throw new DraftSetupError(message);
}

// Build exact payloads from an allowlisted operation, never a caller-supplied
// HTTP method, URL, or attributes object. Additional identifier keys are refused.
export function draftOperation(operation, ids = {}) {
  const specifications = {
    createGroup: ['appId'], createProduct: ['groupId'], setMonthlyDuration: ['subscriptionId'],
    createGroupVersion: ['groupId'], createProductVersion: ['subscriptionId'],
    createGroupLocalization: ['versionId'], createProductLocalization: ['versionId'],
    createUsPrice: ['subscriptionId', 'pricePointId'],
  };
  const keys = specifications[operation];
  requireCondition(keys && Object.keys(ids).length === keys.length
    && keys.every(key => resourceId(ids[key])), 'Draft operation or identifiers are not allowed.');
  let path, data, method = 'POST';
  switch (operation) {
    case 'createGroup':
      path = '/v1/subscriptionGroups';
      data = { type: 'subscriptionGroups', attributes: { referenceName: P.groupName },
        relationships: { app: link('apps', ids.appId) } }; break;
    case 'createProduct':
      path = '/v1/subscriptions';
      data = { type: 'subscriptions', attributes: { name: P.referenceName, productId: P.productId,
        subscriptionPeriod: P.subscriptionPeriod, groupLevel: 1, familySharable: false,
        availableInAllTerritories: false }, relationships: { group: link('subscriptionGroups', ids.groupId) } }; break;
    case 'setMonthlyDuration':
      method = 'PATCH'; path = `/v1/subscriptions/${encodeURIComponent(ids.subscriptionId)}`;
      data = { type: 'subscriptions', id: ids.subscriptionId, attributes: { subscriptionPeriod: P.subscriptionPeriod } }; break;
    case 'createGroupVersion':
      path = '/v1/subscriptionGroupVersions'; data = { type: 'subscriptionGroupVersions',
        relationships: { subscriptionGroup: link('subscriptionGroups', ids.groupId) } }; break;
    case 'createProductVersion':
      path = '/v1/subscriptionVersions'; data = { type: 'subscriptionVersions',
        relationships: { subscription: link('subscriptions', ids.subscriptionId) } }; break;
    case 'createGroupLocalization':
      path = '/v2/subscriptionGroupLocalizations';
      data = { type: 'subscriptionGroupLocalizations', attributes: { locale: P.locale, name: P.displayName },
        relationships: { version: link('subscriptionGroupVersions', ids.versionId) } }; break;
    case 'createProductLocalization':
      path = '/v2/subscriptionLocalizations';
      data = { type: 'subscriptionLocalizations', attributes: { locale: P.locale, name: P.displayName, description: P.description },
        relationships: { version: link('subscriptionVersions', ids.versionId) } }; break;
    case 'createUsPrice':
      path = '/v1/subscriptionPrices';
      data = { type: 'subscriptionPrices', attributes: { startDate: null, planType: P.planType },
        relationships: { subscription: link('subscriptions', ids.subscriptionId),
          subscriptionPricePoint: link('subscriptionPricePoints', ids.pricePointId) } }; break;
  }
  return { method, path, body: { data } };
}

export function createDraftWriter(env = process.env, fetchImpl = fetch) {
  const keyId = env.ASC_KEY_ID, issuer = env.ASC_ISSUER_ID;
  const privateKey = env.ASC_PRIVATE_KEY?.trim().replace(/^['"]|['"]$/g, '')
    .replace(/\\r\\n|\\n/g, '\n').replace(/\r\n/g, '\n');
  requireCondition(keyId && issuer && privateKey, 'Missing App Store Connect environment credentials.');
  return async function write(operation, ids) {
    const request = draftOperation(operation, ids);
    const now = Math.floor(Date.now() / 1000);
    const input = `${encode({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${encode({ iss: issuer, iat: now, exp: now + 300, aud: 'appstoreconnect-v1' })}`;
    let token;
    try { token = `${input}.${sign('sha256', Buffer.from(input), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`; }
    catch { throw new DraftSetupError('The App Store Connect signing key could not be loaded.'); }
    // Do not retry writes: if delivery is uncertain, rerun the read-only plan
    // before resuming so a successful first attempt is not duplicated.
    const response = await fetchImpl(new URL(request.path, ORIGIN), {
      method: request.method, redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(request.body),
    });
    if (!response.ok) {
      let territoryRequired = false;
      try {
        const errorBody = await response.json();
        territoryRequired = errorBody.errors?.some(row =>
          String(row.code ?? '').includes('UNSUPPORTED_TERRITORY') || String(row.detail ?? '').includes('UNSUPPORTED_TERRITORY')) === true;
      } catch { /* Error bodies are never exposed. */ }
      const error = new DraftSetupError(`App Store Connect returned HTTP ${response.status} for a draft operation.`);
      error.territoryRequired = operation === 'createUsPrice' && territoryRequired;
      throw error;
    }
    return response.json();
  };
}

function assertInventory(inventory) {
  requireCondition(inventory.groupCount <= 1 && inventory.groups.every(group => group.nameMatches),
    'Existing subscription groups conflict with the single Spellful Plus group.');
  requireCondition(inventory.productCount <= 1, 'More than one subscription exists; this helper cannot change that offering.');
  const product = inventory.groups[0]?.products[0];
  if (product) {
    requireCondition(product.resourceId && product.productId === P.productId && product.nameMatches,
      'Existing product identity or reference name conflicts with the requested draft.');
    requireCondition(draftStates.has(product.state), 'The subscription is not an unsubmitted draft.');
    requireCondition(product.subscriptionPeriod === null || product.subscriptionPeriod === P.subscriptionPeriod,
      'Existing subscription duration conflicts with one month.');
    requireCondition(product.groupLevel === 1 && product.familySharable === false,
      'Existing subscription level or Family Sharing differs from this draft plan.');
  }
  return { group: inventory.groups[0], product };
}

function assertDraftVersions(metadata, kind) {
  requireCondition(metadata.legacyLocalizationCount === 0, 'Legacy subscription localizations exist; inspect their migration before draft setup.');
  requireCondition(metadata.versions.length <= 1 && metadata.versions.every(row => row.state === 'PREPARE_FOR_SUBMISSION'),
    'Existing subscription metadata is ambiguous or has advanced beyond draft.');
  const version = metadata.versions[0];
  const locales = version?.localizations.filter(row => row.locale === P.locale) ?? [];
  requireCondition(locales.length <= 1, 'Multiple English-US subscription localizations exist.');
  if (locales.length) requireCondition(locales[0].nameMatches && (kind === 'subscription'
    ? locales[0].descriptionMatches : locales[0].usesDefaultAppName), 'Existing English-US subscription copy conflicts with the draft plan.');
  return { version, localized: locales.length === 1 };
}

function assertNoSaleAvailability(availability) {
  requireCondition(availability.saleTerritories.length === 0
    && availability.plans.every(plan => plan.availableInNewTerritories === false),
  'Subscription sale availability is already configured; this draft-only helper will not proceed.');
}

function assertPrices(prices, point) {
  requireCondition(prices.prices.length <= 1, 'Existing subscription prices are ambiguous or cover additional markets.');
  if (!prices.prices.length) return false;
  const price = prices.prices[0];
  requireCondition(point.resolved && price.territory === 'USA' && price.currency === 'USD'
    && price.customerPrice === '4.99' && price.planType === 'UPFRONT' && price.startDateKnown && price.startDate === null
    && price.pricePointId === point.matchingPricePointIds[0], 'Existing subscription price conflicts with the exact US$4.99 monthly draft.');
  return true;
}

function createdId(response, type) {
  requireCondition(response.data?.type === type && resourceId(response.data?.id), 'Apple did not return the expected draft resource.');
  return response.data.id;
}

export async function applySubscriptionDraft(get, write, initialReport) {
  const before = initialReport ?? await readAppStoreSubscriptionPlan(get);
  requireCondition(before.inventory.status === 'available' && before.appAvailability.status === 'available',
    'Complete app and subscription metadata must be readable before draft setup.');
  let { group, product } = assertInventory(before.inventory);
  const actions = [];
  // Preflight all existing draft data before the first mutation.
  if (group) {
    requireCondition(before.groupMetadata.status === 'available', 'Subscription group versions could not be read.');
    assertDraftVersions(before.groupMetadata, 'subscriptionGroup');
  }
  if (product) {
    for (const key of ['productMetadata', 'subscriptionAvailability', 'configuredPrices', 'pricePoint']) {
      requireCondition(before[key].status === 'available', 'Existing subscription details could not be completely read.');
    }
    assertDraftVersions(before.productMetadata, 'subscription');
    assertNoSaleAvailability(before.subscriptionAvailability);
    assertPrices(before.configuredPrices, before.pricePoint);
  }

  if (!group) {
    const id = createdId(await write('createGroup', { appId: before.appId }), 'subscriptionGroups');
    ({ group, product } = assertInventory(await readSubscriptionInventory(get, before.appId)));
    requireCondition(group?.groupId === id && !product, 'New subscription group failed read-back verification.');
    actions.push('Created and verified the Spellful Plus group.');
  }
  if (!product) {
    const id = createdId(await write('createProduct', { groupId: group.groupId }), 'subscriptions');
    ({ group, product } = assertInventory(await readSubscriptionInventory(get, before.appId)));
    requireCondition(product?.resourceId === id && product.subscriptionPeriod === 'ONE_MONTH', 'New monthly subscription failed read-back verification.');
    assertNoSaleAvailability(await readSubscriptionAvailability(get, id));
    actions.push('Created and verified com.spellful.plus.monthly without sale availability.');
  } else if (product.subscriptionPeriod === null) {
    await write('setMonthlyDuration', { subscriptionId: product.resourceId });
    ({ group, product } = assertInventory(await readSubscriptionInventory(get, before.appId)));
    requireCondition(product?.subscriptionPeriod === 'ONE_MONTH', 'Monthly duration failed read-back verification.');
    actions.push('Set and verified the one-month duration.');
  }

  for (const kind of ['subscriptionGroup', 'subscription']) {
    const isGroup = kind === 'subscriptionGroup', id = isGroup ? group.groupId : product.resourceId;
    let metadata = await readDraftVersions(get, kind, id);
    let { version, localized } = assertDraftVersions(metadata, kind);
    if (!version) {
      const versionId = createdId(await write(isGroup ? 'createGroupVersion' : 'createProductVersion',
        isGroup ? { groupId: id } : { subscriptionId: id }), `${kind}Versions`);
      metadata = await readDraftVersions(get, kind, id);
      ({ version, localized } = assertDraftVersions(metadata, kind));
      requireCondition(version?.resourceId === versionId, 'Draft metadata version failed read-back verification.');
      actions.push(`Created and verified the ${isGroup ? 'group' : 'product'} metadata draft.`);
    }
    if (!localized) {
      const localizationId = createdId(await write(isGroup ? 'createGroupLocalization' : 'createProductLocalization',
        { versionId: version.resourceId }), `${kind}Localizations`);
      metadata = await readDraftVersions(get, kind, id);
      const verified = assertDraftVersions(metadata, kind);
      requireCondition(verified.localized && verified.version.localizations.some(row => row.resourceId === localizationId),
        'English-US subscription localization failed read-back verification.');
      actions.push(`Created and verified the ${isGroup ? 'group' : 'product'} English-US localization.`);
    }
  }

  const [point, prices, availability] = await Promise.all([
    readUsPricePoint(get, product.resourceId), readConfiguredPrices(get, product.resourceId), readSubscriptionAvailability(get, product.resourceId),
  ]);
  assertNoSaleAvailability(availability);
  requireCondition(point.resolved, 'Apple did not provide exactly one verified USA/USD/4.99 UPFRONT price point.');
  let priceGate = null;
  if (!assertPrices(prices, point)) {
    try {
      const priceId = createdId(await write('createUsPrice', {
        subscriptionId: product.resourceId, pricePointId: point.matchingPricePointIds[0],
      }), 'subscriptionPrices');
      const afterPrices = await readConfiguredPrices(get, product.resourceId);
      requireCondition(assertPrices(afterPrices, point) && afterPrices.prices[0].resourceId === priceId, 'US$4.99 price failed read-back verification.');
      actions.push('Set and verified the US$4.99 UPFRONT price for the one-month draft.');
    } catch (error) {
      if (!error.territoryRequired) throw error;
      priceGate = 'Apple requires subscription territory availability before accepting this price. No availability was changed; pricing and Sandbox purchase testing remain incomplete.';
    }
  }

  const after = await readAppStoreSubscriptionPlan(get);
  for (const key of ['inventory', 'appAvailability', 'groupMetadata', 'productMetadata', 'pricePoint', 'configuredPrices', 'subscriptionAvailability']) {
    requireCondition(after[key].status === 'available', 'Final draft verification was incomplete.');
  }
  const final = assertInventory(after.inventory);
  requireCondition(final.product?.resourceId === product.resourceId && final.product.subscriptionPeriod === 'ONE_MONTH', 'Final draft identity verification failed.');
  requireCondition(assertDraftVersions(after.groupMetadata, 'subscriptionGroup').localized
    && assertDraftVersions(after.productMetadata, 'subscription').localized, 'Final draft localizations are incomplete.');
  assertNoSaleAvailability(after.subscriptionAvailability);
  requireCondition(JSON.stringify(after.appAvailability) === JSON.stringify(before.appAvailability), 'App availability changed during draft setup; inspect before continuing.');
  if (priceGate) requireCondition(after.configuredPrices.prices.length === 0, 'Price state changed after the rejected draft price request.');
  else requireCondition(assertPrices(after.configuredPrices, after.pricePoint), 'Final subscription price verification failed.');
  return { status: priceGate ? 'DRAFT_METADATA_VERIFIED_PRICE_BLOCKED' : 'DRAFT_CONFIGURATION_VERIFIED', actions, priceGate,
    submittedForReview: false, saleAvailabilityChanged: false, productionBillingActivated: false, verification: after };
}

async function main() {
  requireCondition(process.argv.length <= 3 && (!process.argv[2] || process.argv[2] === '--apply-draft'),
    'Usage: node scripts/app-store-subscription-draft.mjs [--apply-draft]');
  const get = createAppStoreClient();
  const plan = await readAppStoreSubscriptionPlan(get);
  const report = process.argv[2] === '--apply-draft'
    ? await applySubscriptionDraft(get, createDraftWriter(), plan) : plan;
  const output = JSON.stringify(report, null, 2);
  console.log(output);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `\n## Spellful Plus draft setup\n\n\`\`\`json\n${output}\n\`\`\`\n`);
  if (report.priceGate) process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(JSON.stringify({ error: 'Draft setup stopped. Run the read-only subscription plan before resuming; prior draft writes may have succeeded.',
      reason: error instanceof DraftSetupError ? error.message : 'A request or verification could not be completed.', ...safeFailure(error) }));
    process.exitCode = 1;
  });
}
