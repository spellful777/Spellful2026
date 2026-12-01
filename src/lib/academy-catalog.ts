import {
  seo_guide_arcana,
  seo_guide_birth_chart,
  seo_guide_grimoire,
  seo_guide_houses,
  seo_guide_moon_calendar,
  seo_guide_moon_phases,
  seo_guide_moon_rituals,
  seo_guide_moon_sign,
  seo_guide_sun_moon_rising,
  seo_guide_tarot_beginners,
  seo_guide_three_card,
  seo_guide_witchcraft
} from 'virtual:content';
import { witchTokGuide } from './witchtok';
import { ACADEMY_TOPICS } from './academy-data';

export const samplePath = '/learn/tarot/first-reading';
export const sampleTitle = 'Your first tarot reading';
export const lessonCount = ACADEMY_TOPICS.reduce((sum, topic) => sum + topic.lessons.length, 0);

const guides = [
  seo_guide_arcana,
  seo_guide_birth_chart,
  seo_guide_grimoire,
  seo_guide_houses,
  seo_guide_moon_calendar,
  seo_guide_moon_phases,
  seo_guide_moon_rituals,
  seo_guide_moon_sign,
  seo_guide_sun_moon_rising,
  seo_guide_tarot_beginners,
  seo_guide_three_card,
  seo_guide_witchcraft
];

function words(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()
    .split(/\s+/).filter(Boolean).map(word => word === '3' ? 'three' : word.replace(/s$/, ''));
}

const entries = [
  { title: witchTokGuide.heading, kind: 'Public guide', path: witchTokGuide.path, description: witchTokGuide.description, terms: 'witch tok tiktok witchcraft community' },
  { title: sampleTitle, kind: 'Free sample', path: samplePath, description: 'Draw one card and reflect on its artwork.', terms: 'one card single card tarot beginner' },
  ...ACADEMY_TOPICS.flatMap(topic => [
    { title: topic.title, kind: 'Syllabus', path: '/learn/' + topic.slug, description: topic.subtitle, terms: topic.description },
    ...topic.lessons.map(lesson => ({
      title: lesson.title, kind: 'Lesson', path: '/learn/' + topic.slug + '/' + lesson.slug,
      description: lesson.subtitle, terms: [topic.title, ...lesson.vocabulary.map(v => v.term + ' ' + v.definition)].join(' '),
    })),
  ]),
  ...guides.map(guide => ({
    title: guide.h1, kind: 'Public guide', path: '/seo-guides/' + guide.slug,
    description: guide.description, terms: guide.sections.map(s => s.heading).join(' '),
  })),
].map(entry => ({ ...entry, titleWords: words(entry.title), keywords: new Set(words([entry.title, entry.description, entry.terms].join(' '))) }));

export function searchAcademy(query: string) {
  const stop = new Set(['how', 'to', 'do', 'i', 'the', 'a', 'an', 'my', 'what', 'is', 'of', 'for', 'can']);
  const terms = words(query).filter(word => !stop.has(word));
  if (!terms.length) return [];
  return entries.filter(entry => terms.every(term => entry.keywords.has(term)))
    .sort((a, b) => terms.filter(t => b.titleWords.includes(t)).length - terms.filter(t => a.titleWords.includes(t)).length);
}

interface Progress { topicSlug: string; lessonSlug: string; completed: boolean; lastViewedAt?: string | null }
export function nextAcademyLesson(progress: Progress[]) {
  const latest = [...progress].sort((a, b) => (b.lastViewedAt ?? '').localeCompare(a.lastViewedAt ?? ''));
  const visitedTopics = [...new Set(latest.map(p => p.topicSlug))];
  const topics = [...new Set([...visitedTopics, ...ACADEMY_TOPICS.map(t => t.slug)])];
  for (const slug of topics) {
    const topic = ACADEMY_TOPICS.find(t => t.slug === slug);
    if (!topic) continue;
    const open = latest.find(p => p.topicSlug === slug && !p.completed && topic.lessons.some(l => l.slug === p.lessonSlug));
    const lesson = topic.lessons.find(l => l.slug === open?.lessonSlug) ??
      topic.lessons.find(l => !progress.some(p => p.topicSlug === slug && p.lessonSlug === l.slug && p.completed));
    if (lesson) return { topic, lesson };
  }
}
