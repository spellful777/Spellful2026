const signIcons = import.meta.glob<string>('../assets/zodiac-icons/*.png', { eager: true, import: 'default' });

export default function ZodiacIcon({ sign, size }: { sign: string; size: number }) {
  const src = signIcons[`../assets/zodiac-icons/${sign}.png`];
  if (!src) return null;
  return <img src={src} alt="" width={size} height={size} className="mx-auto block shrink-0 object-contain" />;
}
