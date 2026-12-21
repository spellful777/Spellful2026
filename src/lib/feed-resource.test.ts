import { expect, it } from 'vitest';
import { safeActivityHref } from './activity-destination';
import { feedResourceSchema, resourceTopic } from './feed-resource';

it.each([0, 10, 31, 127, 133, 159])('rejects control character %i in community links, titles and activity destinations', code => {
  const control = String.fromCharCode(code);
  expect(safeActivityHref('/u/m' + control + 'oon')).toBeNull();
  expect(resourceTopic('/herbs?tab=herbs&q=m' + encodeURIComponent(control) + 'int')).toBeUndefined();
  expect(feedResourceSchema.safeParse({ type: 'resource', path: '/herbs', title: 'M' + control + 'int' }).success).toBe(false);
});

it('keeps accented names and emoji in shared resources', () => {
  const path = '/herbs?tab=herbs&q=' + encodeURIComponent('Angélica');
  expect(feedResourceSchema.safeParse({ type: 'resource', path, title: 'Angélica 🌿' }).success).toBe(true);
});
