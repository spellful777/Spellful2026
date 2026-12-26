import type { ReactNode } from 'react';

const LINE = '#E6C88F';
const STAR = '#B9A8F0';

/** Each mood is a gold line drawing with one lavender star, centred in a 24px frame. */
const ART: Record<string, ReactNode> = {
  grounded: <g transform="translate(0.213 0.902) scale(0.983)" strokeWidth="1.526"><ellipse cx="12" cy="19" rx="8" ry="2.75"/><ellipse cx="12" cy="13.7" rx="5.75" ry="2.5"/><ellipse cx="12" cy="9" rx="3.5" ry="2.1"/><path d="M12 0.3999999999999999Q12.46 2.64 14.7 3.1Q12.46 3.56 12 5.800000000000001Q11.54 3.56 9.3 3.1Q11.54 2.64 12 0.3999999999999999Z" fill={STAR} stroke={STAR} strokeWidth="0.610"/></g>,
  curious: <g transform="translate(-0.309 0.975) scale(1.027)" strokeWidth="1.461"><path d="M2 13.5Q12 3.5 22 13.5Q12 23.5 2 13.5Z"/><path d="M12 3V5M5.3 5L6.5 6.8M18.7 5L17.5 6.8"/><path d="M12 10.1Q12.58 12.92 15.4 13.5Q12.58 14.08 12 16.9Q11.42 14.08 8.6 13.5Q11.42 12.92 12 10.1Z" fill={STAR} stroke={STAR} strokeWidth="0.584"/></g>,
  restless: <g transform="translate(-1.660 0.895) scale(1.038)" strokeWidth="1.445"><path d="M13.5 13A1.5 1.5 0 0 0 10.5 13A3 3 0 0 0 16.5 13A4.5 4.5 0 0 0 7.5 13A6 6 0 0 0 19.5 13A7.5 7.5 0 0 0 4.5 13A9 9 0 0 0 7 19.5"/><path d="M19.6 1.5Q20.06 3.74 22.3 4.2Q20.06 4.66 19.6 6.9Q19.14 4.66 16.900000000000002 4.2Q19.14 3.74 19.6 1.5Z" fill={STAR} stroke={STAR} strokeWidth="0.578"/></g>,
  grateful: <g transform="translate(-0.387 -0.865) scale(1.034)" strokeWidth="1.450"><path d="M12 20.8C5.5 16 2.8 12.6 2.8 9A4.8 4.8 0 0 1 12 7A4.8 4.8 0 0 1 21.2 9C21.2 12.6 18.5 16 12 20.8Z"/><path d="M12 9.2Q12.58 12.02 15.4 12.6Q12.58 13.18 12 16.0Q11.42 13.18 8.6 12.6Q11.42 12.02 12 9.2Z" fill={STAR} stroke={STAR} strokeWidth="0.580"/></g>,
  hopeful: <g transform="translate(-0.405 -0.328) scale(1.035)" strokeWidth="1.449"><path d="M12 21.5V12M7 21.5H17M12 16.5C7.5 16.5 4.5 14 4 9.5C8.8 9.5 12 12 12 16.5ZM12 13C12 8.8 15 6 20 6C20 10.5 17 13 12 13Z"/><path d="M9.5 1.8999999999999995Q9.96 4.14 12.2 4.6Q9.96 5.06 9.5 7.3Q9.04 5.06 6.8 4.6Q9.04 4.14 9.5 1.8999999999999995Z" fill={STAR} stroke={STAR} strokeWidth="0.580"/></g>,
  tender: <g transform="translate(-1.603 -0.528) scale(1.036)" strokeWidth="1.447"><path d="M6.3 6.5C6.3 11.8 8.3 14 12 14C15.7 14 17.7 11.8 17.7 6.5C15.3 6.5 13.3 7.6 12 9.8C10.7 7.6 8.7 6.5 6.3 6.5Z"/><path d="M8.9 6.8C9.4 4.7 10.6 3.1 12 2.2C13.4 3.1 14.6 4.7 15.1 6.8M12 14V22M12 20.3C8.8 20.3 6.6 18.8 6 16.2C9.3 16.2 12 17.4 12 20.3Z"/><path d="M18 15.3Q18.46 17.54 20.7 18Q18.46 18.46 18 20.7Q17.54 18.46 15.3 18Q17.54 17.54 18 15.3Z" fill={STAR} stroke={STAR} strokeWidth="0.579"/></g>,
  energised: <g transform="translate(-1.992 -0.624) scale(1.053)" strokeWidth="1.424"><path d="M13.5 2.5L5.5 13.5H11L9.5 21.5L18 10H12.5Z"/><path d="M18.8 15.3Q19.26 17.54 21.5 18Q19.26 18.46 18.8 20.7Q18.34 18.46 16.1 18Q18.34 17.54 18.8 15.3Z" fill={STAR} stroke={STAR} strokeWidth="0.570"/></g>,
  reflective: <g transform="translate(0.024 0.573) scale(0.999)" strokeWidth="1.501"><path d="M11 2.3A6 6 0 1 0 17.2 9.8A5.4 5.4 0 0 1 11 2.3Z"/><path d="M3 19.5q2.25-2.2 4.5 0t4.5 0t4.5 0t4.5 0"/><path d="M18 1.8999999999999995Q18.46 4.14 20.7 4.6Q18.46 5.06 18 7.3Q17.54 5.06 15.3 4.6Q17.54 4.14 18 1.8999999999999995Z" fill={STAR} stroke={STAR} strokeWidth="0.601"/></g>,
  playful: <g transform="translate(0.163 1.077) scale(0.987)" strokeWidth="1.519"><path d="M3.5 4.2L8.3 8Q12 7 15.7 8L20.5 4.2V13.2C20.5 18.2 17 21 12 21C7 21 3.5 18.2 3.5 13.2Z"/><path d="M7 13.2q1.3-1.8 2.6 0M14.4 13.2q1.3-1.8 2.6 0M10.2 16.6q.9 1.2 1.8 0q.9 1.2 1.8 0"/><path d="M12 0.6999999999999997Q12.46 2.94 14.7 3.4Q12.46 3.86 12 6.1Q11.54 3.86 9.3 3.4Q11.54 2.94 12 0.6999999999999997Z" fill={STAR} stroke={STAR} strokeWidth="0.608"/></g>,
  weary: <g transform="translate(0.161 -0.307) scale(0.987)" strokeWidth="1.520"><path d="M2 10Q12 22 22 10M12 16V20.5M7.5 14.9L5.5 18.6M16.5 14.9L18.5 18.6M3.6 11.7L1.6 14.3M20.4 11.7L22.4 14.3"/><path d="M12 4.0Q12.58 6.82 15.4 7.4Q12.58 7.98 12 10.8Q11.42 7.98 8.6 7.4Q11.42 6.82 12 4.0Z" fill={STAR} stroke={STAR} strokeWidth="0.608"/></g>,
};

export default function MoodIcon({ mood, className }: { mood: string; className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke={LINE} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
    className={className} aria-hidden="true">{ART[mood]}</svg>;
}
