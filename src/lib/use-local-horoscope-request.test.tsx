// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLocalHoroscopeRequest } from './use-local-horoscope-request';
import { deviceHoroscopeRequest } from './horoscope-date';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('horoscope refresh', () => {
  it('updates an open view at the local midnight', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 1, 23, 59, 59, 900));
    const { result } = renderHook(() => useLocalHoroscopeRequest());
    expect(result.current.date).toBe('2026-12-01');
    act(() => { vi.advanceTimersByTime(150); });
    expect(result.current.date).toBe('2026-12-02');
  });
  it('refreshes on focus after the device day or time zone changes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T00:03:00Z'));
    const original = Intl.DateTimeFormat.prototype.resolvedOptions;
    const spy = vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
      .mockImplementation(function (this: Intl.DateTimeFormat) {
        return { ...original.call(this), timeZone: 'America/Phoenix' };
      });
    const { result } = renderHook(() => useLocalHoroscopeRequest());
    expect(result.current.date).toBe('2026-12-01');
    spy.mockImplementation(function (this: Intl.DateTimeFormat) {
      return { ...original.call(this), timeZone: 'Asia/Tokyo' };
    });
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(result.current.date).toBe('2026-12-02');
    expect(result.current.url).toBe(deviceHoroscopeRequest().url);
  });
});
