#!/usr/bin/env node
// Read-only, projected metadata for the exact Spellful Plus draft. Never print
// raw responses, credentials, review notes, contact details, or asset URLs.
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createAppStoreClient } from './app-store-status.mjs';

export const SUBSCRIPTION_PLAN = Object.freeze({
  bundleId: 'com.spellful.app', groupName: 'Spellful Plus',
  productId: 'com.spellful.plus.monthly', referenceName: 'Spellful Plus',
  subscriptionPeriod: 'ONE_MONTH', groupLevel: 1, familySharable: false,
  locale: 'en-US', displayName: 'Spellful Plus',
  description: 'Custom avatars, premium banners, accents and a badge.',
  baseTerritory: 'USA', currency: 'USD', customerPrice: '4.99', planType: 'UPFRONT',
  saleTerritories: null, introductoryOffer: null,
});

const ORIGIN = 'https://api.appstoreconnect.apple.com';
const productFields = 'name,productId,state,subscriptionPeriod,groupLevel,familySharable';
const safeScalar = value => typeof value === 'string' && /^[A-Za-z0-9._-]{1,150}$/.test(value) ? value : null;
export const resourceId = value => typeof value === 'string' && /^[A-Za-z0-9._=+/-]{1,512}$/.test(value) ? value : null;
const pathFor = (type, id, relationship) => `/v1/${type}/${encodeURIComponent(id)}/${relationship}`;
const boolean = value => typeof value === 'boolean' ? value : null;
const related = (rows, type, id) => rows.find(row => row.type === type && row.id === id);

export function safeFailure(error) {
  const httpStatus = /returned HTTP (\d{3})\b/.exec(String(error?.message ?? ''))?.[1];
  return { status: 'unavailable', httpStatus: httpStatus ? Number(httpStatus) : null };
}

async function inspect(fn) {
  try { return { status: 'available', ...await fn() }; }
  catch (error) { return safeFailure(error); }
}

// Complete a collection or fail closed. Never follow links off Apple's origin
// or outside the originally requested collection, even if the API supplies one.
export async function readCollection(get, path, params = {}) {
  const data = [], included = [], seen = new Set();
  let nextParams = params;
  for (let page = 0; page < 50; page++) {
    const cursor = new URLSearchParams(nextParams).toString();
    if (seen.has(cursor)) throw new Error('Repeated subscription pagination cursor.');
    seen.add(cursor);
    const response = await get(path, nextParams);
    if (!Array.isArray(response.data)) throw new Error('Unexpected subscription collection.');
    data.push(...response.data);
    included.push(...(Array.isArray(response.included) ? response.included : []));
    if (!response.links?.next) {
      if (Number.isInteger(response.meta?.paging?.total) && response.meta.paging.total > data.length) {
        throw new Error('Incomplete subscription collection.');
      }
      return { data, included };
    }
    const next = new URL(response.links.next, ORIGIN);
    if (next.origin !== ORIGIN || next.pathname !== path || next.username || next.password || next.hash) {
      throw new Error('Unexpected subscription pagination endpoint.');
    }
    nextParams = { ...params, ...Object.fromEntries(next.searchParams) };
  }
  throw new Error('Subscription pagination limit reached.');
}

export async function resolveSpellfulApp(get) {
  const response = await get('/v1/apps', {
    'filter[bundleId]': SUBSCRIPTION_PLAN.bundleId, 'fields[apps]': 'bundleId', limit: 2,
  });
  if (response.data?.length !== 1 || response.data[0].attributes?.bundleId !== SUBSCRIPTION_PLAN.bundleId
    || !resourceId(response.data[0].id)) throw new Error('The existing Spellful app could not be uniquely resolved.');
  return response.data[0].id;
}

export async function readSubscriptionInventory(get, appId) {
  const groups = await readCollection(get, pathFor('apps', appId, 'subscriptionGroups'), {
    'fields[subscriptionGroups]': 'referenceName', limit: 200,
  });
  const projected = await Promise.all(groups.data.map(async group => {
    if (!resourceId(group.id)) throw new Error('Invalid subscription group identifier.');
    const products = await readCollection(get, pathFor('subscriptionGroups', group.id, 'subscriptions'), {
      'fields[subscriptions]': productFields, limit: 200,
    });
    return { groupId: group.id, nameMatches: group.attributes?.referenceName === SUBSCRIPTION_PLAN.groupName,
      products: products.data.map(row => ({ resourceId: resourceId(row.id),
        productId: safeScalar(row.attributes?.productId),
        nameMatches: row.attributes?.name === SUBSCRIPTION_PLAN.referenceName,
        state: safeScalar(row.attributes?.state), subscriptionPeriod: safeScalar(row.attributes?.subscriptionPeriod),
        groupLevel: Number.isInteger(row.attributes?.groupLevel) ? row.attributes.groupLevel : null,
        familySharable: boolean(row.attributes?.familySharable) })) };
  }));
  return { groupCount: projected.length, productCount: projected.reduce((sum, row) => sum + row.products.length, 0), groups: projected };
}

export async function readAppAvailability(get, appId) {
  const response = await get(pathFor('apps', appId, 'appAvailabilityV2'), {
    'fields[appAvailabilities]': 'availableInNewTerritories',
  });
  if (response.data === null) return { configured: false, availableInNewTerritories: null, territories: [] };
  if (!resourceId(response.data?.id)) throw new Error('Unexpected app availability response.');
  const territories = await readCollection(get, `/v2/appAvailabilities/${encodeURIComponent(response.data.id)}/territoryAvailabilities`, {
    include: 'territory', 'fields[territoryAvailabilities]': 'available,territory',
    'fields[territories]': 'currency', limit: 200,
  });
  const rows = territories.data.map(row => ({
    territory: safeScalar(row.relationships?.territory?.data?.id), available: boolean(row.attributes?.available),
  })).sort((a, b) => String(a.territory).localeCompare(String(b.territory)));
  if (rows.some(row => !row.territory || row.available === null)) throw new Error('Incomplete app availability response.');
  return { configured: true, availableInNewTerritories: boolean(response.data.attributes?.availableInNewTerritories),
    territories: rows, usaAvailable: rows.find(row => row.territory === 'USA')?.available ?? null };
}

export async function readDraftVersions(get, kind, id) {
  if (!['subscription', 'subscriptionGroup'].includes(kind)) throw new Error('Invalid subscription version kind.');
  const versionType = `${kind}Versions`;
  const versions = await readCollection(get, pathFor(`${kind}s`, id, 'versions'), {
    [`fields[${versionType}]`]: 'state', limit: 200,
  });
  const rows = await Promise.all(versions.data.map(async version => {
    if (!resourceId(version.id)) throw new Error('Invalid subscription version identifier.');
    const localizationType = `${kind}Localizations`;
    const localizations = await readCollection(get, pathFor(versionType, version.id, 'localizations'), {
      [`fields[${localizationType}]`]: kind === 'subscription' ? 'locale,name,description' : 'locale,name,customAppName', limit: 200,
    });
    return { resourceId: version.id, state: safeScalar(version.attributes?.state),
      localizations: localizations.data.map(row => ({ resourceId: resourceId(row.id), locale: safeScalar(row.attributes?.locale),
        nameMatches: row.attributes?.name === SUBSCRIPTION_PLAN.displayName,
        ...(kind === 'subscription' ? { descriptionMatches: row.attributes?.description === SUBSCRIPTION_PLAN.description }
          : { usesDefaultAppName: row.attributes?.customAppName == null || row.attributes.customAppName === '' }) })) };
  }));
  // Existing pre-4.4.1 metadata may have no version. Read it explicitly rather
  // than interpreting an empty version list as permission to replace its copy.
  let legacyLocalizationCount = 0;
  if (!rows.length) {
    const legacy = await readCollection(get, pathFor(`${kind}s`, id, `${kind}Localizations`), {
      [`fields[${kind}Localizations]`]: 'locale', limit: 200,
    });
    legacyLocalizationCount = legacy.data.length;
  }
  return { versions: rows, legacyLocalizationCount };
}

export async function readSubscriptionAvailability(get, id) {
  const result = await readCollection(get, pathFor('subscriptions', id, 'planAvailabilities'), {
    'fields[subscriptionPlanAvailabilities]': 'planType,availableInNewTerritories', limit: 200,
  });
  const plans = await Promise.all(result.data.map(async row => {
    if (!resourceId(row.id)) throw new Error('Invalid subscription availability identifier.');
    const territories = await readCollection(get, pathFor('subscriptionPlanAvailabilities', row.id, 'availableTerritories'), {
      'fields[territories]': 'currency', limit: 200,
    });
    const ids = territories.data.map(territory => safeScalar(territory.id));
    if (ids.some(id => !id)) throw new Error('Unexpected subscription territory.');
    return { planType: safeScalar(row.attributes?.planType),
      availableInNewTerritories: boolean(row.attributes?.availableInNewTerritories), territories: ids.sort() };
  }));
  return { plans, saleTerritories: [...new Set(plans.flatMap(plan => plan.territories))].sort() };
}

const decimal = value => typeof value === 'string' && /^\d+(\.\d+)?$/.test(value)
  ? value.replace(/^0+(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') : null;

export async function readUsPricePoint(get, id) {
  const result = await readCollection(get, pathFor('subscriptions', id, 'pricePoints'), {
    'filter[territory]': 'USA', 'filter[planType]': 'UPFRONT', include: 'territory',
    'fields[subscriptionPricePoints]': 'customerPrice,territory', 'fields[territories]': 'currency', limit: 200,
  });
  const currency = related(result.included, 'territories', 'USA')?.attributes?.currency;
  const matches = result.data.filter(row => row.relationships?.territory?.data?.id === 'USA'
    && decimal(row.attributes?.customerPrice) === '4.99');
  const ids = [...new Set(matches.map(row => resourceId(row.id)))];
  return { targetTerritory: 'USA', targetCurrency: 'USD', targetCustomerPrice: '4.99', planType: 'UPFRONT',
    currencyVerified: currency === 'USD', matchingPricePointIds: ids,
    resolved: currency === 'USD' && ids.length === 1 && ids[0] !== null };
}

export async function readConfiguredPrices(get, id) {
  const result = await readCollection(get, pathFor('subscriptions', id, 'prices'), {
    include: 'subscriptionPricePoint,territory',
    'fields[subscriptionPrices]': 'startDate,planType,preserved,subscriptionPricePoint,territory',
    'fields[subscriptionPricePoints]': 'customerPrice', 'fields[territories]': 'currency', limit: 200,
  });
  return { prices: result.data.map(row => {
    const territory = row.relationships?.territory?.data?.id;
    const pricePointId = row.relationships?.subscriptionPricePoint?.data?.id;
    return { resourceId: resourceId(row.id), territory: safeScalar(territory),
      currency: safeScalar(related(result.included, 'territories', territory)?.attributes?.currency),
      pricePointId: resourceId(pricePointId), customerPrice: decimal(related(result.included, 'subscriptionPricePoints', pricePointId)?.attributes?.customerPrice),
      planType: safeScalar(row.attributes?.planType),
      startDateKnown: row.attributes?.startDate === null || /^\d{4}-\d{2}-\d{2}$/.test(row.attributes?.startDate ?? ''),
      startDate: row.attributes?.startDate === null ? null : safeScalar(row.attributes?.startDate),
      preserved: boolean(row.attributes?.preserved) };
  }) };
}

export async function readAppStoreSubscriptionPlan(get) {
  const appId = await resolveSpellfulApp(get);
  const [inventory, appAvailability] = await Promise.all([
    inspect(() => readSubscriptionInventory(get, appId)), inspect(() => readAppAvailability(get, appId)),
  ]);
  const matchingGroups = inventory.groups?.filter(group => group.nameMatches) ?? [];
  const matchingProducts = inventory.groups?.flatMap(group => group.products.filter(row => row.productId === SUBSCRIPTION_PLAN.productId)) ?? [];
  const group = matchingGroups.length === 1 ? matchingGroups[0] : null;
  const product = matchingProducts.length === 1 ? matchingProducts[0] : null;
  const groupMetadata = group ? await inspect(() => readDraftVersions(get, 'subscriptionGroup', group.groupId))
    : { status: 'unresolved', reason: 'REQUIRES_UNIQUE_EXISTING_GROUP' };
  const [productMetadata, pricePoint, configuredPrices, subscriptionAvailability] = product ? await Promise.all([
    inspect(() => readDraftVersions(get, 'subscription', product.resourceId)),
    inspect(() => readUsPricePoint(get, product.resourceId)),
    inspect(() => readConfiguredPrices(get, product.resourceId)),
    inspect(() => readSubscriptionAvailability(get, product.resourceId)),
  ]) : Array.from({ length: 4 }, () => ({ status: 'unresolved', reason: 'REQUIRES_UNIQUE_EXISTING_SUBSCRIPTION_RESOURCE' }));
  return { checkedAt: new Date().toISOString(), mode: 'READ_ONLY', appId,
    intendedDraft: SUBSCRIPTION_PLAN, inventory, appAvailability, groupMetadata, productMetadata,
    pricePoint, configuredPrices, subscriptionAvailability,
    boundary: { createsOrChangesAnything: false, submitsForReview: false, setsSaleTerritories: false,
      pricePointIdsAreNeverConstructed: true,
      note: 'Draft metadata supports Sandbox testing. Production sale territories and billing activation remain a separate decision.' } };
}

async function main() {
  const report = await readAppStoreSubscriptionPlan(createAppStoreClient());
  const output = JSON.stringify(report, null, 2);
  console.log(output);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `\n## Spellful Plus subscription plan\n\nRead-only inspection.\n\n\`\`\`json\n${output}\n\`\`\`\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(JSON.stringify({ error: 'Subscription plan inspection failed.', ...safeFailure(error) })); process.exitCode = 1; });
}
