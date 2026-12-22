import { respectsInvitationSpacing } from './community-invitation.js';

const DAY = 86_400_000;
const PERSONAL = new Set(['birthday', 'anniversary']);
export interface SendRecord {
  dedup_key: string;
  scheduled_for: string;
  occasion: string;
  status: string;
  template_variant: string;
}

export type OnboardingStage = 'first_practice' | 'find_your_people';

// Prefer a first connection. A member who chose only Feature Tips can start with tarot.
export function onboardingStages(age: number): OnboardingStage[] {
  if (!Number.isFinite(age) || age < 2 || age >= 30) return [];
  return ['find_your_people', 'first_practice'];
}

export function digestDay(date: string, age: number) {
  // Date is already the member's local calendar date, independent of the host's zone.
  return age >= 7 && new Date(date).getUTCDay() === 0;
}

interface Candidate { type: string; category: string; key: string }

// Called in priority order. Only a separately requested digest has its own weekly allowance.
export function selectCampaign<T extends Candidate>(
  candidates: T[], date: string, history: SendRecord[], consent: Set<string>,
): T | undefined {
  const sent = history.filter(row => row.status !== 'failed');
  if (sent.some(row => row.scheduled_for === date)) return;
  const month = date.slice(0, 7);
  const monthlyCount = sent.filter(row => row.scheduled_for.startsWith(month) &&
    !PERSONAL.has(row.occasion) && row.occasion !== 'weekly_digest').length;
  const elapsed = (row: SendRecord) => Date.parse(date) - Date.parse(row.scheduled_for);
  const recent = sent.filter(row => elapsed(row) < 7 * DAY);
  return candidates.find(({ type, category, key }) => {
    if (!consent.has(category) || history.some(row => row.dedup_key === key)) return false;
    if (PERSONAL.has(type)) return true;
    if (type !== 'weekly_digest' && monthlyCount >= 2) return false;
    if (!respectsInvitationSpacing(type, date, sent)) return false;
    if (type === 'onboarding_coven' && !consent.has('community')) return false;
    if (type === 'onboarding_practice' && consent.has('community') &&
      !sent.some(row => row.occasion === 'onboarding_coven')) return false;
    if (type === 'weekly_digest' || type === 'discovery' || type.startsWith('onboarding_')) {
      return recent.length === 0;
    }
    // Give introductions a full week. A weekly digest must not permanently
    // block the member's separately requested date-specific lunar events.
    return !recent.some(row => row.occasion.startsWith('onboarding_') ||
      (row.occasion === 'weekly_digest' && elapsed(row) < 2 * DAY));
  });
}

const MOON_VARIANTS = ['a', 'b', 'c'] as const;
export function nextMoonVariant(phase: string, history: SendRecord[], initial: 'a' | 'b' | 'c') {
  let last: SendRecord | undefined;
  for (const row of history) {
    if (row.occasion === phase && row.status !== 'failed' && (!last || last.scheduled_for < row.scheduled_for)) last = row;
  }
  const index = MOON_VARIANTS.findIndex(v => v === last?.template_variant);
  return index === -1 ? initial : MOON_VARIANTS[(index + 1) % MOON_VARIANTS.length]!;
}
