import { getMoonPhase } from './moon-phase-engine';

const practices = [
  {
    title: 'A new intention',
    intro: 'Pick one intention for the coming moon cycle. Find an object that reminds you of it and place it somewhere you’ll see each morning.',
    question: 'What small step will bring your intention into everyday life?',
  },
  {
    title: 'Grow a practice',
    intro: 'Choose a ritual you can do in five minutes. Tie it to something familiar, like the first cup of tea in the morning.',
    question: 'What helps you make time for your practice?',
  },
  {
    title: 'Full moon gathering',
    intro: 'Take a quiet moment under the night sky or by a window. Think of something that has come to fruition and someone who helped you along the way.',
    question: 'What are you celebrating under this full moon?',
  },
  {
    title: 'Make room',
    intro: 'Clear a small corner of your space. As you put one object away, think about a habit or an expectation you’re ready to release.',
    question: 'What are you leaving behind as the moon wanes?',
  },
];

// Use one Monday-to-Sunday window for everyone, including the server.
export function weeklyPractice(now: Date) {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (now.getUTCDay() + 6) % 7);
  const phase = getMoonPhase(new Date(start + 3.5 * 86400000)).phase;
  const choice = phase === 'Full Moon' || phase === 'Waxing Gibbous' ? 2
    : phase === 'Last Quarter' || phase === 'Waning Gibbous' ? 3
    : phase === 'First Quarter' || phase === 'Waxing Crescent' ? 1 : 0;
  const practice = practices[choice];
  return {
    ...practice,
    source: 'weekly-ritual:' + new Date(start).toISOString().slice(0, 10),
    start, phase,
    steps: [
      practice.intro,
      'Write one sentence about what you noticed. Keep it in your Grimoire or a notebook.',
      'Read a reflection from someone else in the circle. What surprised you?',
      'Repeat the practice in a different place or at a different hour.',
      'Offer a kind reply or ask a question in the shared thread.',
      'Adapt one detail to fit your own tradition.',
      'Look back at your first note. Choose one thing to carry into next week.',
    ],
  };
}
