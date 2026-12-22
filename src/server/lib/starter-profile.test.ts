import { describe, expect, it } from 'vitest';
import { canViewStarterProfile, profileLocator } from './starter-profile';

describe('starter member profiles', () => {
  it('supports old case-sensitive ID links and the explicit ID form', () => {
    expect(profileLocator('AbC123')).toEqual({ username: 'abc123', memberId: 'AbC123' });
    expect(profileLocator('~AbC123')).toEqual({ username: null, memberId: 'AbC123' });
    expect(profileLocator('Hexley').username).toBe('spellbot');
  });
  it('never exposes signup names to visitors, blocked viewers or public previews', () => {
    expect(canViewStarterProfile(null, { allowed: true, preview: false })).toBe(false);
    expect(canViewStarterProfile('viewer', null)).toBe(false);
    expect(canViewStarterProfile('owner', { allowed: true, preview: true })).toBe(false);
  });
  it('shows a starter identity to authorized members and existing Coven connections', () => {
    expect(canViewStarterProfile('viewer', { allowed: true, preview: false })).toBe(true);
    for (const status of ['accepted', 'pending']) {
      expect(canViewStarterProfile('viewer', { allowed: false, preview: false, connection: { status } })).toBe(true);
    }
  });
  it('preserves privacy for unrelated or declined members', () => {
    expect(canViewStarterProfile('viewer', { allowed: false, preview: false })).toBe(false);
    expect(canViewStarterProfile('viewer', { allowed: false, preview: false, connection: { status: 'declined' } })).toBe(false);
  });
});
