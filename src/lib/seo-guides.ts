/** Public educational guide directory; shared by the hub and related links. */
export const seoGuides = [
  {
    "category": "Astrology",
    "slug": "how-to-read-your-birth-chart",
    "title": "How to Read Your Birth Chart",
    "tool": "/birth-chart",
    "toolLabel": "Calculate your birth chart"
  },
  {
    "category": "Astrology",
    "slug": "sun-moon-rising-signs-explained",
    "title": "Sun, Moon and Rising Signs Explained",
    "tool": "/birth-chart",
    "toolLabel": "Calculate your birth chart"
  },
  {
    "category": "Astrology",
    "slug": "twelve-astrological-houses",
    "title": "The Twelve Astrological Houses",
    "tool": "/astrology/houses",
    "toolLabel": "Explore the astrological houses"
  },
  {
    "category": "Astrology",
    "slug": "moon-sign-meaning",
    "title": "What Your Moon Sign Means",
    "tool": "/birth-chart",
    "toolLabel": "Find your moon sign"
  },
  {
    "category": "Tarot",
    "slug": "how-to-read-tarot-for-beginners",
    "title": "How to Read Tarot for Beginners",
    "tool": "/tarot",
    "toolLabel": "Explore free tarot readings"
  },
  {
    "category": "Tarot",
    "slug": "three-card-tarot-spreads",
    "title": "Three-Card Tarot Spreads",
    "tool": "/tarot",
    "toolLabel": "Explore tarot spreads"
  },
  {
    "category": "Tarot",
    "slug": "major-vs-minor-arcana",
    "title": "Major vs. Minor Arcana",
    "tool": "/tarot",
    "toolLabel": "Explore the tarot deck"
  },
  {
    "category": "Moon magic",
    "slug": "eight-moon-phases-meaning",
    "title": "The Eight Moon Phases and Their Meaning",
    "tool": "/moon/phases",
    "toolLabel": "Explore the moon phases"
  },
  {
    "category": "Moon magic",
    "slug": "new-moon-vs-full-moon-rituals",
    "title": "New Moon vs. Full Moon Rituals",
    "tool": "/moon-ritual",
    "toolLabel": "Explore moon rituals"
  },
  {
    "category": "Moon magic",
    "slug": "how-to-use-a-moon-calendar",
    "title": "How to Use a Moon Calendar",
    "tool": "/moon-calendar",
    "toolLabel": "View the moon calendar"
  },
  {
    "category": "Witchcraft",
    "slug": "witchcraft-for-beginners",
    "title": "Witchcraft for Beginners",
    "tool": "/spells",
    "toolLabel": "Explore the spell library"
  },
  {
    "category": "Witchcraft",
    "slug": "how-to-create-a-grimoire",
    "title": "How to Create a Grimoire",
    "tool": "/resources",
    "toolLabel": "Explore spiritual resources"
  }
] as const;

export const guidePath = (slug: string) => '/seo-guides/' + slug + '/';
