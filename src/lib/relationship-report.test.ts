import { describe, expect, it } from 'vitest';
import { birthInstants } from './birth-place';
import { parseSparkReading } from './spark-reading';
import { comparisonWheelSvg } from './comparison-wheel';
import { buildRelationshipReport, type Birth } from './relationship-report';

const phoenix: Birth = { name:'Avery', date:'2000-01-01', time:'05:00',
  place:{label:'Phoenix', latitude:33.44838, longitude:-112.07404, zone:'America/Phoenix'}, instant:new Date('2000-01-01T12:00:00Z') };
const london: Birth = { name:'Ellis',date:'1992-11-15',time:'17:45',
  place:{label:'London',latitude:51.51,longitude:-0.13,zone:'Europe/London'},instant:new Date('1992-11-15T17:45:00Z') };

describe('Birth clock conversion', () => {
  it('applies fractional offsets and historical summer time at the selected place', () => {
    expect(birthInstants('1990-07-14','00:15','Asia/Kathmandu')[0].toISOString()).toBe('1990-07-13T18:30:00.000Z');
    expect(birthInstants('1990-07-14','08:00','America/New_York')[0].getUTCHours()).toBe(12);
    expect(birthInstants('1990-01-14','08:00','America/New_York')[0].getUTCHours()).toBe(13);
  });
  it('rejects skipped dates and exposes both occurrences of a repeated hour', () => {
    expect(birthInstants('2023-03-12','02:30','America/New_York')).toEqual([]);
    expect(birthInstants('2023-02-30','12:00','UTC')).toEqual([]);
    expect(birthInstants('2023-11-05','01:30','America/New_York').map(d=>d.toISOString().slice(11,16))).toEqual(['05:30','06:30']);
  });
});
describe('Two-chart reports', () => {
  it('uses geocentric J2000 positions and recalculates the rising sign at a different birthplace', () => {
    const r = buildRelationshipReport(phoenix,london,'romantic');
    expect(r.wheel.inner).toEqual([280.4,223.3,271.9,241.6,328,25.3,40.4,314.8,303.2,251.5,245.4]);
    const moved = buildRelationshipReport({...phoenix,place:london.place},london,'romantic');
    expect(moved.wheel.inner.slice(0,10)).toEqual(r.wheel.inner.slice(0,10));
    expect(moved.wheel.inner[10]).not.toBe(r.wheel.inner[10]);
    expect(moved.sections[7].entries).not.toEqual(r.sections[7].entries);
  });
  it('selects the eastern intersection inside both polar circles', () => {
    // Independent Swiss Ephemeris equal-house reference values at J2000.
    for (const [latitude, longitude, expected] of [[75,0,342.7],[-75,122,220.5]]) {
      const relocated = {...phoenix,place:{...phoenix.place,latitude,longitude}};
      expect(buildRelationshipReport(relocated,london,'friendship').wheel.inner[10]).toBe(expected);
    }
  });
  it('renders different themes for friendship and keeps the physical charts and reciprocal overlays consistent', () => {
    const romantic = buildRelationshipReport(phoenix,london,'romantic');
    const friends = buildRelationshipReport(phoenix,london,'friendship');
    expect(friends.sections.slice(0,6).map(s=>s.title)).not.toEqual(romantic.sections.slice(0,6).map(s=>s.title));
    expect(JSON.stringify(friends.sections)).not.toMatch(/sexual|soulmate|falling in love/i);
    const reverse = buildRelationshipReport(london,phoenix,'friendship');
    expect(reverse.wheel.inner).toEqual(friends.wheel.outer);
    expect(reverse.sections[6]).toEqual(friends.sections[7]);
    expect(reverse.sections[8]).toEqual(friends.sections[8]);
  });
  it('persists only the shared wheel and rejects extra private fields on the server parser', () => {
    const report = buildRelationshipReport(phoenix,london,'friendship');
    expect(parseSparkReading(JSON.parse(JSON.stringify(report.wheel)))).toEqual(report.wheel);
    expect(parseSparkReading({...report.wheel,birthplace:'London'})).toBeNull();
    expect(parseSparkReading({...report.wheel,inner:[500]})).toBeNull();
    expect(JSON.stringify(report.wheel)+comparisonWheelSvg(report.wheel)).not.toMatch(/Avery|Ellis|London|Phoenix|17:45|2000-01/);
    expect(report.birthLines.join(' ')).toContain('America/Phoenix');
  });
});
