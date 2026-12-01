import test from 'node:test';
import assert from 'node:assert/strict';
import { readAppStoreMetadata } from './app-store-metadata-status.mjs';

function fixture(overrides = {}) {
  const privateValue = 'PRIVATE_REVIEW_CREDENTIAL_OR_CONTACT';
  const routes = {
    '/v1/apps': { data: [{ id: 'app-1', attributes: { bundleId: 'com.spellful.app', contactEmail: privateValue } }] },
    '/v1/apps/app-1/appStoreVersions': { data: [{ id: 'version-1', attributes: { versionString: '1.0', appStoreState: 'PREPARE_FOR_SUBMISSION' } }] },
    '/v1/appStoreVersions/version-1/appStoreReviewDetail': { data: { id: 'review-1', attributes: {
      contactFirstName: privateValue, contactLastName: privateValue, contactEmail: privateValue, contactPhone: '  ',
      demoAccountName: privateValue, demoAccountPassword: privateValue, demoAccountRequired: true, notes: privateValue,
    } } },
    '/v1/appStoreVersions/version-1/appStoreVersionLocalizations': { data: [{ id: 'locale-1', attributes: { locale: 'en-US', description: privateValue } }] },
    '/v1/appStoreVersionLocalizations/locale-1/appScreenshotSets': { data: [{ id: 'set-1', attributes: { screenshotDisplayType: 'APP_IPHONE_61' } }] },
    '/v1/appScreenshotSets/set-1/appScreenshots': { data: [
      { id: 'shot-1', attributes: { fileName: privateValue, assetToken: privateValue, assetDeliveryState: { state: 'COMPLETE', errors: [{ detail: privateValue }] } } },
      { id: 'shot-2', attributes: { assetDeliveryState: { state: 'AWAITING_UPLOAD' }, imageAsset: { templateUrl: privateValue } } },
    ] },
    '/v1/appStoreVersionLocalizations/locale-1/placements': { data: [
      { id: 'placement-1', attributes: { placementType: 'APP_SCREENSHOT', placementGroup: 'IPHONE_DYNAMIC_ISLAND_MEDIUM_PROFILE', state: 'PARENT_PREPARE_FOR_SUBMISSION', stateDetails: privateValue },
        relationships: { image: { data: { type: 'appAssetLibraryImages', id: 'image-1' } } } },
      { id: 'preview-1', attributes: { placementType: 'APP_PREVIEW' } },
    ], included: [{ id: 'image-1', type: 'appAssetLibraryImages', attributes: { state: 'PREPARE_FOR_SUBMISSION', fileName: privateValue } }] },
    '/v1/apps/app-1/appInfos': { data: [{ id: 'info-1', attributes: { appStoreState: 'PREPARE_FOR_SUBMISSION', appStoreAgeRating: 'THIRTEEN_PLUS' } }] },
    '/v1/appInfos/info-1/ageRatingDeclaration': { data: { id: 'age-1', attributes: { socialMedia: true, socialMediaAgeRestricted: false, messagingAndChat: true, userGeneratedContent: true, privateValue } } },
    '/v1/appInfos/info-1/appInfoLocalizations': { data: [{ attributes: { locale: 'en-US', privacyPolicyUrl: privateValue, subtitle: privateValue } },
      { attributes: { locale: 'en-GB', privacyPolicyUrl: '', subtitle: '  ' } }] },
    '/v1/appInfos/info-1/relationships/primaryCategory': { data: { type: 'appCategories', id: 'LIFESTYLE', attributes: { privateValue } } },
    '/v1/appInfos/info-1/relationships/secondaryCategory': { data: null },
    '/v1/apps/app-1/subscriptionGroups': { data: [{ id: 'group-1', attributes: { referenceName: privateValue }, relationships: {
      subscriptions: { data: [{ type: 'subscriptions', id: 'sub-1' }] },
    } }], included: [{ type: 'subscriptions', id: 'sub-1', attributes: { productId: 'com.spellful.plus.monthly', state: 'MISSING_METADATA', subscriptionPeriod: 'ONE_MONTH', reviewNote: privateValue } }] },
    ...overrides,
  };
  const calls = [];
  return { privateValue, calls, get: async (path, params = {}) => {
    calls.push({ path, params });
    if (!(path in routes)) throw new Error('Unexpected endpoint.');
    const value = routes[path];
    if (value instanceof Error) throw value;
    return typeof value === 'function' ? value(params) : value;
  } };
}

test('reports counts, delivery states, age answers and subscription products without private payload fields', async () => {
  const f = fixture();
  const report = await readAppStoreMetadata(f.get);
  const locale = report.screenshots.versions[0].localizations[0];
  assert.equal(locale.legacyScreenshotSets.totalCount, 2);
  assert.deepEqual(locale.legacyScreenshotSets.groups[0].deliveryStates, { COMPLETE: 1, AWAITING_UPLOAD: 1 });
  assert.equal(locale.assetLibraryScreenshots.totalCount, 1);
  assert.deepEqual(locale.assetLibraryScreenshots.groups[0].imageStates, { PREPARE_FOR_SUBMISSION: 1 });
  assert.equal(report.ageRatings.appInfos[0].declaration.answers.socialMediaAgeRestricted, false);
  assert.equal(report.ageRatings.appInfos[0].declaration.answers.parentalControls, null);
  assert.deepEqual(report.subscriptions.groups[0].products, [{ productId: 'com.spellful.plus.monthly', state: 'MISSING_METADATA', subscriptionPeriod: 'ONE_MONTH' }]);
  assert.ok(!JSON.stringify(report).includes(f.privateValue));
  const nonReviewCalls = f.calls.filter(call => !call.path.endsWith('/appStoreReviewDetail'));
  assert.ok(!JSON.stringify(nonReviewCalls).match(/reviewNote|contactEmail|demoAccount|assetToken|fileName|imageAsset/));
});

test('projects review access and app-info metadata to presence flags and category IDs only', async () => {
  const f = fixture();
  const report = await readAppStoreMetadata(f.get);
  assert.deepEqual(report.screenshots.versions[0].reviewDetail, { status: 'available', present: true,
    contactFirstNamePresent: true, contactLastNamePresent: true, contactEmailPresent: true, contactPhonePresent: false,
    demoAccountNamePresent: true, demoAccountPasswordPresent: true, notesPresent: true, demoAccountRequired: true });
  const info = report.ageRatings.appInfos[0];
  assert.deepEqual(info.localizations.localizations, [
    { locale: 'en-US', privacyPolicyUrlPresent: true, subtitlePresent: true },
    { locale: 'en-GB', privacyPolicyUrlPresent: false, subtitlePresent: false },
  ]);
  assert.deepEqual(info.categories.primary, { status: 'available', present: true, categoryId: 'LIFESTYLE' });
  assert.deepEqual(info.categories.secondary, { status: 'absent', present: false, categoryId: null });
  assert.ok(!JSON.stringify(report).includes(f.privateValue));
  assert.ok(!JSON.stringify(report).match(/"(?:contactEmail|contactFirstName|contactLastName|contactPhone|demoAccountName|demoAccountPassword|notes|privacyPolicyUrl|subtitle)":/));
});

test('missing optional relationships are absent while forbidden or failed reads stay unavailable', async () => {
  const reviewPath = '/v1/appStoreVersions/version-1/appStoreReviewDetail';
  for (const status of [404, 403, 500]) {
    const f = fixture({ [reviewPath]: new Error(`App Store Connect returned HTTP ${status} for PRIVATE_REVIEW_CREDENTIAL_OR_CONTACT.`) });
    const report = await readAppStoreMetadata(f.get);
    const review = report.screenshots.versions[0].reviewDetail;
    assert.equal(review.status, status === 404 ? 'absent' : 'unavailable');
    assert.equal(review.httpStatus, status);
    assert.equal(review.present, status === 404 ? false : undefined);
    assert.equal(review.demoAccountPasswordPresent, undefined);
    assert.ok(!JSON.stringify(report).includes(f.privateValue));
  }
  const missing = fixture({ [reviewPath]: { data: null },
    '/v1/appInfos/info-1/relationships/primaryCategory': new Error('App Store Connect returned HTTP 404 for private relationship.'),
    '/v1/appInfos/info-1/appInfoLocalizations': new Error('App Store Connect returned HTTP 403 for private localizations.') });
  const report = await readAppStoreMetadata(missing.get);
  assert.deepEqual(report.screenshots.versions[0].reviewDetail, { status: 'absent', present: false });
  assert.equal(report.ageRatings.appInfos[0].categories.primary.status, 'absent');
  assert.equal(report.ageRatings.appInfos[0].localizations.status, 'unavailable');
});

test('permission failures remain unavailable rather than being reported as empty screenshot collections', async () => {
  const f = fixture({ '/v1/appScreenshotSets/set-1/appScreenshots': new Error('App Store Connect returned HTTP 403 for private endpoint with PRIVATE_REVIEW_CREDENTIAL_OR_CONTACT.') });
  const report = await readAppStoreMetadata(f.get);
  const legacy = report.screenshots.versions[0].localizations[0].legacyScreenshotSets;
  assert.equal(legacy.totalCount, null);
  assert.equal(legacy.groups[0].status, 'unavailable');
  assert.equal(legacy.groups[0].httpStatus, 403);
  assert.ok(!JSON.stringify(report).includes(f.privateValue));
});

test('counts all pages and rejects pagination outside the original Apple collection', async () => {
  const path = '/v1/appScreenshotSets/set-1/appScreenshots';
  const f = fixture({ [path]: params => params.cursor ? { data: [{ attributes: { assetDeliveryState: { state: 'COMPLETE' } } }] }
    : { data: [{ attributes: { assetDeliveryState: { state: 'COMPLETE' } } }],
      links: { next: `https://api.appstoreconnect.apple.com${path}?cursor=next` } } });
  const report = await readAppStoreMetadata(f.get);
  assert.equal(report.screenshots.versions[0].localizations[0].legacyScreenshotSets.totalCount, 2);
  const bad = fixture({ [path]: { data: [], links: { next: 'https://outside.example/v1/appScreenshots' } } });
  const failed = await readAppStoreMetadata(bad.get);
  assert.equal(failed.screenshots.versions[0].localizations[0].legacyScreenshotSets.totalCount, null);
  assert.ok(bad.calls.every(call => call.path.startsWith('/v1/')));
  assert.ok(!bad.calls.some(call => call.path.includes('outside.example')));
});
