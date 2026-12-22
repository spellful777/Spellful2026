import { describe, expect, it } from 'vitest';
import { isAutomatedQaEmail, isLegacyQaIdentity, qaPrivacy } from './qa-privacy.js';

describe('internal QA identification', () => {
  it('recognizes the iOS provisioning namespace', () => {
    expect(isAutomatedQaEmail('spellful-ios-qa-0123456789abcdef@example.test')).toBe(true);
    expect(isAutomatedQaEmail('qa@example.test')).toBe(false);
    expect(isAutomatedQaEmail('spellful-ios-qa-123@example.test')).toBe(false);
    expect(isAutomatedQaEmail('qa-spellful-ios-qa-0123456789abcdef@example.test')).toBe(false);
  });
  it('recognizes only the exact numbered legacy fixtures', () => {
    expect(isLegacyQaIdentity('Spellful QA 1', null)).toBe(true);
    expect(isLegacyQaIdentity('Spellful QA 2', null)).toBe(true);
    expect(isLegacyQaIdentity('Spellful iOS QA 2', 'qa5e132674b7')).toBe(true);
    expect(isLegacyQaIdentity('Spellful iOS QA 2', 'qaec053f87b3')).toBe(true);
    expect(isLegacyQaIdentity('Spellful QA 2', 'actual-member')).toBe(false);
    expect(isLegacyQaIdentity('QA Engineer', 'qa5e132674b7')).toBe(false);
    expect(isLegacyQaIdentity('Spellful QA fan', null)).toBe(false);
  });
  it('leaves access to testing intact while disabling public discovery', () => {
    expect(qaPrivacy).toEqual({ profileVisibility: 'private', discoverable: false, searchIndexed: false });
  });
});
