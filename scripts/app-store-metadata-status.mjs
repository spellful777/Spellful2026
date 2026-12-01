#!/usr/bin/env node
// Read-only metadata inspection. Review access/contact values are reduced to
// presence flags in memory. Never print those values, review notes, raw API
// responses, asset URLs, filenames, or private keys.
// Official endpoints:
// https://developer.apple.com/documentation/appstoreconnectapi/get-v1-appstoreversionlocalizations-_id_-appscreenshotsets
// https://developer.apple.com/documentation/appstoreconnectapi/placing-assets-on-your-app-store-surfaces
// https://developer.apple.com/documentation/appstoreconnectapi/get-v1-appinfos-_id_-ageratingdeclaration
// https://developer.apple.com/documentation/appstoreconnectapi/get-v1-apps-_id_-subscriptiongroups
// https://developer.apple.com/documentation/appstoreconnectapi/get-v1-appstoreversions-_id_-appstorereviewdetail
// https://developer.apple.com/documentation/appstoreconnectapi/get-v1-appinfos-_id_-appinfolocalizations
// https://developer.apple.com/documentation/appstoreconnectapi/get-v1-apps-_id_-appinfos
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createAppStoreClient } from './app-store-status.mjs';

const ORIGIN = 'https://api.appstoreconnect.apple.com';
const BUNDLE_ID = 'com.spellful.app';
const AGE_FIELDS = ['socialMedia', 'socialMediaAgeRestricted', 'messagingAndChat',
  'userGeneratedContent', 'parentalControls', 'ageAssurance', 'unrestrictedWebAccess',
  'advertising', 'sharedLocation'];
const SUBSCRIPTION_FIELDS = 'productId,state,subscriptionPeriod';
const REVIEW_PRESENCE_FIELDS = ['contactFirstName', 'contactLastName', 'contactEmail', 'contactPhone',
  'demoAccountName', 'demoAccountPassword', 'notes'];
const present = value => typeof value === 'string' && value.trim().length > 0;
const scalar = value => typeof value === 'string' && /^[A-Za-z0-9._-]{1,150}$/.test(value) ? value : null;
const resourcePath = (type, id, relationship) => `/v1/${type}/${encodeURIComponent(id)}/${relationship}`;

function unavailable(error) {
  const match = /returned HTTP (\d{3})\b/.exec(String(error?.message ?? ''));
  return { status: 'unavailable', httpStatus: match ? Number(match[1]) : null };
}

async function inspect(fn) {
  try { return { status: 'available', ...await fn() }; }
  catch (error) { return unavailable(error); }
}

async function inspectOptionalRelationship(fn) {
  try {
    const value = await fn();
    return { status: value.present === false ? 'absent' : 'available', ...value };
  } catch (error) {
    const failure = unavailable(error);
    return failure.httpStatus === 404 ? { status: 'absent', present: false, httpStatus: 404 } : failure;
  }
}

async function reviewDetail(get, versionId) {
  return inspectOptionalRelationship(async () => {
    const response = await get(resourcePath('appStoreVersions', versionId, 'appStoreReviewDetail'), {
      'fields[appStoreReviewDetails]': [...REVIEW_PRESENCE_FIELDS, 'demoAccountRequired'].join(','),
    });
    if (response.data === null) return { present: false };
    if (!response.data?.attributes || Array.isArray(response.data)) throw new Error('Unexpected review detail response.');
    const attributes = response.data.attributes;
    return { present: true,
      ...Object.fromEntries(REVIEW_PRESENCE_FIELDS.map(field => [`${field}Present`, present(attributes[field])])),
      demoAccountRequired: typeof attributes.demoAccountRequired === 'boolean' ? attributes.demoAccountRequired : null };
  });
}

async function appInfoLocalizations(get, infoId) {
  return inspectOptionalRelationship(async () => {
    const result = await collection(get, resourcePath('appInfos', infoId, 'appInfoLocalizations'), {
      'fields[appInfoLocalizations]': 'locale,privacyPolicyUrl,subtitle', limit: 200,
    });
    return { localizations: result.data.map(row => ({ locale: scalar(row.attributes?.locale),
      privacyPolicyUrlPresent: present(row.attributes?.privacyPolicyUrl), subtitlePresent: present(row.attributes?.subtitle) })) };
  });
}

async function categoryId(get, infoId, category) {
  return inspectOptionalRelationship(async () => {
    const response = await get(resourcePath('appInfos', infoId, `relationships/${category}`));
    if (response.data === null) return { present: false, categoryId: null };
    const id = scalar(response.data?.id);
    if (!id || response.data.type !== 'appCategories') throw new Error('Unexpected app category relationship.');
    return { present: true, categoryId: id };
  });
}

// Follow only server-issued pagination for the same collection at Apple's
// origin. A failed or incomplete read is unavailable, never a false zero count.
async function collection(get, path, params = {}) {
  const data = [], included = [];
  const seen = new Set();
  let nextPath = path, nextParams = params;
  for (let page = 0; page < 25; page++) {
    const key = `${nextPath}?${new URLSearchParams(nextParams)}`;
    if (seen.has(key)) throw new Error('Repeated pagination cursor.');
    seen.add(key);
    const response = await get(nextPath, nextParams);
    if (!Array.isArray(response.data)) throw new Error('Unexpected collection response.');
    data.push(...response.data);
    included.push(...(Array.isArray(response.included) ? response.included : []));
    if (!response.links?.next) return { data, included };
    const next = new URL(response.links.next, ORIGIN);
    if (next.origin !== ORIGIN || next.pathname !== path || next.username || next.password || next.hash) {
      throw new Error('Unexpected pagination endpoint.');
    }
    nextPath = next.pathname;
    nextParams = Object.fromEntries(next.searchParams);
  }
  throw new Error('Metadata pagination limit reached.');
}

function stateCounts(rows, getState) {
  const counts = {};
  for (const row of rows) {
    const state = scalar(getState(row)) ?? 'UNKNOWN';
    counts[state] = (counts[state] ?? 0) + 1;
  }
  return counts;
}

async function legacyScreenshots(get, localizationId) {
  return inspect(async () => {
    const sets = await collection(get, resourcePath('appStoreVersionLocalizations', localizationId, 'appScreenshotSets'), {
      'fields[appScreenshotSets]': 'screenshotDisplayType', limit: 200,
    });
    const groups = await Promise.all(sets.data.map(async set => ({
      displayType: scalar(set.attributes?.screenshotDisplayType),
      ...await inspect(async () => {
        const screenshots = await collection(get, resourcePath('appScreenshotSets', set.id, 'appScreenshots'), {
          'fields[appScreenshots]': 'assetDeliveryState', limit: 200,
        });
        return { count: screenshots.data.length,
          deliveryStates: stateCounts(screenshots.data, shot => shot.attributes?.assetDeliveryState?.state) };
      }),
    })));
    return { groups, totalCount: groups.every(group => group.status === 'available')
      ? groups.reduce((sum, group) => sum + group.count, 0) : null };
  });
}

async function screenshotPlacements(get, localizationId) {
  return inspect(async () => {
    const result = await collection(get, resourcePath('appStoreVersionLocalizations', localizationId, 'placements'), {
      include: 'image', 'fields[appAssetLibraryPlacements]': 'placementType,placementGroup,state,image',
      'fields[appAssetLibraryImages]': 'state', limit: 200,
    });
    const images = new Map(result.included.filter(row => row.type === 'appAssetLibraryImages').map(row => [row.id, row]));
    const screenshots = result.data.filter(row => row.attributes?.placementType === 'APP_SCREENSHOT');
    const byGroup = new Map();
    for (const row of screenshots) {
      const group = scalar(row.attributes?.placementGroup) ?? 'UNKNOWN';
      byGroup.set(group, [...(byGroup.get(group) ?? []), row]);
    }
    return { totalCount: screenshots.length, groups: [...byGroup].map(([placementGroup, rows]) => ({
      placementGroup, count: rows.length,
      placementStates: stateCounts(rows, row => row.attributes?.state),
      imageStates: stateCounts(rows, row => images.get(row.relationships?.image?.data?.id)?.attributes?.state),
    })) };
  });
}

async function versionMetadata(get, appId) {
  return inspect(async () => {
    const result = await collection(get, resourcePath('apps', appId, 'appStoreVersions'), {
      'filter[platform]': 'IOS', 'fields[appStoreVersions]': 'versionString,appStoreState', limit: 200,
    });
    const versions = await Promise.all(result.data.map(async version => {
      const [review, screenshots] = await Promise.all([
        reviewDetail(get, version.id), inspect(async () => {
        const locales = await collection(get, resourcePath('appStoreVersions', version.id, 'appStoreVersionLocalizations'), {
          'fields[appStoreVersionLocalizations]': 'locale', limit: 200,
        });
        const localizations = await Promise.all(locales.data.map(async locale => {
          const [legacy, placements] = await Promise.all([
            legacyScreenshots(get, locale.id), screenshotPlacements(get, locale.id),
          ]);
          return { locale: scalar(locale.attributes?.locale), legacyScreenshotSets: legacy,
            assetLibraryScreenshots: placements };
        }));
        return { localizations };
        }),
      ]);
      return { version: scalar(version.attributes?.versionString), state: scalar(version.attributes?.appStoreState),
        reviewDetail: review, ...screenshots };
    }));
    return { versions };
  });
}

async function ageMetadata(get, appId) {
  return inspect(async () => {
    const result = await collection(get, resourcePath('apps', appId, 'appInfos'), {
      'fields[appInfos]': 'appStoreState,appStoreAgeRating', limit: 200,
    });
    const appInfos = await Promise.all(result.data.map(async info => {
      const [declaration, localizations, primaryCategory, secondaryCategory] = await Promise.all([
        inspect(async () => {
        const response = await get(resourcePath('appInfos', info.id, 'ageRatingDeclaration'), {
          'fields[ageRatingDeclarations]': [...AGE_FIELDS, 'ageRatingOverrideV2'].join(','),
        });
        if (!response.data) return { present: false, answers: null };
        const attributes = response.data.attributes ?? {};
        return { present: true, answers: Object.fromEntries(AGE_FIELDS.map(field => [field,
          typeof attributes[field] === 'boolean' ? attributes[field] : null])),
          ageRatingOverrideV2: scalar(attributes.ageRatingOverrideV2) };
        }),
        appInfoLocalizations(get, info.id), categoryId(get, info.id, 'primaryCategory'), categoryId(get, info.id, 'secondaryCategory'),
      ]);
      return { appStoreState: scalar(info.attributes?.appStoreState), appStoreAgeRating: scalar(info.attributes?.appStoreAgeRating),
        declaration, localizations, categories: { primary: primaryCategory, secondary: secondaryCategory } };
    }));
    return { appInfos };
  });
}

async function subscriptionMetadata(get, appId) {
  return inspect(async () => {
    const result = await collection(get, resourcePath('apps', appId, 'subscriptionGroups'), {
      include: 'subscriptions', 'fields[subscriptionGroups]': 'subscriptions',
      'fields[subscriptions]': SUBSCRIPTION_FIELDS, 'limit[subscriptions]': 50, limit: 200,
    });
    const included = new Map(result.included.filter(row => row.type === 'subscriptions').map(row => [row.id, row]));
    const groups = await Promise.all(result.data.map(async group => ({
      groupId: scalar(group.id),
      ...await inspect(async () => {
        const relationship = group.relationships?.subscriptions;
        const links = relationship?.data;
        let products = Array.isArray(links) ? links.map(link => included.get(link.id)) : [];
        if (!Array.isArray(links) || links.length >= 50 || products.some(row => !row)
          || relationship?.links?.next || (relationship?.meta?.paging?.total ?? 0) > links.length) {
          products = (await collection(get, resourcePath('subscriptionGroups', group.id, 'subscriptions'), {
            'fields[subscriptions]': SUBSCRIPTION_FIELDS, limit: 200,
          })).data;
        }
        return { products: products.map(row => ({ productId: scalar(row.attributes?.productId),
          state: scalar(row.attributes?.state), subscriptionPeriod: scalar(row.attributes?.subscriptionPeriod) })) };
      }),
    })));
    return { groupCount: groups.length, groups };
  });
}

export async function readAppStoreMetadata(get) {
  const result = await get('/v1/apps', { 'filter[bundleId]': BUNDLE_ID, 'fields[apps]': 'bundleId', limit: 2 });
  if (result.data?.length !== 1) throw new Error('The existing Spellful app could not be uniquely resolved.');
  const appId = result.data[0].id;
  const [screenshots, ageRatings, subscriptions] = await Promise.all([
    versionMetadata(get, appId), ageMetadata(get, appId), subscriptionMetadata(get, appId),
  ]);
  return { checkedAt: new Date().toISOString(), bundleId: BUNDLE_ID, appId: scalar(appId),
    screenshots, ageRatings, subscriptions,
    screenshotCountNote: 'Legacy sets and Asset Library placements are separate views and may overlap. Do not add their counts. Unavailable is not zero.' };
}

async function main() {
  const report = await readAppStoreMetadata(createAppStoreClient());
  console.log(JSON.stringify(report, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `\n## Spellful App Store metadata\n\nRead-only inspection at ${report.checkedAt}.\n\n` +
      '```json\n' + JSON.stringify(report, null, 2) + '\n```\n');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(JSON.stringify({ error: 'App Store metadata inspection failed.', ...unavailable(error) }));
    process.exitCode = 1;
  });
}
