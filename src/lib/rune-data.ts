export interface RuneData {
  symbol: string;
  name: string;
  altSpellings: string;
  position: string; // e.g. "1st Aett · 1 of 8"
  phonetic: string;
  historicalMeaning: string;
  modernMeaning: string;
  shadow: string;
  modernMagic: string;
  keywords: string[];
  reflectionQ: string;
  journalPrompt: string;
  noReversed?: boolean;
}

export const FIRST_AETT: RuneData[] = [
  {
    symbol: 'ᚠ', name: 'Fehu', altSpellings: 'Feoh, Fe',
    position: 'First Aett · 1 of 8', phonetic: '/f/',
    historicalMeaning: 'Cattle, livestock, and movable wealth. In the runic poems, Fehu is associated with strife among kinsmen and the responsibilities that come with wealth.',
    modernMeaning: 'Abundance, prosperity, opportunity, and the responsible stewardship of resources. Often interpreted as a prompt to reflect on what you have and how you use it.',
    shadow: 'Attachment to possessions, scarcity thinking, greed, or mismanagement of resources.',
    modernMagic: 'Used in contemporary practice for abundance intentions and prosperity work. Clearly a modern association.',
    keywords: ['Wealth', 'Abundance', 'Resources', 'Stewardship'],
    reflectionQ: 'What does true abundance mean to you beyond material wealth?',
    journalPrompt: 'Identify a resource in your life — time, skill, relationship, or material — that you appreciate, and one way you could use it more responsibly or generously.',
  },
  {
    symbol: 'ᚢ', name: 'Uruz', altSpellings: 'Ur, Uraz',
    position: 'First Aett · 2 of 8', phonetic: '/u/',
    historicalMeaning: 'Aurochs (wild ox), the now-extinct large bovine of northern Europe. The runic poems associate it with strength, hardship, and the untamed.',
    modernMeaning: 'Primal strength, vitality, endurance, and the courage to face challenges. Often interpreted as a call to connect with your inner resilience.',
    shadow: 'Weakness, missed opportunities, lack of motivation, or force misdirected.',
    modernMagic: 'Associated in contemporary practice with health, physical vitality, and strength work.',
    keywords: ['Strength', 'Vitality', 'Endurance', 'Courage'],
    reflectionQ: 'Where in your life are you being called to draw on your deepest reserves of strength?',
    journalPrompt: 'Describe a challenge you have faced that required more endurance than you thought you had. What did you discover about yourself?',
  },
  {
    symbol: 'ᚦ', name: 'Thurisaz', altSpellings: 'Thorn, Thurs',
    position: 'First Aett · 3 of 8', phonetic: '/θ/ (as in "thorn")',
    historicalMeaning: 'Thorn, or giant (þurs in Old Norse). Associated with the jötnar (giants) of Norse mythology and with the protective, dangerous quality of thorns.',
    modernMeaning: 'Protection, boundaries, directed force, and the power to overcome obstacles. Also interpreted as a warning to pause before acting.',
    shadow: 'Danger, compulsion, aggression, or vulnerability when boundaries are absent.',
    modernMagic: 'Used in contemporary protective work and boundary-setting intentions.',
    keywords: ['Protection', 'Boundaries', 'Force', 'Threshold'],
    reflectionQ: 'Where do you need to set a clearer boundary, and what makes that difficult?',
    journalPrompt: 'Write about a situation where you held a boundary that was hard to maintain. What supported you?',
  },
  {
    symbol: 'ᚨ', name: 'Ansuz', altSpellings: 'As, Os',
    position: 'First Aett · 4 of 8', phonetic: '/a/',
    historicalMeaning: 'A god (áss in Old Norse), associated with Odin in the Norse tradition. The runic poems connect it with wisdom, speech, and divine communication.',
    modernMeaning: 'Communication, wisdom, inspiration, and the power of words. Often interpreted as a prompt to pay attention to messages, signs, or your own inner voice.',
    shadow: 'Deception, miscommunication, blocked inspiration, or words used harmfully.',
    modernMagic: 'Associated in contemporary practice with communication, writing, and seeking wisdom.',
    keywords: ['Communication', 'Wisdom', 'Inspiration', 'Voice'],
    reflectionQ: 'What message have you been receiving but not fully listening to?',
    journalPrompt: 'Write freely for five minutes about something you have been wanting to say but have held back. What is stopping you?',
  },
  {
    symbol: 'ᚱ', name: 'Raidho', altSpellings: 'Rad, Reid',
    position: 'First Aett · 5 of 8', phonetic: '/r/',
    historicalMeaning: 'Riding, journey, or the wheel. The runic poems associate it with travel and the rhythm of movement.',
    modernMeaning: 'Journey, movement, right action, and finding your path. Often interpreted as a prompt to reflect on direction and the quality of your movement through life.',
    shadow: 'Disruption, crisis, being off your true path, or movement without purpose.',
    modernMagic: 'Used in contemporary practice for travel protection and guidance on direction.',
    keywords: ['Journey', 'Direction', 'Rhythm', 'Right action'],
    reflectionQ: 'Are you moving toward something meaningful, or moving to avoid something?',
    journalPrompt: 'Describe where you are in a journey that matters to you — not necessarily physical. What is the next step?',
  },
  {
    symbol: 'ᚲ', name: 'Kenaz', altSpellings: 'Kaunan, Ken, Cen',
    position: 'First Aett · 6 of 8', phonetic: '/k/',
    historicalMeaning: 'Torch or ulcer (the runic poems differ). The torch interpretation connects it with light, knowledge, and craft; the ulcer interpretation with pain and transformation.',
    modernMeaning: 'Creative fire, knowledge, illumination, and the transformative power of inner light. Often interpreted as a call to engage with your creative or intellectual gifts.',
    shadow: 'Loss of direction, false hope, creative blocks, or knowledge used destructively.',
    modernMagic: 'Associated in contemporary practice with creativity, learning, and illumination work.',
    keywords: ['Creativity', 'Knowledge', 'Illumination', 'Craft'],
    reflectionQ: 'What creative or intellectual fire is waiting to be lit in your life?',
    journalPrompt: 'Describe a skill or area of knowledge you have been wanting to develop. What one small step could you take this week?',
  },
  {
    symbol: 'ᚷ', name: 'Gebo', altSpellings: 'Gyfu, Gifu',
    position: 'First Aett · 7 of 8', phonetic: '/g/',
    historicalMeaning: 'Gift or generosity. The runic poems associate it with honor, the obligations of gift exchange, and the social bonds created by giving and receiving.',
    modernMeaning: 'Gifts, partnerships, balance, and the sacred exchange of giving and receiving. Often interpreted as a prompt to reflect on reciprocity in your relationships.',
    shadow: 'Imbalance in giving and receiving, obligation, or gifts given with strings attached.',
    modernMagic: 'Associated in contemporary practice with partnership work and balanced exchange.',
    keywords: ['Gift', 'Partnership', 'Balance', 'Reciprocity'],
    reflectionQ: 'Where in your life is the balance of giving and receiving out of alignment?',
    journalPrompt: 'Reflect on a relationship where you feel the exchange is unequal. What would a more balanced dynamic look like?',
    noReversed: true,
  },
  {
    symbol: 'ᚹ', name: 'Wunjo', altSpellings: 'Wynn, Wyn',
    position: 'First Aett · 8 of 8', phonetic: '/w/',
    historicalMeaning: 'Joy, pleasure, or kinship. The runic poems associate it with happiness, belonging, and the satisfaction of being in harmony with one\'s community.',
    modernMeaning: 'Joy, harmony, fulfillment, and the deep satisfaction of being in alignment with yourself and others. Often interpreted as a sign of wishes coming to fruition.',
    shadow: 'Sorrow, alienation, delayed success, or joy that comes at others\' expense.',
    modernMagic: 'Associated in contemporary practice with joy work, harmony intentions, and community.',
    keywords: ['Joy', 'Harmony', 'Fulfillment', 'Belonging'],
    reflectionQ: 'When did you last feel genuinely at ease and in harmony? What made that possible?',
    journalPrompt: 'Describe a moment of simple, uncomplicated joy from your recent life. What conditions supported it?',
  },
];

export const SECOND_AETT: RuneData[] = [
  {
    symbol: 'ᚺ', name: 'Hagalaz', altSpellings: 'Hagall, Haegl',
    position: 'Second Aett · 1 of 8', phonetic: '/h/',
    historicalMeaning: 'Hail. The runic poems describe hail as a cold grain that melts into water — a force of disruption that also nourishes.',
    modernMeaning: 'Sudden change, disruption, and the clearing of what no longer serves. Often interpreted as a reminder that transformation sometimes arrives uninvited.',
    shadow: 'Unavoidable disruption, loss, or forces beyond your control.',
    modernMagic: 'Associated in contemporary practice with clearing and transformation work.',
    keywords: ['Change', 'Disruption', 'Transformation', 'Release'],
    reflectionQ: 'What disruption in your life might be clearing space for something new?',
    journalPrompt: 'Describe something that was disrupted or lost that, in hindsight, made room for growth. What did you learn?',
    noReversed: true,
  },
  {
    symbol: 'ᚾ', name: 'Nauthiz', altSpellings: 'Naudiz, Nyd',
    position: 'Second Aett · 2 of 8', phonetic: '/n/',
    historicalMeaning: 'Need or necessity. The runic poems describe it as grief and constraint, but also as the source of strength that comes from enduring hardship.',
    modernMeaning: 'Constraint, necessity, and the lessons found in hardship. Often interpreted as a prompt to examine what you truly need versus what you merely want.',
    shadow: 'Being trapped by your own needs, deprivation, or resistance to necessary change.',
    modernMagic: 'Associated in contemporary practice with identifying needs and working through constraint.',
    keywords: ['Need', 'Constraint', 'Endurance', 'Necessity'],
    reflectionQ: 'What do you genuinely need right now that you have been denying yourself?',
    journalPrompt: 'Identify one constraint in your life. Write about what it is teaching you and what it might be asking you to release.',
  },
  {
    symbol: 'ᛁ', name: 'Isa', altSpellings: 'Is, Iss',
    position: 'Second Aett · 3 of 8', phonetic: '/i/',
    historicalMeaning: 'Ice. The runic poems describe it as cold, slippery, and beautiful — a force that halts movement and demands stillness.',
    modernMeaning: 'Stillness, pause, introspection, and the wisdom of waiting. Often interpreted as a call to stop, look inward, and allow clarity to emerge.',
    shadow: 'Stagnation, isolation, or being frozen in place by fear or indecision.',
    modernMagic: 'Associated in contemporary practice with stillness work and clarity meditation.',
    keywords: ['Stillness', 'Pause', 'Clarity', 'Introspection'],
    reflectionQ: 'What would become clear if you allowed yourself to be completely still?',
    journalPrompt: 'Describe what happens in your mind and body when you stop moving and sit in silence. What arises?',
    noReversed: true,
  },
  {
    symbol: 'ᛃ', name: 'Jera', altSpellings: 'Ger, Ar',
    position: 'Second Aett · 4 of 8', phonetic: '/j/ (as in "year")',
    historicalMeaning: 'Year or harvest. The runic poems describe it as the reward of patient effort — the cycle of seasons and the fruits of labor.',
    modernMeaning: 'Natural cycles, the rewards of patient effort, and trust in the process. Often interpreted as a reminder that things unfold in their own time.',
    shadow: 'Impatience, forcing outcomes before their time, or failing to recognize what has already been harvested.',
    modernMagic: 'Associated in contemporary practice with harvest intentions and cyclical work.',
    keywords: ['Harvest', 'Cycles', 'Patience', 'Reward'],
    reflectionQ: 'What have you been tending that is ready to be acknowledged or harvested?',
    journalPrompt: 'Reflect on something you have worked toward patiently. What has grown, even if it is not yet fully visible?',
    noReversed: true,
  },
  {
    symbol: 'ᛇ', name: 'Eihwaz', altSpellings: 'Eoh, Ihwaz',
    position: 'Second Aett · 5 of 8', phonetic: '/eo/ or /æ/ (reconstructed)',
    historicalMeaning: 'Yew tree. The yew is associated with longevity, death, and rebirth across many northern European traditions. Its wood was used for bows and its berries are poisonous.',
    modernMeaning: 'Endurance, resilience, transformation, and the ability to navigate between states of being. Often interpreted as a symbol of deep roots and long vision.',
    shadow: 'Confusion, instability, or difficulty navigating a major transition.',
    modernMagic: 'Associated in contemporary practice with protection, endurance, and ancestral connection.',
    keywords: ['Endurance', 'Resilience', 'Transformation', 'Depth'],
    reflectionQ: 'What deep roots are supporting you through a current challenge?',
    journalPrompt: 'Describe a transformation you are in the middle of. What is the hardest part, and what is sustaining you?',
  },
  {
    symbol: 'ᛈ', name: 'Perthro', altSpellings: 'Peorth, Perth',
    position: 'Second Aett · 6 of 8', phonetic: '/p/',
    historicalMeaning: 'The historical meaning of Perthro is genuinely uncertain — it is one of the most debated runes among scholars. Possible interpretations include a dice cup, a fruit tree, or a gaming piece.',
    modernMeaning: 'Mystery, fate, hidden forces, and the unknown. Often interpreted as an invitation to sit with uncertainty and trust what cannot yet be seen.',
    shadow: 'Stagnation, addiction, or hidden forces working against you.',
    modernMagic: 'Associated in contemporary practice with divination, mystery, and working with the unknown.',
    keywords: ['Mystery', 'Fate', 'The unknown', 'Hidden forces'],
    reflectionQ: 'What are you trying to control that might be asking you to simply trust?',
    journalPrompt: 'Write about something in your life that remains genuinely uncertain. How do you relate to not knowing?',
  },
  {
    symbol: 'ᛉ', name: 'Algiz', altSpellings: 'Elhaz, Eolh',
    position: 'Second Aett · 7 of 8', phonetic: '/z/ or /R/ (reconstructed)',
    historicalMeaning: 'Possibly elk-sedge (a sharp-edged marsh grass) or elk. The runic poems describe it as dangerous to grasp — protective through its very nature.',
    modernMeaning: 'Protection, higher connection, sanctuary, and instinct. Often interpreted as a call to trust your protective instincts and your connection to something larger than yourself.',
    shadow: 'Vulnerability, hidden danger, or loss of protection through ignoring instinct.',
    modernMagic: 'Widely used in contemporary protective work and spiritual shielding.',
    keywords: ['Protection', 'Sanctuary', 'Instinct', 'Higher connection'],
    reflectionQ: 'What is your intuition protecting you from right now?',
    journalPrompt: 'Describe a time when you trusted your instincts and it served you well. What did that feel like?',
  },
  {
    symbol: 'ᛊ', name: 'Sowilo', altSpellings: 'Sigel, Sol',
    position: 'Second Aett · 8 of 8', phonetic: '/s/',
    historicalMeaning: 'Sun. The runic poems celebrate the sun as a guide for seafarers and a source of life and hope.',
    modernMeaning: 'Success, vitality, wholeness, and the illuminating power of clarity. Often interpreted as a sign of alignment and forward momentum.',
    shadow: 'Overconfidence, burnout from relentless striving, or clarity that reveals uncomfortable truths.',
    modernMagic: 'Associated in contemporary practice with success work, vitality, and solar energy.',
    keywords: ['Success', 'Vitality', 'Clarity', 'Wholeness'],
    reflectionQ: 'Where in your life do you feel most fully alive and in your power?',
    journalPrompt: 'Describe a recent success, however small. What did you do to make it possible?',
    noReversed: true,
  },
];

export const THIRD_AETT: RuneData[] = [
  {
    symbol: 'ᛏ', name: 'Tiwaz', altSpellings: 'Tyr, Tir',
    position: 'Third Aett · 1 of 8', phonetic: '/t/',
    historicalMeaning: 'Tyr, the Norse god of justice and law. The myth of Tyr sacrificing his hand to bind the wolf Fenrir is associated with this rune — justice achieved through sacrifice.',
    modernMeaning: 'Justice, courage, sacrifice, and the willingness to stand for what is right even at personal cost. Often interpreted as a call to act with integrity.',
    shadow: 'Injustice, defeat, loss of faith in your cause, or sacrifice that is not truly chosen.',
    modernMagic: 'Associated in contemporary practice with justice work, courage, and legal matters.',
    keywords: ['Justice', 'Courage', 'Sacrifice', 'Integrity'],
    reflectionQ: 'Where are you being called to act with integrity, even when it is costly?',
    journalPrompt: 'Describe a situation where you chose what was right over what was easy. What did that cost you, and what did it give you?',
  },
  {
    symbol: 'ᛒ', name: 'Berkano', altSpellings: 'Beorc, Bjarkan',
    position: 'Third Aett · 2 of 8', phonetic: '/b/',
    historicalMeaning: 'Birch tree or birch twig. The runic poems associate it with new growth, the birch\'s early leafing in spring, and nurturing energy.',
    modernMeaning: 'New beginnings, growth, nurturing, and the gentle energy that supports what is just emerging. Often interpreted as a call to tend something new with care.',
    shadow: 'Stagnation, family troubles, blocked growth, or nurturing that becomes smothering.',
    modernMagic: 'Associated in contemporary practice with new beginnings, fertility, and nurturing work.',
    keywords: ['New beginnings', 'Growth', 'Nurturing', 'Emergence'],
    reflectionQ: 'What new beginning in your life needs gentle tending rather than forcing?',
    journalPrompt: 'Describe something new that is just beginning to emerge in your life. What does it need from you to grow?',
  },
  {
    symbol: 'ᛖ', name: 'Ehwaz', altSpellings: 'Eoh, Eh',
    position: 'Third Aett · 3 of 8', phonetic: '/e/',
    historicalMeaning: 'Horse. The horse was central to Germanic culture — a symbol of status, travel, and the bond between rider and animal.',
    modernMeaning: 'Partnership, trust, cooperation, and moving forward together. Often interpreted as a call to reflect on the quality of your collaborations and the trust within them.',
    shadow: 'Restlessness, betrayal, or movement in the wrong direction through misaligned partnership.',
    modernMagic: 'Associated in contemporary practice with partnership work and travel.',
    keywords: ['Partnership', 'Trust', 'Cooperation', 'Progress'],
    reflectionQ: 'Where in your life do you need to trust a partner or collaborator more fully?',
    journalPrompt: 'Describe a partnership — personal or professional — that is working well. What makes it function?',
  },
  {
    symbol: 'ᛗ', name: 'Mannaz', altSpellings: 'Man, Madr',
    position: 'Third Aett · 4 of 8', phonetic: '/m/',
    historicalMeaning: 'Human being or humanity. The runic poems reflect on the transience of human life and the importance of community and kinship.',
    modernMeaning: 'Self-awareness, humanity, community, and our shared nature. Often interpreted as a call to reflect on your place within the larger human story.',
    shadow: 'Isolation, self-deception, conflict with others, or losing yourself in the collective.',
    modernMagic: 'Associated in contemporary practice with self-knowledge and community work.',
    keywords: ['Self', 'Humanity', 'Community', 'Awareness'],
    reflectionQ: 'How do you balance your individual needs with your responsibilities to others?',
    journalPrompt: 'Reflect on your place in a community that matters to you. What do you contribute, and what do you receive?',
  },
  {
    symbol: 'ᛚ', name: 'Laguz', altSpellings: 'Lagu, Laukaz',
    position: 'Third Aett · 5 of 8', phonetic: '/l/',
    historicalMeaning: 'Water, lake, or leek (the runic poems differ). The water interpretation connects it with the sea, flow, and the unconscious depths.',
    modernMeaning: 'Intuition, flow, emotions, and the deep currents that shape our lives beneath the surface. Often interpreted as a call to trust your emotional intelligence.',
    shadow: 'Fear, confusion, being overwhelmed by emotions, or losing yourself in the current.',
    modernMagic: 'Associated in contemporary practice with intuition work, emotional healing, and water magic.',
    keywords: ['Intuition', 'Flow', 'Emotions', 'Depth'],
    reflectionQ: 'What emotional current are you swimming against rather than flowing with?',
    journalPrompt: 'Describe an emotion you have been avoiding. What would it feel like to simply let it flow through you?',
  },
  {
    symbol: 'ᛜ', name: 'Ingwaz', altSpellings: 'Ing, Inguz',
    position: 'Third Aett · 6 of 8', phonetic: '/ŋ/ (as in "sing")',
    historicalMeaning: 'Ing, a name associated with the god Freyr in some traditions. The runic poems describe a hero departing eastward — a figure of fertility and completion.',
    modernMeaning: 'Inner work, gestation, completion, and the gathering of strength before emergence. Often interpreted as a call to honor the work happening beneath the surface.',
    shadow: 'Stagnation, refusing to complete what has been started, or inner work avoided.',
    modernMagic: 'Associated in contemporary practice with inner work, fertility, and completion rituals.',
    keywords: ['Inner work', 'Gestation', 'Completion', 'Potential'],
    reflectionQ: 'What inner work have you been doing that is almost ready to emerge?',
    journalPrompt: 'Describe something you have been quietly developing within yourself. How will you know when it is ready?',
    noReversed: true,
  },
  {
    symbol: 'ᛞ', name: 'Dagaz', altSpellings: 'Daeg, Dag',
    position: 'Third Aett · 7 of 8', phonetic: '/d/',
    historicalMeaning: 'Day or dawn. The runic poems celebrate the day as a gift from the divine — light, hope, and the turning point between darkness and brightness.',
    modernMeaning: 'Breakthrough, awakening, clarity after darkness, and the transformative power of a new beginning. Often interpreted as a sign of a significant turning point.',
    shadow: 'Blinding yourself with false optimism, or a breakthrough that reveals something difficult.',
    modernMagic: 'Associated in contemporary practice with breakthrough work and new beginnings.',
    keywords: ['Breakthrough', 'Awakening', 'Clarity', 'Dawn'],
    reflectionQ: 'What breakthrough have you been approaching that you are almost ready to step through?',
    journalPrompt: 'Describe a moment when darkness gave way to clarity in your life. What made that shift possible?',
    noReversed: true,
  },
  {
    symbol: 'ᛟ', name: 'Othala', altSpellings: 'Odal, Ethel',
    position: 'Third Aett · 8 of 8', phonetic: '/o/',
    historicalMeaning: 'Ancestral estate or inherited land. The runic poems associate it with home, heritage, and the wealth that cannot be sold — the inheritance of kin and place.',
    modernMeaning: 'Heritage, ancestors, home, and the wisdom passed down through lineage. Often interpreted as a call to reflect on what you have inherited — both gifts and wounds.',
    shadow: 'Homelessness, loss of heritage, ancestral trauma, or clinging to the past.',
    modernMagic: 'Associated in contemporary practice with ancestral work and home protection.',
    keywords: ['Heritage', 'Ancestors', 'Home', 'Inheritance'],
    reflectionQ: 'What have you inherited from your ancestors — in gifts, in wounds, or in wisdom?',
    journalPrompt: 'Reflect on something you received from your family or lineage that you are grateful for, and something you are working to transform.',
  },
];

export const ALL_RUNES = [...FIRST_AETT, ...SECOND_AETT, ...THIRD_AETT];

// ─── Spread definitions ────────────────────────────────────────────────────

export type SpreadId = 'daily' | 'path' | 'wisdom';
interface Spread {
  id: SpreadId;
  name: string;
  count: 1 | 3 | 5;
  tagline: string;
  positions: string[];
  description: string;
}

export const SPREADS: Spread[] = [
  {
    id: 'daily', name: 'Daily Guidance', count: 1,
    tagline: 'One rune · One reflection',
    positions: ['Your message for today'],
    description: 'Draw a single rune as a focal point for your day or a specific question.',
  },
  {
    id: 'path', name: 'Path & Clarity', count: 3,
    tagline: 'Three runes · Past, present, future',
    positions: ['What has shaped this', 'Where you are now', 'What is emerging'],
    description: 'Three runes as reflective perspectives on a situation or question.',
  },
  {
    id: 'wisdom', name: 'Deeper Wisdom', count: 5,
    tagline: 'Five runes · A fuller picture',
    positions: ['The situation', 'The challenge', 'Guidance', 'What to act on', 'Potential outcome'],
    description: 'Five runes for a more layered exploration of a complex situation.',
  },
];
