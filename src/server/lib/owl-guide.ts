import { ACADEMY_TOPICS } from '@/lib/academy-data';

export interface OwlAnswer { text: string; path?: string; label?: string }
export const welcome = 'Welcome to the Coven! I’m the resident owl. Tag @spellful if you need a hand. Wings are surprisingly versatile.';
export const needsStaff = 'That one’s beyond my bookshelf. I’ve passed your question to the Spellful team. Watch your community notifications for their reply.';
export const learningIntent = /\b(?:want(?:ing)? to (?:learn|study)|like to learn|trying to learn|teach me|new to|beginner (?:at|in)|where (?:can|should|do) I (?:start|learn)|how (?:can|do) I (?:learn|start)|interested in learning|help me (?:learn|understand)|looking for (?:a lesson|resources)|any tips for learning)\b/i;
export const wantsStaff = /\b(?:human|real person|talk to (?:staff|someone)|contact (?:support|staff)|need (?:a )?moderator|broken|not working|isn.t working|doesn.t work|can.t (?:log|sign) in|charged twice)\b/i;

const routes: [RegExp, string, string, string][] = [
  [/\b(?:report|flag|moderation)\b/i, '/community/help/safety', 'Community safety', 'Open the post or reply menu and choose Report. You can also reply “@spellful report this” to send the team a private report.'],
  [/\b(?:bookmarks?|saved posts?|grimoire)\b/i, '/grimoire', 'Open your Grimoire', 'Your Grimoire keeps your saved finds together. Even my best-organized nest could learn a thing.'],
  [/\b(?:shadow work|inner work)\b/i, '/shadow-work', 'Explore Shadow Work', 'Shadow Work has guided prompts for noticing patterns. Pick one that feels manageable today.'],
  [/\b(?:birth chart|natal chart)\b/i, '/birth-chart', 'Open Birth Chart', 'Start with your birth date, time and place to explore your chart.'],
  [/\b(?:synastry|compatibility)\b/i, '/compatibility', 'Compare two charts', 'The compatibility page compares two birth charts for romance or friendship.'],
  [/\b(?:dream symbols?|dream meaning|dream interpretation)\b/i, '/dream-symbols', 'Browse Dream Symbols', 'The symbol library offers interpretations to reflect on alongside your own associations.'],
  [/\b(?:dream journal|record my dreams)\b/i, '/dream-journal', 'Open Dream Journal', 'Use the Dream Journal to jot down what stayed with you after waking.'],
  [/\b(?:moon phases?|full moon|new moon|lunar calendar)\b/i, '/moon-calendar', 'Open Moon Calendar', 'The Moon Calendar lets you explore lunar phases by date.'],
  [/\b(?:tarot|card reading)\b/i, '/learn/tarot/first-reading', 'Try your first tarot reading', 'Draw one card and notice the first detail that catches your eye. Yes, the tiny dog counts.'],
  [/\b(?:herbs?|crystals?)\b/i, '/learn/herbs-crystals', 'Herbs & Crystals syllabus', 'Start with the Academy’s lessons on herbs, crystals and their traditional correspondences.'],
  [/\b(?:astrology|zodiac|rising sign)\b/i, '/learn/astrology', 'Explore astrology lessons', 'The Academy starts with signs and builds up to houses and aspects.'],
  [/\b(?:runes?)\b/i, '/runes', 'Explore Runes', 'The rune tool is a good place to start exploring the symbols and their meanings.'],
  [/\b(?:numerology|life path)\b/i, '/numerology', 'Explore Numerology', 'The numerology tool walks you through your numbers and their interpretations.'],
  [/\b(?:witchcraft|spells?)\b/i, '/learn/witchcraft', 'Explore witchcraft lessons', 'The Academy has a witchcraft syllabus you can explore one lesson at a time.'],
  [/\b(?:direct messages?|inbox|private messages?)\b/i, '/messages', 'Open Messages', 'Your inbox is in Messages. Open a conversation there to pick up where you left off.'],
  [/\b(?:academy|lessons?|courses?)\b/i, '/learn', 'Visit Spellful Academy', 'Pick a topic in Spellful Academy to see its syllabus. Curiosity is the only dress code.'],
];

const stop = new Set('a an the is are do does how why where what i me to can could would my of on in it this please tell about spellful'.split(' '));
function terms(value: string) {
  return [...new Set(value.toLowerCase().match(/[a-z0-9]+/g) ?? [])].filter(word => !stop.has(word));
}
export function faqAnswer(question: string, faqs: {id: number; question: string; answer: string}[]): OwlAnswer | undefined {
  const tokens = terms(question);
  if (!tokens.length) return;
  const matches = faqs.map(faq => {
    const words = terms(faq.question);
    const overlap = tokens.filter(word => words.includes(word)).length;
    return { faq, score: overlap / Math.max(words.length, tokens.length) };
  }).filter(item => item.score >= .68).sort((a,b) => b.score-a.score);
  const faq = matches[0]?.faq;
  if (!faq || matches[1]?.score === matches[0].score) return;
  return {text: brief(faq.answer), path: '/community/help/faq#faq-' + faq.id, label: 'Read the FAQ answer'};
}
function brief(value: string) {
  const plain = value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return plain.length <= 195 ? plain : plain.slice(0,191).replace(/\s+\S*$/, '') + '…';
}

export function guideAnswer(question: string): OwlAnswer | undefined {
  const normalized = ' ' + (question.toLowerCase().match(/[a-z0-9]+/g) ?? []).join(' ') + ' ';
  if (/\b(?:what|define|meaning|explain|means?)\b/i.test(question)) {
    for (const topic of ACADEMY_TOPICS) for (const lesson of topic.lessons) {
      const term = lesson.vocabulary.find(v => normalized.includes(' '+v.term.toLowerCase()+' '));
      if (term) return {text: brief(term.term + ' — ' + term.definition), label: lesson.title, path: '/learn/'+topic.slug+'/'+lesson.slug};
    }
  }
  const route = routes.find(([pattern]) => pattern.test(question));
  if (route) return { text: route[3], path: route[1], label: route[2] };
}
