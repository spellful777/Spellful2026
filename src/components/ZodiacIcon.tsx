import { zodiacIconUrl } from '@/lib/zodiac-icon';

export default function ZodiacIcon({ sign, size, className = 'mx-auto block' }: {
  sign: string;
  size: number;
  className?: string;
}) {
  const src = zodiacIconUrl(sign);
  return src ? <img src={src} alt="" width={size} height={size} className={`shrink-0 object-contain ${className}`} /> : null;
}
