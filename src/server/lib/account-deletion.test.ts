// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock('../db/client.js', () => ({ db: { execute: fixture.execute } }));
import { startAccountDeletionScheduler, stopAccountDeletionScheduler } from './account-deletion';

describe('account deletion scheduler lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fixture.execute.mockReset().mockResolvedValue([[]]);
  });
  afterEach(() => {
    stopAccountDeletionScheduler();
    vi.useRealTimers();
  });

  it('starts once, preserves the initial delay and six-hour cadence, and stops cleanly', async () => {
    startAccountDeletionScheduler();
    startAccountDeletionScheduler();
    await vi.advanceTimersByTimeAsync(59_999);
    expect(fixture.execute).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fixture.execute).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000);
    expect(fixture.execute).toHaveBeenCalledTimes(2);
    stopAccountDeletionScheduler();
    await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000);
    expect(fixture.execute).toHaveBeenCalledTimes(2);
  });

  it('cancels the initial run when the hosting server closes before startup', async () => {
    startAccountDeletionScheduler();
    stopAccountDeletionScheduler();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fixture.execute).not.toHaveBeenCalled();
  });

  it('does not overlap a slow database run', async () => {
    let complete!: (value: unknown) => void;
    fixture.execute.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    startAccountDeletionScheduler();
    await vi.advanceTimersByTimeAsync(60_000 + 6 * 60 * 60 * 1000);
    expect(fixture.execute).toHaveBeenCalledTimes(1);
    complete([[]]);
    await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000);
    expect(fixture.execute).toHaveBeenCalledTimes(2);
  });
});
