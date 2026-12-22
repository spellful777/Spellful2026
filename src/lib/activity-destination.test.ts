import { describe, expect, it } from 'vitest';
import { activityDestination, activityMessage, safeActivityHref } from './activity-destination';

describe('Activity route compatibility', () => {
  it('keeps older post and reply notifications usable', () => {
    expect(activityDestination({ type: 'reply', postId: 4, replyId: 902 })).toBe('/community/post/4#reply-902');
    expect(activityDestination({ type: 'follow', actorUsername: 'hexley' })).toBe('/u/hexley');
  });
  it('does not override an authoritative missing or private target with old IDs', () => {
    expect(activityDestination({ type: 'reply', href: null, postId: 4, replyId: 902 })).toBeNull();
    expect(activityDestination({ type: 'unavailable', href: '/community/post/4', postId: 4 })).toBeNull();
  });
  it('opens and hides the path in a legacy resource recommendation', () => {
    const notification = { type: 'owl', message: 'Start with the moon guide.\n/moon' };
    expect(activityDestination(notification)).toBe('/moon');
    expect(activityMessage(notification)).toBe('Start with the moon guide.');
  });
  it.each(['//outside.test', '/\\outside.test', 'https://outside.test', 'javascript:alert(1)', '/\n/outside.test', '/api/account/delete', '/a/../api/auth/sign-out'])('rejects unsafe navigation %s', value => {
    expect(safeActivityHref(value)).toBeNull();
  });
  it('does not invent an Inbox destination for a support status with no real message', () => {
    expect(activityDestination({ type: 'owl', href: null, message: 'Your report has reached the team.' })).toBeNull();
  });
});
