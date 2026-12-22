type Permission = 'granted' | 'denied' | 'unavailable';
type MotionApi = typeof DeviceMotionEvent & { requestPermission?: () => Promise<Permission> };
let grantedThisSession = false;

function motionApi(): MotionApi | undefined {
  if (typeof window === 'undefined' || window.isSecureContext === false) return;
  return window.DeviceMotionEvent;
}

export function canListenForMotion() {
  const api = motionApi();
  return !!api && (!api.requestPermission || grantedThisSession);
}

// Call from the click handler itself. iOS requires transient user activation.
// Gravity in this same event supplies tilt, so no orientation permission is needed.
export async function requestMotionPermission(): Promise<Permission> {
  const api = motionApi();
  if (!api) return 'unavailable';
  try {
    if (!api.requestPermission) return 'granted';
    grantedThisSession = await api.requestPermission() === 'granted';
    return grantedThisSession ? 'granted' : 'denied';
  } catch {
    grantedThisSession = false;
    return 'denied';
  }
}

type Sample = Pick<DeviceMotionEventAcceleration, 'x' | 'y' | 'z'>;

// Require two opposed bursts within a short interval. A single bump or a slow
// change in orientation should never cast a reading. One detector per spread.
export function createShakeDetector() {
  let first: { x: number; y: number; z: number; time: number } | undefined;
  let fired = false;
  return (sample: Sample | null, time: number) => {
    if (!sample || fired) return false;
    const { x, y, z } = sample;
    if (x == null || y == null || z == null || !Number.isFinite(x + y + z)) return false;
    if (Math.hypot(x, y, z) < 12) return false;
    if (!first || time - first.time > 420) {
      first = { x, y, z, time };
      return false;
    }
    if (time - first.time < 65) return false;
    fired = first.x * x + first.y * y + first.z * z < -80;
    return fired;
  };
}

export function swipeMonth(dx: number, dy: number, elapsed: number) {
  if (elapsed < 0 || elapsed > 700 || Math.abs(dx) < 54 || Math.abs(dx) < Math.abs(dy) * 1.7) return 0;
  return dx < 0 ? 1 : -1;
}
