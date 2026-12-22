import { generateDailyHoroscope, profileSunSign } from '@/lib/horoscope-engine';

const prompts = [
  { slug: 'tarot-divination', question: 'Which tarot card changed your mind?', invitation: 'Think of a card you used to dread pulling. Was there a reading or a tiny detail that helped you see it differently?' },
  { slug: 'herbs-crystals-nature', question: 'What grows on your windowsill?', invitation: 'Basil, a stubborn cutting, a pot of mystery seeds? Tell us what you’re tending or what you’d love to grow.' },
  { slug: 'beginner-witchcraft', question: 'What do you wish you’d asked sooner?', invitation: 'Maybe it’s “Can I make an altar on a bookshelf?” Bring a question you had when you started, even if you’re still looking for an answer.' },
  { slug: 'spells-grimoires', question: 'Which Grimoire page do you return to?', invitation: 'A recipe, a pressed leaf, a few words from a friend. Describe one favorite idea and keep the page itself just for you.' },
  { slug: 'moon-magic-rituals', question: 'How do you mark the end of a long day?', invitation: 'A few breaths at an open window? A glance at the moon? Tell us about a small ritual that helps you settle in.' },
  { slug: 'witches-lounge', question: 'What song belongs on a Coven playlist?', invitation: 'Pick one track you’d play for the Coven. A song title and artist are plenty.' },
  { slug: 'astrology-birth-charts', question: 'What made astrology click for you?', invitation: 'Was it a book, a chart or a conversation with a friend? Try explaining one idea the way you wish you’d first heard it.' },
  { slug: 'tarot-divination', question: 'What’s hiding in the background of your card?', invitation: 'Look past the main figure on a tarot card. Name the card and one detail you’d love a second pair of eyes on.' },
] as const;

export function communityPrompt(year: number, quarter: number) {
  const index = (year * 4 + quarter - 1) % prompts.length;
  return { ...prompts[index]!, variant: 'prompt-' + (index + 1), includeHoroscope: index % 2 === 0 };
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
