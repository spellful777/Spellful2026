import { z } from 'zod';
import { SIGN_NAMES } from './horoscope-engine';
import { SIGN_ELEMENTS } from './astro-interpretations';
import { angularDiff, ASPECT_DEFS } from './synastry';

const longitude = z.number().gte(0).lt(360);
export const covenChartSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('timed'), Sun: longitude, Moon: longitude, Mercury: longitude, Venus: longitude }),
  z.strictObject({ kind: z.literal('sign'), sign: z.enum(SIGN_NAMES) }),
]);
export type CovenChart = z.infer<typeof covenChartSchema>;
type Body = 'Sun' | 'Moon' | 'Venus' | 'Mercury';

export interface ConnectionReading {
  title: string;
  invitation: string;
  explanation: string;
  yours: { body: Body; position: string };
  theirs: { body: Body; position: string };
  aspect: { name: string; separation: number; ideal: number; orb: number } | null;
}

const pairs: { a: Body; b: Body; title: string; invitation: string; meaning: string }[] = [
  { a: 'Mercury', b: 'Moon', title: 'Send the voice note.', invitation: 'The story you almost typed might be better told out loud.', meaning: 'In astrology, Mercury describes expression and the Moon describes emotional needs.' },
  { a: 'Moon', b: 'Mercury', title: 'Ask for the long version.', invitation: 'Invite your friend to tell the part of the story that never fits in a text.', meaning: 'The Moon represents feelings, while Mercury represents the words we find for them.' },
  { a: 'Venus', b: 'Venus', title: 'Trade a favorite.', invitation: 'Send one song you love and ask for one in return.', meaning: 'Venus represents taste, pleasure, and the things we find beautiful.' },
  { a: 'Mercury', b: 'Mercury', title: 'Pick up the thread.', invitation: 'What was the conversation you two never quite finished?', meaning: 'Both Mercury placements speak to how each of you exchanges ideas.' },
  { a: 'Moon', b: 'Moon', title: 'Make room for a check-in.', invitation: 'Try asking what would make today feel a little softer.', meaning: 'The two Moon placements describe comfort and emotional rhythms.' },
  { a: 'Sun', b: 'Sun', title: 'Give them the spotlight.', invitation: 'Ask what they’re excited about, and bring something of your own.', meaning: 'Sun placements represent individuality and self-expression.' },
];
const aspectMeanings: Record<string, string> = {
  Conjunction: 'A conjunction brings these themes close together.',
  Sextile: 'A sextile suggests an opportunity to reach toward each other.',
  Square: 'A square suggests different rhythms. Leave space for a different answer.',
  Trine: 'A trine suggests ease between them.',
  Quincunx: 'A quincunx suggests making small adjustments to meet each other.',
  Opposition: 'An opposition invites you to hear the other side.',
};
const round = (angle: number) => Math.round(angle * 100) / 100;
const signAt = (angle: number) => SIGN_NAMES[Math.floor(angle / 30)];
function position(angle: number) {
  const minutes = Math.floor((angle % 30) * 60);
  return `${Math.floor(minutes / 60)}°${minutes % 60 ? ` ${minutes % 60}′` : ''} ${signAt(angle)}`;
}

export function connectionReading(a: CovenChart, b: CovenChart, cycle: number): ConnectionReading {
  if (a.kind === 'timed' && b.kind === 'timed') {
    const choices: ConnectionReading[] = [];
    for (const pair of pairs) {
      const separation = angularDiff(a[pair.a], b[pair.b]);
      const match = ASPECT_DEFS.find(def => Math.abs(separation - def.angle) <= def.orb);
      if (!match) continue;
      choices.push({
        title: pair.title, invitation: pair.invitation, explanation: `${pair.meaning} ${aspectMeanings[match.name]}`,
        yours: { body: pair.a, position: position(a[pair.a]) }, theirs: { body: pair.b, position: position(b[pair.b]) },
        aspect: { name: match.name, separation: round(separation), ideal: match.angle, orb: round(Math.abs(separation - match.angle)) },
      });
    }
    if (choices.length) return choices[cycle % choices.length];
  }
  const yours = a.kind === 'sign' ? a.sign : signAt(a.Sun);
  const theirs = b.kind === 'sign' ? b.sign : signAt(b.Sun);
  const shared = SIGN_ELEMENTS[yours] === SIGN_ELEMENTS[theirs];
  return {
    title: shared ? 'Find your common ground.' : 'Trade perspectives.',
    invitation: shared ? 'Ask what’s been giving each of you energy lately.' : 'Pick one question and see how differently you two answer it.',
    explanation: shared ? `Both Sun signs belong to the ${SIGN_ELEMENTS[yours].toLowerCase()} element in astrology.`
      : `In astrology, ${yours} belongs to ${SIGN_ELEMENTS[yours].toLowerCase()} and ${theirs} to ${SIGN_ELEMENTS[theirs].toLowerCase()}. This reading compares those elements.`,
    yours: { body: 'Sun', position: yours }, theirs: { body: 'Sun', position: theirs }, aspect: null,
  };
}

export const dailyQuestions = [
  'Which song would you put on a playlist for your Coven today?',
  'What small thing made you feel understood this week?',
  'Which tarot card would you send a friend as a pep talk?',
  'What is the strangest coincidence you still think about?',
  'What would you tuck into a care package for a friend?',
  'Which ritual from your childhood do you still keep?',
  'What’s one thing you wish a friend would ask you about?',
];

export interface CovenUpdate {
  day: string;
  question: string;
  participating: boolean;
  answers: { postId: number; username: string; answer: string }[];
  connection: { username: string; canMessage: boolean; reading: ConnectionReading } | null;
}

export function localReadingDay(now: Date, zone: unknown) {
  const formatter = (timeZone: string) => new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  let day: string;
  try { day = formatter(typeof zone === 'string' ? zone : 'UTC'); }
  catch { day = formatter('UTC'); }
  return { day, ordinal: Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000) };
}
