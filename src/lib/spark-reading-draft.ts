import { SPARK_COMPOSE } from './community-navigation';
import { parseSparkReading, type SparkReading } from './spark-reading';
import { communityDraftToken } from './community-draft-token';
const prefix = 'spellful-reading-draft:';
const ttl = 3600000;
const memory = new Map<string, { reading: SparkReading; created: number }>();

export function startSparkReadingDraft(reading: SparkReading) {
  const safe = parseSparkReading(reading);
  if (!safe) throw new Error('This result cannot be shared yet. Reopen the completed reading and try again.');
  const id = communityDraftToken();
  const record = { reading: safe, created: Date.now() };
  for (const [key,value] of memory) if (Date.now() - value.created >= ttl) memory.delete(key);
  if (memory.size >= 40) memory.delete(memory.keys().next().value!);
  memory.set(id, record);
  try { sessionStorage.setItem(prefix + id, JSON.stringify(record)); } catch { /* in-app preview still works */ }
  return SPARK_COMPOSE + '&reading=' + id;
}

export function loadSparkReadingDraft(id: string | null) {
  if (!id || !/^[a-f0-9-]{36}$/.test(id) || typeof window === 'undefined') return null;
  const cached = memory.get(id);
  if (cached && Number.isFinite(cached.created) && cached.created <= Date.now() && Date.now() - cached.created < ttl) return parseSparkReading(cached.reading);
  memory.delete(id);
  try {
    const record = JSON.parse(sessionStorage.getItem(prefix + id) ?? 'null');
    if (!record || !Number.isFinite(record.created) || record.created > Date.now() || Date.now() - record.created >= ttl) {
      clearSparkReadingDraft(id);
      return null;
    }
    return parseSparkReading(record.reading);
  } catch { return null; }
}

export function clearSparkReadingDraft(id: string | null) {
  if (!id) return;
  memory.delete(id);
  try { sessionStorage.removeItem(prefix + id); } catch { /* successful server post remains successful */ }
}
