import { createHash } from 'node:crypto';
import type { OwlAnswer } from './owl-guide.js';

const wisdom = [
'Drink water. Protect your energy. Stop texting emotionally unavailable mortals.',
'You can’t sage away poor communication skills. I’ve checked.',
'The stars suggest boundaries. I suggest boundaries with a password.',
'Your intuition called. Apparently, you’ve been sending it to voicemail.',
'Not everything is a sign from the universe. Sometimes you just need a nap.',
'You are allowed to be a mysterious creature who goes to bed at 9.',
'Rest is not a reward for exhaustion. Even owls need a day off.',
'Your worth is not measured in completed rituals. Or feathers.',
'The moon changes shape and nobody asks it to apologize.',
'You can be kind without making your nest available to everyone.',
'Some doors deserve a lock, not another manifestation ritual.',
'Progress can be quiet. I am professionally acquainted with quiet.'
];
const roasts = [
'Your crystal collection has a better filing system than your browser tabs.',
'You have the energy of someone who buys another journal to organize their journals.',
'Your spell ingredients are organized. Your sleep schedule is an unsolved mystery.',
'You asked an owl for a roast. Bold choice for someone without wings.',
'Your candle budget is giving minor celestial monarchy.',
'You have three moon apps and still ask me what day it is.'
];
const blessings = [
'May your tea stay warm and your boundaries stay firm.',
'May your next little step feel lighter than the last.',
'May your nest be peaceful and your curiosity remain gloriously inconvenient.',
'May you find good company without having to shrink yourself.',
'May you remember that rest belongs on your magical to-do list.',
'May today bring one tiny thing worth smiling about.'
];
const facts = [
'The word tarot comes through Italian tarocchi; early tarot decks were used for card games before later occult uses.',
'The ancient Mesopotamians recorded celestial observations on clay tablets. Imagine the storage requirements.',
'The Elder Futhark rune alphabet contains 24 characters. A tidy little collection, unlike my feathers.',
'The Major Arcana contains 22 cards in the standard 78-card tarot deck.',
'The word grimoire is related to the French word for grammar. Magical books and grammar: an unlikely coven.',
'The phases of the Moon come from changing viewing geometry as it orbits Earth, not Earth’s shadow.'
];
const help = 'Summon me with @spellbot wisdom, roast me, blessing, fact, tarot, moon, spell, surprise me or help. For private reporting, use the Report menu.';
function choose<T>(items: readonly T[], seed: string): T {
  return items[createHash('sha256').update(seed).digest().readUInt32BE(0) % items.length]!;
}
const cards = ['The Fool — a fresh start and curiosity.','The Magician — resourcefulness and intention.','The High Priestess — intuition and reflection.','The Empress — nourishment and creativity.','The Emperor — structure and boundaries.','The Hierophant — tradition and learning.','The Lovers — values and meaningful choices.','The Chariot — focus and determination.','Strength — patience and gentle courage.','The Hermit — solitude and insight.','Wheel of Fortune — change and cycles.','Justice — balance and accountability.','The Hanged Man — a new perspective.','Death — endings and transformation.','Temperance — moderation and balance.','The Devil — noticing unhelpful attachments.','The Tower — disruption and reassessment.','The Star — hope and renewal.','The Moon — uncertainty and intuition.','The Sun — clarity and joy.','Judgement — reflection and renewal.','The World — completion and integration.'];
export function owlCommand(text: string, seed: string): OwlAnswer | undefined {
  const match = text.trim().match(/^@(?:spellbot|hexley)\s+(wisdom|roast me|blessing|fact|tarot|moon|spell|surprise me|help)[.!?]?$/i);
  if (!match) return;
  let command = match[1]!.toLowerCase();
  if (command === 'surprise me') command = choose(['wisdom','roast me','blessing','fact','tarot'],seed);
  switch(command) {
    case 'wisdom': return {text:choose(wisdom,seed)};
    case 'roast me': return {text:choose(roasts,seed)};
    case 'blessing': return {text:choose(blessings,seed)};
    case 'fact': return {text:choose(facts,seed)};
    case 'tarot': return {text:choose(cards,seed)+' A reflection prompt, not a prediction.',path:'/learn/tarot/first-reading',label:'Explore tarot'};
    case 'moon': return {text:'My lunar almanac is right this way. Check the current phase before planning your moon magic.',path:'/moon-calendar',label:'Current moon'};
    case 'spell': return {text:'A little intention goes a long way. Browse the witchcraft lessons for a practice that feels right to you.',path:'/learn/witchcraft',label:'Explore witchcraft'};
    case 'help': return {text:help};
  }
}
