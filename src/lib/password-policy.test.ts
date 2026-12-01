// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, validatePasswordFormat } from './password-policy';

describe('new-password format', () => {
  it('enforces the inclusive 15–128 character bounds', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(15);
    expect(PASSWORD_MAX_LENGTH).toBe(128);
    expect(validatePasswordFormat('a'.repeat(14))).toMatch(/at least 15/);
    expect(validatePasswordFormat('a'.repeat(15))).toBeNull();
    expect(validatePasswordFormat('a'.repeat(128))).toBeNull();
    expect(validatePasswordFormat('a'.repeat(129))).toMatch(/no more than 128/);
  });
  it('counts Unicode code points rather than UTF-16 code units', () => {
    expect(validatePasswordFormat('🔮'.repeat(14))).toMatch(/at least 15/);
    expect(validatePasswordFormat('🔮'.repeat(15))).toBeNull();
    expect(validatePasswordFormat('🔮'.repeat(128))).toBeNull();
    expect(validatePasswordFormat('🔮'.repeat(129))).toMatch(/no more than 128/);
  });
  it('preserves spaces and permits long passphrases', () => {
    expect(validatePasswordFormat(' a quiet garden ')).toBeNull();
    expect(validatePasswordFormat('quiet lanterns over the orchard')).toBeNull();
  });
  it('does not impose arbitrary character-class requirements', () => {
    expect(validatePasswordFormat('quietlanternsbytheriver')).toBeNull();
    expect(validatePasswordFormat('静かな庭で月明かりと星の光を見る')).toBeNull();
  });
});
