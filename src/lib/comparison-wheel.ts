// Longitudes are supplied in Sun–Pluto order followed by the Ascendant.
// The same drawing is used in the report, the PDF and the Coven attachment.
export type ConnectionMode = 'romantic' | 'friendship';
export interface WheelReading {
  type: 'synastry';
  mode: ConnectionMode;
  inner: number[];
  outer: number[];
}
const glyphs = ['Su','Mo','Me','Ve','Ma','Ju','Sa','Ur','Ne','Pl','As'];
const signs = ['Ar','Ta','Ge','Cn','Le','Vi','Li','Sc','Sg','Cp','Aq','Pi'];
const mod = (n: number) => ((n % 360) + 360) % 360;

function labelAngles(values: number[], gap: number) {
  const sorted = values.map((angle, index) => ({angle, index})).sort((a,b) => a.angle - b.angle);
  // Unroll at the largest empty arc, then separate adjacent labels across 0° as well.
  let start = 0, largest = -1;
  sorted.forEach((p,i) => {
    const next = (i + 1) % sorted.length;
    const space = mod(sorted[next].angle - p.angle);
    if (space > largest) { largest = space; start = next; }
  });
  const order = [...sorted.slice(start), ...sorted.slice(0,start)];
  let last = -Infinity;
  const angles: number[] = [];
  for (const p of order) {
    const value = order[0].angle + mod(p.angle - order[0].angle);
    last = Math.max(value, last + gap);
    angles[p.index] = last;
  }
  return angles;
}

export function comparisonWheelSvg(reading: WheelReading) {
  const origin = reading.inner[10];
  const point = (lon:number, r:number) => {
    const a = (180 - lon + origin) * Math.PI / 180;
    return [(180 + r * Math.cos(a)).toFixed(2), (180 + r * Math.sin(a)).toFixed(2)];
  };
  const line = (a:number, r1:number, b:number, r2:number, color:string, width=1) => {
    const [x1,y1] = point(a,r1), [x2,y2] = point(b,r2);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"/>`;
  };
  const label = (a:number,r:number,t:string,c:string,size:number) => {
    const [x,y] = point(a,r);
    return `<text x="${x}" y="${y}" fill="${c}" font-size="${size}" text-anchor="middle" dominant-baseline="central">${t}</text>`;
  };
  const rings = [171,147,118,84,62].map(r => `<circle cx="180" cy="180" r="${r}" fill="none" stroke="#645370"/>`).join('');
  const zodiac = signs.map((s,i) => line(i*30,147,i*30,171,'#756281') + label(i*30+15,159,s,'#f5e5c9',12)).join('');
  const planets = (values:number[], radius:number, color:string) => {
    const angles = labelAngles(values, radius < 110 ? 14 : 10);
    return values.map((v,i) => line(v,radius-11,angles[i],radius-5,color) + label(angles[i],radius+2,glyphs[i],color,11)).join('');
  };
  const contacts = reading.inner.flatMap((a,i) => reading.outer.map((b,j) => {
    const separation = Math.min(mod(a-b), mod(b-a));
    const orb = Math.min(...[0,60,90,120,180].map(angle => Math.abs(separation-angle)));
    return {a,b,orb,personal:i<5 || j<5};
  })).filter(c => c.personal && c.orb <= 3).sort((a,b) => a.orb-b.orb).slice(0,8);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 360 360" font-family="Arial, sans-serif"><rect width="360" height="360" rx="18" fill="#1d172c"/>'
    + rings + zodiac + contacts.map(c => line(c.a,61,c.b,61,'#95778f',1.2)).join('')
    + planets(reading.inner,97,'#f3d185') + planets(reading.outer,131,'#ddc9ff') + '</svg>';
}
