import { SPARK_COMPOSE } from './community-navigation';
import { parseSparkReading, type SparkReading } from './spark-reading';
import { secureUuid } from './secure-uuid';
const prefix = 'spellful-reading-draft:';
const lifetime = 60 * 60 * 1000;
type Draft = { reading: SparkReading; created: number };
const active = new Map<string, Draft>();

export function startSparkReadingDraft(reading: SparkReading) {
  const approved = parseSparkReading(reading);
  if (!approved) throw Error('This result cannot be shared yet. Reopen the completed reading and try again.');
  const id = secureUuid();
  const created = Date.now();
  for (const [key, record] of active) if (created - record.created >= lifetime) active.delete(key);
  const record = { reading: approved, created };
  active.set(id, record);
  // Session storage can be unavailable in a mobile WebView or private browser.
  // Keep a validated in-tab draft so preview and posting still work.
  try { sessionStorage.setItem(prefix + id, JSON.stringify(record)); } catch { /* optional storage */ }
  return SPARK_COMPOSE + '&reading=' + id;
}

export function loadSparkReadingDraft(id: string | null) {
  if (!id || !/^[a-f0-9-]{36}$/i.test(id) || typeof window === 'undefined') return null;
  try {
    const record = active.get(id) ?? JSON.parse(sessionStorage.getItem(prefix + id) ?? 'null');
    if (!record || !Number.isFinite(record.created) || Date.now() - record.created >= lifetime || record.created > Date.now()) {
      clearSparkReadingDraft(id);
      return null;
    }
    return parseSparkReading(record.reading);
  } catch { return null; }
}

export function clearSparkReadingDraft(id: string | null) {
  if (!id) return;
  active.delete(id);
  try { sessionStorage.removeItem(prefix + id); } catch { /* a completed post must not be reported as failed */ }
}
