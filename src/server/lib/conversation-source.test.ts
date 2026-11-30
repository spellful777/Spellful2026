import { expect, it } from 'vitest';
import { TAROT_CARDS } from '@/lib/tarot-data';
import { ACADEMY_TOPICS } from '@/lib/academy-data';
import { conversationSource } from './conversation-source';

it('maps every card and lesson to a specific question without using reading or journal content', () => {
  for (const card of TAROT_CARDS) expect(conversationSource('card-' + card.id)?.title).toContain(card.name);
  for (const topic of ACADEMY_TOPICS) for (const lesson of topic.lessons) {
    expect(conversationSource('lesson:' + topic.slug + ':' + lesson.slug)?.title).toContain(lesson.title);
  }
});
it('accepts only curated sources', () => {
  for (const key of ['__proto__', 'constructor', 'card-78', 'card--1', 'lesson:unknown:welcome', 'private journal text']) {
    expect(conversationSource(key)).toBeUndefined();
  }
});
