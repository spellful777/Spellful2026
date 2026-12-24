import { eq, sql } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { covenHearthQotd } from '@/server/db/schema.js';

export const QOTD_BANK: { question: string; prompt?: string; emoji: string }[] = [
  { question: 'What drew you to the craft?', prompt: 'Share your origin story - a moment, a feeling, a sign.', emoji: '🌙' },
  { question: 'Which element do you feel most connected to right now?', prompt: 'Fire, water, earth, or air - and why today?', emoji: '🔥' },
  { question: 'What ritual or practice have you been neglecting?', prompt: 'No judgment - just honest reflection.', emoji: '🕯' },
  { question: 'Describe your altar in three words.', prompt: 'Or the altar you dream of building.', emoji: '✨' },
  { question: 'What crystal is calling to you this week?', prompt: 'Trust your intuition.', emoji: '💎' },
  { question: 'What does your shadow self want you to know?', prompt: 'Shadow work is sacred work.', emoji: '🌑' },
  { question: 'Which tarot card feels like your energy right now?', prompt: 'Major or minor arcana - any card.', emoji: '🃏' },
  { question: 'What moon phase were you born under?', prompt: 'And how does it show up in your life?', emoji: '🌕' },
  { question: 'What herb or plant are you working with lately?', prompt: 'In spells, in tea, in the garden - anywhere.', emoji: '🌿' },
  { question: 'What intention are you setting for this lunar cycle?', prompt: 'Keep it simple and true.', emoji: '🌙' },
  { question: 'What does your morning practice look like?', prompt: 'Or what would you like it to look like?', emoji: '☀️' },
  { question: 'Which deity or archetype resonates with you most?', prompt: 'From any tradition - or none at all.', emoji: '🔮' },
  { question: 'What is one thing you wish you had known when you started?', prompt: 'Pass it forward.', emoji: '📖' },
  { question: 'How do you ground yourself after heavy energy work?', prompt: 'Share your go-to method.', emoji: '🌍' },
  { question: 'What does your dream grimoire look like?', prompt: 'Describe it in detail.', emoji: '📓' },
  { question: 'Which sabbat is your favourite and why?', prompt: 'Samhain, Beltane, Yule - or another?', emoji: '🍂' },
  { question: 'What is the most meaningful spell you have ever cast?', prompt: 'Share the feeling, not the details.', emoji: '⭐' },
  { question: 'How do you honour the seasons where you live?', prompt: 'Especially in climates that differ from the traditional wheel.', emoji: '🍃' },
  { question: 'What is your relationship with divination?', prompt: 'Tarot, runes, pendulum, scrying - or something else?', emoji: '🔮' },
  { question: 'What does protection mean in your practice?', prompt: 'Wards, shields, banishments - how do you work with it?', emoji: '🛡️' },
  { question: 'What is one mundane act you have made magical?', prompt: 'Cooking, cleaning, commuting - magic is everywhere.', emoji: '✨' },
  { question: 'How do you work with the moon?', prompt: 'New moon intentions, full moon releases, or something else?', emoji: '🌙' },
  { question: 'What is your relationship with your ancestors?', prompt: 'Ancestral work, altars, or just curiosity.', emoji: '🕯' },
  { question: 'Which magical tradition or path resonates most with you?', prompt: 'Wicca, hedge witchcraft, chaos magic, green witch - or your own blend?', emoji: '🌿' },
  { question: 'What is something you are currently learning in your practice?', prompt: 'A new skill, a new system, a new perspective.', emoji: '📚' },
  { question: 'How do you celebrate your wins - magical and mundane?', prompt: 'Gratitude is its own magic.', emoji: '🥂' },
  { question: 'What does your sacred space feel like?', prompt: 'Describe the energy, not just the objects.', emoji: '🏡' },
  { question: 'What is one misconception about witchcraft you wish people understood?', prompt: 'Educate with kindness.', emoji: '💬' },
  { question: 'How do you work with your dreams?', prompt: 'Dream journaling, lucid dreaming, or just noticing?', emoji: '💤' },
  { question: 'What is your relationship with the sun?', prompt: 'Solar magic, sun salutations, or just soaking it in?', emoji: '☀️' },
  { question: 'What is the most unexpected thing that has happened in your practice?', prompt: 'Synchronicities, signs, surprises.', emoji: '⚡' },
  { question: 'How do you handle magical burnout?', prompt: 'Rest is part of the practice.', emoji: '🌸' },
  { question: 'What is your favourite way to raise energy?', prompt: 'Dance, chant, breathwork, drumming - share your method.', emoji: '🔥' },
  { question: 'What does your practice look like on a low-energy day?', prompt: 'Magic works even in imperfect conditions.', emoji: '🌧️' },
  { question: 'Which animal or creature feels like a guide to you?', prompt: 'Familiar, totem, or just a recurring presence.', emoji: '🦉' },
  { question: 'What is one book that changed your practice?', prompt: 'Or a resource - podcast, teacher, community.', emoji: '📖' },
  { question: 'How do you balance the magical and the mundane?', prompt: 'Or do you see them as the same thing?', emoji: '⚖️' },
  { question: 'What is your relationship with water in your practice?', prompt: 'Moon water, sea magic, rain rituals - or just a bath.', emoji: '💧' },
  { question: 'What does your practice look like during difficult times?', prompt: 'Grief, illness, transition - how does magic show up?', emoji: '🌑' },
  { question: 'What is something you are grateful for in your practice right now?', prompt: 'Gratitude amplifies everything.', emoji: '💛' },
  { question: 'How do you work with colour in your magic?', prompt: 'Candles, clothing, altar cloths - colour carries energy.', emoji: '🎨' },
  { question: 'What is your relationship with the night?', prompt: 'Night owl, moon bather, or something else?', emoji: '🌃' },
  { question: 'What is one thing you do every day that feels like a ritual?', prompt: 'Even if you never called it that before.', emoji: '☕' },
  { question: 'How do you work with intention?', prompt: 'Setting it, holding it, releasing it.', emoji: '🎯' },
  { question: 'What is your relationship with silence in your practice?', prompt: 'Meditation, stillness, listening.', emoji: '🤐' },
  { question: 'What is one spell or working you want to try?', prompt: 'Dream big or start small - both are valid.', emoji: '⭐' },
  { question: 'How do you mark the end of a ritual?', prompt: 'Closing the circle, grounding, giving thanks.', emoji: '🕯' },
  { question: 'What is your relationship with the stars?', prompt: 'Astrology, stargazing, or just feeling small in the best way.', emoji: '⭐' },
  { question: 'What is one thing you would tell your past self about the craft?', prompt: 'Wisdom earned through experience.', emoji: '💌' },
  { question: 'How do you work with the energy of a new season?', prompt: 'What shifts in your practice as the wheel turns?', emoji: '🍂' },
  { question: 'What is your favourite way to cleanse your space?', prompt: 'Smoke, sound, salt, intention - or something else?', emoji: '🌬️' },
  { question: 'What does community mean to you in your practice?', prompt: 'Solitary, coven, online - how do you connect?', emoji: '🤝' },
  { question: 'What is one magical goal you are working toward?', prompt: 'Big or small - all goals are worthy.', emoji: '🎯' },
  { question: 'How do you work with the energy of the current season?', prompt: 'What does this time of year ask of you?', emoji: '🌿' },
  { question: 'What is your relationship with your intuition?', prompt: 'Do you trust it? How do you develop it?', emoji: '🔮' },
  { question: 'What is one thing that surprised you about your own practice?', prompt: 'Something unexpected - a joy or a struggle.', emoji: '💫' },
  { question: 'How do you work with the energy of the full moon?', prompt: 'Release, celebrate, charge, or something else?', emoji: '🌕' },
  { question: 'What is your relationship with fire in your practice?', prompt: 'Candles, bonfires, hearth magic - fire is transformation.', emoji: '🔥' },
  { question: 'What is one thing you are releasing this cycle?', prompt: 'Let it go with intention.', emoji: '🍃' },
  { question: 'How do you honour your practice on busy days?', prompt: 'Even one breath with intention counts.', emoji: '⏰' },
  { question: 'What is your relationship with the earth in your practice?', prompt: 'Grounding, gardening, forest bathing - earth holds us.', emoji: '🌍' },
  { question: 'What is one word that describes your practice right now?', prompt: 'Just one - trust the first one that comes.', emoji: '✨' },
];

/** A question stays up for three days, so replies can gather before the next one. */
export function questionStart(arizonaDate: string) {
  const day = Math.floor(Date.parse(arizonaDate) / 86400000);
  return { date: new Date((day - day % 3) * 86400000).toISOString().slice(0, 10), turn: Math.floor(day / 3) };
}

export async function dailyCovenQuestion(now = new Date()) {
  // Use the community's Arizona calendar day, not UTC midnight.
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Phoenix', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)?.value;
  const { date, turn } = questionStart(`${part('year')}-${part('month')}-${part('day')}`);
  const fields = { question: covenHearthQotd.question, prompt: covenHearthQotd.prompt, emoji: covenHearthQotd.emoji };
  const load = () => db.select(fields).from(covenHearthQotd).where(eq(covenHearthQotd.date, date)).limit(1);
  let [row] = await load();
  if (!row) {
    await db.insert(covenHearthQotd).values({ date, ...QOTD_BANK[turn % QOTD_BANK.length] })
      .onDuplicateKeyUpdate({ set: { date: sql`date` } });
    [row] = await load();
  }
  return { ...row, date };
}
