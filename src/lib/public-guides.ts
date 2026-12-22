/** Editorial guides with real, stable published routes. */
export const guideGroups = [
  { title: 'Witchcraft & personal practice', tool: '/spells', toolLabel: 'Explore the spell library', guides: [
    { slug: 'witchcraft-for-beginners', title: 'Witchcraft for beginners', description: 'How to begin a practice, choose tools and approach magic with intention.' },
    { slug: 'how-to-create-a-grimoire', title: 'How to create a grimoire', description: 'Make a personal record of your rituals, readings and discoveries.' },
  ] },
  { title: 'Tarot & divination', tool: '/tarot', toolLabel: 'Try a free tarot reading', guides: [
    { slug: 'how-to-read-tarot-for-beginners', title: 'How to read tarot for beginners', description: 'Learn the deck, shuffle and interpret your first cards.' },
    { slug: 'three-card-tarot-spreads', title: 'Three-card tarot spreads', description: 'Simple spreads for reflection and exploring a question.' },
    { slug: 'major-vs-minor-arcana', title: 'Major vs. Minor Arcana', description: 'Understand the two parts of a tarot deck and their roles.' },
  ] },
  { title: 'Astrology & birth charts', tool: '/birth-chart', toolLabel: 'Calculate your birth chart', guides: [
    { slug: 'how-to-read-your-birth-chart', title: 'How to read your birth chart', description: 'A starting point for understanding the planets, signs and houses.' },
    { slug: 'sun-moon-rising-signs-explained', title: 'Sun, moon and rising signs', description: 'Explore the three placements often called your big three.' },
    { slug: 'twelve-astrological-houses', title: 'The twelve astrological houses', description: 'Learn how astrologers interpret the different areas of a natal chart.' },
    { slug: 'moon-sign-meaning', title: 'What your moon sign means', description: 'Explore the traditional astrological interpretation of the moon sign.' },
  ] },
  { title: 'Moon phases & rituals', tool: '/moon-calendar', toolLabel: 'Open the moon calendar', guides: [
    { slug: 'eight-moon-phases-meaning', title: 'The eight moon phases and their meanings', description: 'Understand the lunar cycle and its symbolic associations.' },
    { slug: 'new-moon-vs-full-moon-rituals', title: 'New moon vs. full moon rituals', description: 'Explore different approaches to lunar rituals and reflection.' },
    { slug: 'how-to-use-a-moon-calendar', title: 'How to use a moon calendar', description: 'Follow the moon’s changing phases and plan your practice.' },
  ] },
] as const;

export const guidePath = (slug: string) => '/seo-guides/' + slug + '/';
export function relatedGuideGroup(slug: string) {
  return guideGroups.find(group => group.guides.some(guide => guide.slug === slug));
}
