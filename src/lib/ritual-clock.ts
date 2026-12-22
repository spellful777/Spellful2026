const INHALE_MS = 4000;
const EXHALE_MS = 6000;
const CYCLE_MS = INHALE_MS + EXHALE_MS;
export const RITUAL_DURATION = 6 * CYCLE_MS;

// Always sample the deadline, even after background throttling or a delayed frame.
export function remainingAt(deadline: number, now: number, duration = RITUAL_DURATION) {
  return Math.min(duration, Math.max(0, deadline - now));
}

export function timerText(remaining: number) {
  const seconds = Math.ceil(remaining / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function breathAt(remaining: number) {
  const elapsed = RITUAL_DURATION - remaining;
  const offset = elapsed % CYCLE_MS;
  const inhale = offset < INHALE_MS;
  const fullness = inhale ? offset / INHALE_MS : (CYCLE_MS - offset) / EXHALE_MS;
  return {
    inhale,
    fullness: (1 - Math.cos(Math.PI * fullness)) / 2,
    time: timerText(remaining),
  };
}
