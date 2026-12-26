import type { ReactNode } from 'react';
import HerbIcon from './HerbIcon';

const LINE = '#E6C88F';
const ACCENT = '#B9A8F0';

/** Spell library intentions and craft topics, drawn to match HerbIcon and centred in the same 48px frame. */
const ART: Record<string, ReactNode> = {
  'self-love': <g transform="translate(-2.66 -1.08) scale(1.037)" strokeWidth="1.928"><path d="M12.6 13C12.6 23.6 16.6 28 24 28C31.4 28 35.4 23.6 35.4 13C30.6 13 26.6 15.2 24 19.6C21.4 15.2 17.4 13 12.6 13Z" fill={LINE} fillOpacity=".16"/><path d="M17.8 13.6C18.8 9.4 21.2 6.2 24 4.4C26.8 6.2 29.2 9.4 30.2 13.6"/><path d="M24 28V44M24 40.6C17.6 40.6 13.2 37.6 12 32.4C18.6 32.4 24 34.8 24 40.6Z" stroke={ACCENT}/><path d="M35.5 31.5Q36.30 35.70 40.5 36.5Q36.30 37.30 35.5 41.5Q34.70 37.30 30.5 36.5Q34.70 35.70 35.5 31.5Z" fill={LINE} stroke="none"/></g>,
  abundance: <g transform="translate(-1.14 -1.06) scale(1.048)" strokeWidth="1.909"><path d="M13.4 19C4.8 25.4 7.6 40.5 24 40.5C40.4 40.5 43.2 25.4 34.6 19Z" fill={LINE} fillOpacity=".16"/><path d="M10 19H38M14.8 39L13.2 43.5M33.2 39L34.8 43.5"/><path d="M9.5 29.5C15 32.5 33 32.5 38.5 29.5" stroke={ACCENT}/><circle cx="12.5" cy="11.5" r="2" stroke={ACCENT}/><circle cx="35.5" cy="8.5" r="2" stroke={ACCENT}/><path d="M24 3.3Q24.99 8.51 30.2 9.5Q24.99 10.49 24 15.7Q23.01 10.49 17.8 9.5Q23.01 8.51 24 3.3Z" fill={LINE} stroke="none"/></g>,
  peace: <g transform="translate(3.29 3.52) scale(0.865)" strokeWidth="2.312"><path d="M24 13C17.6 19 16.4 27.4 24 38C31.6 27.4 30.4 19 24 13Z" fill={LINE} fillOpacity=".16"/><path d="M17.8 21C14.4 19 11.4 18.4 9.2 18.6C8.8 28.4 14 36 24 38C34 36 39.2 28.4 38.8 18.6C36.6 18.4 33.6 19 30.2 21"/><path d="M9.6 26C7 26 4.8 26.6 3.2 27.6C7.2 37 15.2 40.4 24 38C32.8 40.4 40.8 37 44.8 27.6C43.2 26.6 41 26 38.4 26"/><path d="M11 44C17 45.6 31 45.6 37 44" stroke={ACCENT}/><path d="M24 1Q24.80 5.20 29 6Q24.80 6.80 24 11Q23.20 6.80 19 6Q23.20 5.20 24 1Z" fill={LINE} stroke="none"/></g>,
  'moon-magic': <g transform="translate(1.09 0.83) scale(0.957)" strokeWidth="2.091"><path d="M20 4A15.5 15.5 0 1 0 38.8 23.5A13.2 13.2 0 0 1 20 4Z" fill={LINE} fillOpacity=".16"/><path d="M6 42.5q4.5-4 9 0t9 0t9 0t9 0" stroke={ACCENT}/><path d="M33 5Q33.96 10.04 39 11Q33.96 11.96 33 17Q32.04 11.96 27 11Q32.04 10.04 33 5Z" fill={LINE} stroke="none"/></g>,
  'new-beginnings': <g transform="translate(1.61 0.83) scale(0.934)" strokeWidth="2.141"><path d="M12 33A12 12 0 0 1 36 33Z" fill={LINE} fillOpacity=".16"/><path d="M4 33H12M36 33H44M19.5 33L13.5 44M28.5 33L34.5 44"/><path d="M11.6 20.6L7.6 16.6M36.4 20.6L40.4 16.6M24 38V40.5M24 43.5V44" stroke={ACCENT}/><path d="M24 4.5Q24.88 9.12 29.5 10Q24.88 10.88 24 15.5Q23.12 10.88 18.5 10Q23.12 9.12 24 4.5Z" fill={LINE} stroke="none"/></g>,
  history: <g transform="translate(0.29 0.53) scale(0.969)" strokeWidth="2.065"><path d="M10.5 5.5H32A5 5 0 0 1 37 10.5V35.5H25.5V38A5 5 0 0 1 15.5 38V10.5A5 5 0 0 0 10.5 5.5Z" fill={LINE} fillOpacity=".16" stroke="none"/><path d="M5.5 14H15.5V10.5A5 5 0 0 0 5.5 10.5ZM10.5 5.5H32A5 5 0 0 1 37 10.5V35.5M15.5 14V38A5 5 0 0 0 20.5 43H38.5A5 5 0 0 0 43.5 38V35.5H25.5V38A5 5 0 0 1 20.5 43"/><path d="M21 25.5H31.5M21 30.2H28" stroke={ACCENT}/><path d="M26.3 11Q27.10 15.20 31.3 16Q27.10 16.80 26.3 21Q25.50 16.80 21.3 16Q25.50 15.20 26.3 11Z" fill={LINE} stroke="none"/></g>,
  ethics: <g transform="translate(2.41 3.44) scale(0.901)" strokeWidth="2.221"><path d="M24 13V42M15 42H33M8.5 16.5C14 17.5 19 16 24 14.5C29 16 34 17.5 39.5 16.5"/><path d="M8.5 16.5L3.5 29M8.5 16.5L13.5 29M39.5 16.5L34.5 29M39.5 16.5L44.5 29" stroke={ACCENT}/><path d="M2.5 29H14.5A6 6 0 0 1 2.5 29ZM33.5 29H45.5A6 6 0 0 1 33.5 29Z" fill={LINE} fillOpacity=".16"/><path d="M24 2.5Q24.80 6.70 29 7.5Q24.80 8.30 24 12.5Q23.20 8.30 19 7.5Q23.20 6.70 24 2.5Z" fill={LINE} stroke="none"/></g>,
  safety: <g transform="translate(0.62 1.18) scale(0.975)" strokeWidth="2.051"><path d="M24.8 2.4C25.2 10.4 37.4 15.2 37.4 26.4A13.4 13.4 0 0 1 10.6 26.4C10.6 21 13 17.2 16 14.4C16.6 17.4 18 19.4 20 20.2C19 13.2 20.6 6.8 24.8 2.4Z" fill={LINE} fillOpacity=".16"/><path d="M8 36.5C10 41.5 16 44.5 24 44.5S38 41.5 40 36.5" stroke={ACCENT}/><path d="M24 22.4Q24.90 27.10 29.6 28Q24.90 28.90 24 33.6Q23.10 28.90 18.4 28Q23.10 27.10 24 22.4Z" fill={LINE} stroke="none"/></g>,
};

/** Names without their own drawing, such as protection, use the herb library's. */
export default function SpellIcon({ name, className }: { name: string; className?: string }) {
  if (!ART[name]) return <HerbIcon name={name} className={className} />;
  return <svg viewBox="0 0 48 48" fill="none" stroke={LINE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    className={className} aria-hidden="true">{ART[name]}</svg>;
}
