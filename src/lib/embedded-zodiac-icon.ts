// Standalone SVG images must embed their artwork to display in downloads and image previews.
const pngs = import.meta.glob<string>('../assets/zodiac-icons/*.png', {
  eager: true, query: '?inline', import: 'default',
});

export function embeddedZodiacIcon(sign: string) {
  return pngs[`../assets/zodiac-icons/${sign}.png`];
}
