import { generateDailyHoroscope, profileSunSign } from '@/lib/horoscope-engine';

const prompts = [
  { slug: 'tarot-divination', question: 'Which tarot card changed your mind?', invitation: 'Think of a card you used to dread pulling. What helped you see it differently?' },
  { slug: 'herbs-crystals-nature', question: 'What grows on your windowsill?', invitation: 'A stubborn cutting, a thriving basil plant, a pot of mystery seeds. What are you tending, and what has it taught you?' },
  { slug: 'beginner-witchcraft', question: 'What do you wish you had asked sooner?', invitation: 'Bring one question you had when you started your practice. Someone finding their feet might be wondering the same thing.' },
  { slug: 'spells-grimoires', question: 'Which page of your grimoire do you return to?', invitation: 'Maybe it holds a recipe, a pressed leaf, or a few words from a friend. Share the idea behind a favorite page if you feel like it.' },
  { slug: 'moon-magic-rituals', question: 'How do you mark the end of a long day?', invitation: 'For some people it’s a candle. For others it’s five minutes by an open window. What small ritual helps you settle in?' },
  { slug: 'witches-lounge', question: 'What song belongs on a Coven playlist?', invitation: 'Pick one track you would play for the Coven and tell us when you reach for it. A song title is plenty.' },
  { slug: 'astrology-birth-charts', question: 'What made astrology click for you?', invitation: 'Was it a book, a chart, or a conversation with a friend? Share the explanation you still remember.' },
  { slug: 'tarot-divination', question: 'What detail did you miss on a favorite card?', invitation: 'Take another look at a card you know well. A color, a gesture, or something in the background might start a good conversation.' },
] as const;

export function communityPrompt(year: number, quarter: number) {
  const index = (year * 4 + quarter - 1) % prompts.length;
  const owlNotes = [
    'Hoot! I have a weakness for leafy little things. Tell me what you’re growing if you feel like it. Mystery seeds and stubborn cuttings absolutely count.',
    'A little reminder from your resident owl: there is no perfect Grimoire. One scribbled thought is magic enough. And no, you don’t have to share anything private.',
    'I may have a tiny obsession with shiny things, but I’m equally curious about music. What would you add to our Coven playlist? No pressure, just a little curiosity.',
    'Hoot! Look closely at a favorite card. Sometimes the smallest detail is the most interesting. I’m rather good at spotting shiny little details myself.',
  ];
  return { ...prompts[index]!, includeHoroscope: index % 2 === 0,
    owlNote: index % 2 === 1 ? owlNotes[Math.floor(index / 2)] : undefined };
}

export function horoscopeNote(birthDate: string | null, savedSign: string | null, utcDate: string) {
  const sign = profileSunSign(birthDate, savedSign);
  if (!sign) return null;
  return { sign, headline: generateDailyHoroscope(sign, utcDate).headline };
}

const COMMUNITY_INVITATIONS = new Set(['community_check_in', 're_engagement']);
const PERSONAL = new Set(['birthday', 'anniversary']);

interface History { occasion: string; scheduled_for: string; status: string }

// Compare the stored local calendar dates, including sends made in the previous year.
export function respectsInvitationSpacing(type: string, date: string, history: History[]) {
  if (PERSONAL.has(type)) return true;
  const invitation = COMMUNITY_INVITATIONS.has(type);
  return history.every(row => {
    if (row.status === 'failed') return true;
    const priorInvitation = COMMUNITY_INVITATIONS.has(row.occasion);
    if (!invitation && !priorInvitation) return true;
    const days = (Date.parse(date) - Date.parse(row.scheduled_for)) / 86_400_000;
    return days >= (invitation && priorInvitation ? 90 : 7);
  });
}
