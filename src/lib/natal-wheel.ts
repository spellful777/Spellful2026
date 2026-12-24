import type { SparkReading } from './spark-reading';
import { embeddedZodiacIcon } from './embedded-zodiac-icon';
import { ZODIAC_SIGNS } from './zodiac-data';

export function natalWheelSvg(chart: Extract<SparkReading, { type: 'natal' }>) {
  const point = (angle: number, radius: number) => {
    const radians = (angle - (chart.ascendant ?? 0) + 90) * Math.PI / 180;
    return [180 + Math.cos(radians) * radius, 180 + Math.sin(radians) * radius].map(n => n.toFixed(2));
  };
  const line = (value: number, outer: number, inner: number, color: string) => {
    const [x1, y1] = point(value, outer), [x2, y2] = point(value, inner);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}"/>`;
  };
  const text = (value: number, r: number, glyph: string, fill: string) => {
    const [x, y] = point(value, r);
    return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" fill="${fill}">${glyph}</text>`;
  };
  const rings = [151, 122, 98, 48].map(radius => `<circle cx="180" cy="180" r="${radius}" fill="none" stroke="#6e5983"/>`).join('');
  const signs = ZODIAC_SIGNS.map(({ name }, i) => {
    const [x, y] = point(i * 30 + 15, 137);
    return line(i * 30, 151, 122, '#6e5983') +
      `<image href="${embeddedZodiacIcon(name)}" x="${Number(x) - 11}" y="${Number(y) - 11}" width="22" height="22"><title>${name}</title></image>`;
  }).join('');
  const houses = (chart.houses ?? []).map(angle => line(angle, 122, 48, '#6e5983')).join('');
  const planets = chart.planets.map((angle, i) => text(angle, 57 + (i % 4) * 13, Array.from('☉☽☿♀♂♃♄♅♆♇')[i], '#f5d184')).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 360 360" font-size="17" font-family="serif"><rect width="360" height="360" rx="24" fill="#1c1329"/>' +
    rings + signs + houses + planets + '</svg>';
}
