const signImages = import.meta.glob<string>('../assets/zodiac-icons/*.png', { eager: true, import: 'default' });

export function zodiacIconUrl(sign: string) {
  const name = sign.trim().toLowerCase();
  const filename = name.charAt(0).toUpperCase() + name.slice(1);
  return signImages[`../assets/zodiac-icons/${filename}.png`];
}
