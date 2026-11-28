export type ReactionGif = {
  url: string;
  title: string;
  still?: string;
};

const reactions = [
  ['sparkles', 'Sparkles', 'magic witch sparkle stars witchcraft glitter'],
  ['laugh', 'Laughing', 'lol lmao funny laughter tears happy'],
  ['heart', 'Beating heart', 'red heart love like affection'],
  ['eyes', 'Watching eyes', 'look see curious watching'],
  ['party', 'Party popper', 'celebrate congratulations confetti yay'],
  ['wave', 'Waving hand', 'hello hi goodbye bye welcome'],
  ['applause', 'Applause', 'clap clapping bravo agree'],
  ['love', 'Heart eyes', 'love adore crush happy'],
  ['fire', 'Fire', 'flame lit hot'],
  ['star-struck', 'Star-struck', 'stars wow amazed excited'],
  ['surprised', 'Surprised', 'shock gasp stunned wow'],
  ['thinking', 'Thinking', 'hmm ponder question curious'],
];

export const reactionGifs = reactions.map(([name, title, keywords]) => ({
  url: '/assets/media/reactions/' + name + '.gif',
  still: '/assets/media/reactions/' + name + '.png',
  title, keywords,
}));

export const reactionByUrl = new Map(reactionGifs.map(gif => [gif.url, gif]));
