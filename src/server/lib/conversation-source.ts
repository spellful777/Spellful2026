import { getLesson } from '@/lib/academy-data';
import { getCardById } from '@/lib/tarot-data';

interface Source {
  title: string;
  forum: string;
  search: string;
}

const guides: Record<string, Source> = {
  'guide-suits': { title: 'Which tarot suit is easiest for you to recognize in everyday life?', forum: 'tarot-divination', search: 'suit' },
  'guide-spreads': { title: 'What question has worked well for you in a three-card spread?', forum: 'tarot-divination', search: 'spread' },
  'guide-numerology': { title: 'How do you use a personal year number as a reflection prompt?', forum: 'witches-lounge', search: 'personal year' },
  'guide-angel-numbers': { title: 'What do you notice when the same number keeps appearing?', forum: 'witches-lounge', search: 'angel number' },
  'guide-grimoire': { title: 'How do you organize your Grimoire so you can find a practice again?', forum: 'spells-grimoires', search: 'grimoire' },
  'guide-birth-chart': { title: 'Where do you start when you read a birth chart?', forum: 'astrology-birth-charts', search: 'birth chart' },
  'guide-moon-sign': { title: 'What helped you understand the Moon’s role in a chart?', forum: 'astrology-birth-charts', search: 'moon sign' },
  'guide-big-three': { title: 'How would you explain the difference between a Sun sign and a rising sign?', forum: 'astrology-birth-charts', search: 'rising sign' },
  guidance: { title: 'What part of today’s horoscope gave you something to think about?', forum: 'astrology-birth-charts', search: 'horoscope' },
};

const lessonForums: Record<string, string> = {
  astrology: 'astrology-birth-charts', tarot: 'tarot-divination', 'moon-phases': 'moon-magic-rituals',
  'herbs-crystals': 'herbs-crystals-nature', witchcraft: 'beginner-witchcraft', 'start-here': 'beginner-witchcraft',
};

export function conversationSource(key: string): Source | undefined {
  if (Object.hasOwn(guides, key)) return guides[key];
  const cardMatch = /^card-(0|[1-9][0-9]?)$/.exec(key);
  if (cardMatch) {
    const card = getCardById(Number(cardMatch[1]));
    if (card) return { title: 'Which detail stands out to you in ' + card.name + '?', forum: 'tarot-divination', search: card.name };
  }
  const lessonMatch = /^lesson:([a-z0-9-]+):([a-z0-9-]+)$/.exec(key);
  if (lessonMatch) {
    const [, topic, slug] = lessonMatch;
    const lesson = getLesson(topic, slug);
    if (lesson) return { title: 'After “' + lesson.title + '”, what would you like to try or ask?',
      forum: lessonForums[topic] ?? 'witches-lounge', search: lesson.vocabulary[0]?.term || lesson.title };
  }
}
