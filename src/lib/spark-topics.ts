export const SPARK_TOPICS = ['Tarot', 'Moon Magic', 'Herbalism', 'Crystals', 'Astrology', 'Divination', 'Spellwork', 'Meditation', 'Dream Work', 'Shadow Work', 'Runes', 'Numerology', 'Candle Magic', 'Ritual', 'Wicca', 'Paganism'] as const;
export const topicSlug = (name: string) => name.trim().toLowerCase().replace(/\s+/g, '-');
export const findTopic = (value: unknown) => typeof value === 'string'
  ? SPARK_TOPICS.find(topic => topicSlug(topic) === topicSlug(value)) : undefined;
export const topicPath = (name: string) => '/explore/topics/' + topicSlug(name);

// Suggestions come only from public topic names. Never infer an unlisted handle.
export function suggestPublicTopic(value: string) {
  const query = value.trim().replace(/^#/, '').toLowerCase();
  if (query.length < 3 || query.length > 32 || query.startsWith('@') || findTopic(query)) return;
  return SPARK_TOPICS.find(topic => {
    const name = topic.toLowerCase();
    if (Math.abs(query.length - name.length) > 1) return false;
    let i = 0;
    while (i < query.length && query[i] === name[i]) i++;
    if (query.length !== name.length) {
      return query.slice(i + Number(query.length > name.length)) === name.slice(i + Number(name.length > query.length));
    }
    return query.slice(i + 1) === name.slice(i + 1) ||
      (query[i] === name[i + 1] && query[i + 1] === name[i] && query.slice(i + 2) === name.slice(i + 2));
  });
}
