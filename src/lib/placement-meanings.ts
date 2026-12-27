/** What each sign means in each place, so two placements in the same sign never read the same. */
import type { ZodiacSign } from './big-three-share';
import { ZODIAC_SIGNS } from './zodiac-data';

type BySign<T> = Record<ZodiacSign, T>;
export type BigThreePlace = 'sun' | 'moon' | 'rising';
/** Two short lines that fit the shared video. Each finishes the row's own label: who I am, how I feel, how I’m seen. */
type Lines = readonly [string, string];

export const BIG_THREE_LINES: Record<BigThreePlace, BySign<Lines>> = {
  sun: {
    Aries: ['First to leap,', 'then find the way'],
    Taurus: ['Steady, patient', 'and hard to rush'],
    Gemini: ['Endlessly curious,', 'never just one thing'],
    Cancer: ['Keeper of home', 'and everyone in it'],
    Leo: ['Big-hearted', 'and made to create'],
    Virgo: ['Quietly devoted', 'to doing it well'],
    Libra: ['Seeker of beauty', 'and fair play'],
    Scorpio: ['All in or not at all,', 'never surface-level'],
    Sagittarius: ['Always chasing', 'the next horizon'],
    Capricorn: ['Playing the long game,', 'one step at a time'],
    Aquarius: ['Proudly different,', 'already in the future'],
    Pisces: ['A dreamer with', 'an ocean inside'],
  },
  moon: {
    Aries: ['Feelings hit fast', 'and pass just as fast'],
    Taurus: ['Calmest with comfort', 'and familiar things'],
    Gemini: ['I talk it out', 'to work it out'],
    Cancer: ['Deep tides, long memory,', 'soft under the shell'],
    Leo: ['Warm, proud', 'and needing to be seen'],
    Virgo: ['I soothe my worries', 'by being useful'],
    Libra: ['Uneasy until there’s', 'peace between us'],
    Scorpio: ['I feel it all deeply', 'and show very little'],
    Sagittarius: ['Happiest with room', 'to roam and laugh'],
    Capricorn: ['I hold it together', 'and open up slowly'],
    Aquarius: ['I need space to know', 'what I’m feeling'],
    Pisces: ['I soak up every', 'mood in the room'],
  },
  rising: {
    Aries: ['Direct, quick', 'and ready to go'],
    Taurus: ['Calm, warm', 'and easy to trust'],
    Gemini: ['Chatty, bright', 'and full of questions'],
    Cancer: ['Gentle at first,', 'caring once I know you'],
    Leo: ['Hard to miss,', 'easy to warm to'],
    Virgo: ['Composed, observant', 'and always prepared'],
    Libra: ['Graceful, charming', 'and good with people'],
    Scorpio: ['Intense, private,', 'a little mysterious'],
    Sagittarius: ['Open, funny', 'and up for anything'],
    Capricorn: ['Serious at first,', 'dry wit underneath'],
    Aquarius: ['Friendly, original,', 'a little offbeat'],
    Pisces: ['Soft-spoken, dreamy,', 'hard to pin down'],
  },
};

export const bigThreeLine = (place: BigThreePlace, sign: ZodiacSign) => BIG_THREE_LINES[place][sign].join(' ');

type OtherPlanet = 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune' | 'pluto';
export type ChartPlanet = 'sun' | 'moon' | OtherPlanet;

/** The Sun and Moon already have their own text on the sign pages. */
const PLANET_MEANINGS: Record<OtherPlanet, BySign<string>> = {
  mercury: {
    Aries: 'You think out loud and decide quickly. Blunt honesty comes easily, and waiting for someone to finish a sentence may not.',
    Taurus: 'You take an idea in slowly and keep it for good. Once you’ve made up your mind, it takes solid evidence to move you.',
    Gemini: 'Your mind runs several conversations at once. You learn by asking, and you can explain almost anything two different ways.',
    Cancer: 'You remember how a moment felt long after the facts fade. People tell you things because you listen for what isn’t said.',
    Leo: 'You speak to be remembered. A plain fact becomes a story when you tell it, and your confidence helps others believe in it.',
    Virgo: 'You notice the missing step and the misspelled word. Sorting details calms you, and your advice is usually something people can use.',
    Libra: 'You weigh every side before you answer. Good conversation feels like a dance to you, though choosing can take longer than others expect.',
    Scorpio: 'You ask the question beneath the question. Research, secrets and mixed motives hold your attention, and little gets past you.',
    Sagittarius: 'You think in big pictures and speak with cheerful candor. The point matters more to you than the footnotes.',
    Capricorn: 'You think in plans. Words are chosen for their purpose, and your humor is so dry that some people miss it.',
    Aquarius: 'Your best ideas arrive from an odd angle. You enjoy questioning what everyone assumes, then showing how it could work instead.',
    Pisces: 'You think in images, moods and half-heard melodies. Poetry can tell you more than a list, and instructions may need reading twice.',
  },
  venus: {
    Aries: 'You flirt boldly and love the chase. Affection stays alive for you when there’s spark, honesty and a little friendly competition.',
    Taurus: 'Love is something you can touch: a shared meal, a good blanket, someone who stays. You give loyalty and expect it back.',
    Gemini: 'Wit wins you over. You fall for people who keep you talking past midnight, and boredom worries you more than distance.',
    Cancer: 'You love by feeding, remembering and protecting. Feeling safe comes first, and once it does, your devotion runs deep.',
    Leo: 'You love with grand gestures and full attention. Being cherished openly means a great deal, and you return it with warmth.',
    Virgo: 'Your love shows up as help: the fixed shelf, the remembered allergy, the early ride. Small, thoughtful acts move you most.',
    Libra: 'You have an eye for beauty and a gift for partnership. Romance, courtesy and an equal exchange matter as much as passion.',
    Scorpio: 'You want closeness with nothing hidden. Trust is slow to earn, and when you give it, casual affection no longer interests you.',
    Sagittarius: 'You’re drawn to people who widen your world. Love feels right when it comes with laughter, travel and room to breathe.',
    Capricorn: 'You take love seriously and show it by building something together. You’d rather have one promise kept than ten sweet words.',
    Aquarius: 'Friendship is where love begins for you. You want a partner who respects your independence and enjoys what makes you unusual.',
    Pisces: 'You love tenderly and see the best in people. Art and romance blur together, so clear boundaries help keep your heart safe.',
  },
  mars: {
    Aries: 'You act on the first impulse and fight fair. Anger flares and is gone, and a challenge wakes you up faster than coffee.',
    Taurus: 'You’re slow to start and almost impossible to stop. Your temper takes a long time to arrive, and so does your surrender.',
    Gemini: 'You fight with words and chase several goals at once. Variety keeps your energy up, while finishing may take a deadline.',
    Cancer: 'You fight hardest for the people you love. Hurt can come out sideways, so naming it early saves everyone a storm.',
    Leo: 'You go after what you want with pride and flair. Praise fuels you, and you’ll work tirelessly for something with your name on it.',
    Virgo: 'Your drive goes into getting it right. You make steady progress through careful effort, though irritation builds when things are sloppy.',
    Libra: 'You prefer persuasion to a fight and act best with a partner beside you. Unfairness is what finally makes you raise your voice.',
    Scorpio: 'Your willpower is quiet and relentless. You choose a goal privately, pursue it completely and rarely reveal your next move.',
    Sagittarius: 'You move when a cause or an adventure calls. Enthusiasm carries you far, and too many rules make you want to leave.',
    Capricorn: 'Your ambition is disciplined. You pace yourself, use effort where it counts and keep climbing after others have gone home.',
    Aquarius: 'You push back against “because we’ve always done it.” Your energy rises when you’re changing a system or working with a crew.',
    Pisces: 'You act on feeling and flow around obstacles. Your energy comes in waves, and creative or caring work brings out the strongest ones.',
  },
  jupiter: {
    Aries: 'Luck tends to find you when you go first. Growth comes from backing yourself before you feel completely ready.',
    Taurus: 'Abundance grows slowly for you, through patience and good use of what you have. Generosity and enjoyment go hand in hand.',
    Gemini: 'Doors open through conversation. The more you read, ask and connect people, the wider your world becomes.',
    Cancer: 'You flourish when you feel rooted. Family, chosen or given, and an open kitchen table can bring your greatest blessings.',
    Leo: 'Your fortune grows when you create and encourage others to shine. Confidence shared generously comes back to you.',
    Virgo: 'Growth hides in the small improvements. Being useful, learning a craft and caring for your health open more doors than big gambles.',
    Libra: 'Good things come through partnership. Fairness, diplomacy and the right collaborator can take you further than going alone.',
    Scorpio: 'You grow by going deep. Facing what others avoid gives you insight, and shared resources can become a real strength.',
    Sagittarius: 'Faith in the journey is your gift. Travel, study and a hopeful outlook keep widening the path in front of you.',
    Capricorn: 'Your luck looks a lot like preparation. Opportunities come through responsibility, reputation and patience.',
    Aquarius: 'You expand through community and original ideas. Friends, networks and causes bigger than you bring unexpected openings.',
    Pisces: 'Compassion is where you grow. Trusting your intuition, making art and helping quietly can bring support when you need it.',
  },
  saturn: {
    Aries: 'Your lesson is courage with patience. Learning when to act and when to wait turns raw drive into real leadership.',
    Taurus: 'You learn what security truly means. Building it slowly teaches you to value yourself apart from what you own.',
    Gemini: 'You learn to trust your voice. Focused study and careful words turn early self-doubt into real authority.',
    Cancer: 'You learn to build the safety you needed. Letting yourself be cared for can be harder, and more healing, than caring for others.',
    Leo: 'You learn to be seen without needing applause. Steady creative practice builds a confidence nobody can take away.',
    Virgo: 'You learn that good enough can be good. Your standards are a gift once they stop being a punishment.',
    Libra: 'You learn commitment and fairness through relationships. Healthy ones ask you to be honest as well as kind.',
    Scorpio: 'You learn to trust and to let go of control. Facing fear directly gives you a resilience others can feel.',
    Sagittarius: 'You learn to test your beliefs and live by the ones that hold. Wisdom comes from experience as much as from books.',
    Capricorn: 'You understand hard work early. The lesson is to rest, and to measure your life by more than achievement.',
    Aquarius: 'You learn to belong without giving up who you are. Your discipline can turn an idealistic plan into something that lasts.',
    Pisces: 'You learn to give your dreams a structure. Boundaries protect your compassion and help your imagination take form.',
  },
  uranus: {
    Aries: 'Your generation breaks ground by acting first. In you, it shows as a sudden need to start over on your own terms.',
    Taurus: 'Your generation rethinks money, land and what we value. In you, it shows as a fresh approach to comfort and security.',
    Gemini: 'Your generation reinvents how people talk and learn. In you, it shows as quick flashes of insight and a restless mind.',
    Cancer: 'Your generation redraws the idea of home and family. In you, it shows as creating belonging in unusual ways.',
    Leo: 'Your generation rebels through self-expression. In you, it shows as a creative streak that refuses to copy anyone.',
    Virgo: 'Your generation changes work, health and daily habits. In you, it shows as inventing a better method for ordinary things.',
    Libra: 'Your generation questions the rules of relationships. In you, it shows as wanting partnership that leaves both people free.',
    Scorpio: 'Your generation exposes what was kept hidden. In you, it shows as sudden, honest transformation after a long silence.',
    Sagittarius: 'Your generation challenges old beliefs and borders. In you, it shows as seeking your own truth, wherever that leads.',
    Capricorn: 'Your generation shakes up institutions. In you, it shows as rebuilding a structure once you see it no longer works.',
    Aquarius: 'Your generation pushes technology and community forward. In you, it shows as ideas that seem strange until everyone uses them.',
    Pisces: 'Your generation blends imagination with change. In you, it shows as intuitive leaps you can’t always explain.',
  },
  neptune: {
    Aries: 'Your generation dreams of new beginnings and brave ideals. For you, inspiration arrives as an urge to act.',
    Taurus: 'Your generation finds the sacred in nature and the material world. For you, beauty and ritual objects carry real meaning.',
    Gemini: 'Your generation romanticizes ideas and language. For you, stories and symbols can feel like messages.',
    Cancer: 'Your generation idealizes home and heritage. For you, ancestors, memory and the sea may stir something spiritual.',
    Leo: 'Your generation dreams through art, romance and performance. For you, creativity can feel like devotion.',
    Virgo: 'Your generation seeks meaning in service and healing. For you, small daily rituals can be a form of prayer.',
    Libra: 'Your generation dreams of peace and perfect love. For you, harmony is an ideal worth seeking with open eyes.',
    Scorpio: 'Your generation is drawn to mystery, the occult and what lies beneath. For you, intuition is strongest in the dark.',
    Sagittarius: 'Your generation looks for truth across cultures and faiths. For you, the search itself can be spiritual.',
    Capricorn: 'Your generation sees through old ideas of success. For you, a dream feels real once there’s a plan behind it.',
    Aquarius: 'Your generation imagines a more connected world. For you, hope lives in community and shared vision.',
    Pisces: 'Your generation is deeply attuned to the unseen. For you, dreams, music and empathy blur the line between self and other.',
  },
  pluto: {
    Aries: 'Your generation transforms through bold independence. Your own power returns when you dare to begin again.',
    Taurus: 'Your generation transforms ideas of wealth and worth. Your own power grows as you learn what you can live without.',
    Gemini: 'Your generation transforms how information spreads. Your own power is in the words you choose, and the ones you question.',
    Cancer: 'Your generation transforms family, roots and belonging. Your own power comes from healing what was handed down.',
    Leo: 'Your generation transforms self-expression and leadership. Your own power appears when you create without asking permission.',
    Virgo: 'Your generation transforms work, health and service. Your own power is in refining what others have given up on.',
    Libra: 'Your generation transforms marriage, justice and equality. Your own power grows when you stop keeping peace at your own expense.',
    Scorpio: 'Your generation confronts taboo, loss and rebirth. Your own power is the ability to come back changed and stronger.',
    Sagittarius: 'Your generation transforms belief, travel and truth. Your own power comes from outgrowing a certainty you once needed.',
    Capricorn: 'Your generation transforms governments, business and authority. Your own power is in building what should replace them.',
    Aquarius: 'Your generation transforms technology and collective life. Your own power grows when you use difference to bring people together.',
    Pisces: 'Your generation transforms spirituality and compassion. Your own power lies in surrendering what was never yours to carry.',
  },
};

export function planetMeaning(planet: ChartPlanet, sign: ZodiacSign): string {
  if (planet === 'sun' || planet === 'moon') return ZODIAC_SIGNS.find(({ name }) => name === sign)!.placements[planet];
  return PLANET_MEANINGS[planet][sign];
}
