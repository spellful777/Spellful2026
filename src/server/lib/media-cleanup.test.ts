// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createMediaCleanupScheduler } from './media-cleanup';

const HOUR = 60 * 60 * 1000;
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); });

it('starts once, stops future sweeps, and restarts with an immediate sweep', async () => {
  const sweep = vi.fn().mockResolvedValue(undefined);
  const cleanup = createMediaCleanupScheduler(sweep, 'fixture.cleanup.failed');
  cleanup.start(); cleanup.start();
  expect(sweep).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(HOUR);
  expect(sweep).toHaveBeenCalledTimes(2);
  cleanup.stop();
  await vi.advanceTimersByTimeAsync(HOUR);
  expect(sweep).toHaveBeenCalledTimes(2);
  cleanup.start();
  expect(sweep).toHaveBeenCalledTimes(3);
  cleanup.stop();
});

it('retains the in-flight guard across stop and restart', async () => {
  let complete!: () => void;
  const sweep = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { complete = resolve; }))
    .mockResolvedValue(undefined);
  const cleanup = createMediaCleanupScheduler(sweep, 'fixture.cleanup.failed');
  cleanup.start();
  await vi.advanceTimersByTimeAsync(HOUR);
  cleanup.stop(); cleanup.start();
  expect(sweep).toHaveBeenCalledTimes(1);
  complete();
  await vi.advanceTimersByTimeAsync(HOUR);
  expect(sweep).toHaveBeenCalledTimes(2);
  cleanup.stop();
});

it('retries a failed sweep on the next tick and logs no filenames or database errors', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const sweep = vi.fn().mockRejectedValueOnce(new Error('private fixture details')).mockResolvedValue(undefined);
  const cleanup = createMediaCleanupScheduler(sweep, 'fixture.cleanup.failed');
  cleanup.start();
  await vi.advanceTimersByTimeAsync(HOUR);
  expect(sweep).toHaveBeenCalledTimes(2);
  expect(log).toHaveBeenCalledExactlyOnceWith('fixture.cleanup.failed');
  cleanup.stop();
});
