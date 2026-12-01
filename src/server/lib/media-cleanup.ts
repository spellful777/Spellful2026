const HOUR_MS = 60 * 60 * 1000;

/** One immediate sweep and one hourly timer per loaded server module. */
export function createMediaCleanupScheduler(sweep: () => Promise<void>, failureEvent: string) {
  let timer: ReturnType<typeof setInterval> | undefined;
  let running = false;
  const tick = async () => {
    if (!timer || running) return;
    running = true;
    try { await sweep(); }
    catch { console.error(failureEvent); }
    finally { running = false; }
  };
  return {
    start() {
      if (timer) return;
      timer = setInterval(() => { void tick(); }, HOUR_MS);
      timer.unref();
      void tick();
    },
    stop() {
      clearInterval(timer);
      timer = undefined;
      // An in-flight sweep may finish. Keep its guard until then so a restart
      // cannot overlap it; stopping prevents every future scheduled sweep.
    },
  };
}
