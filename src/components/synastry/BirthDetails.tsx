import { useEffect, useState } from 'react';
import { birthInstants, findBirthPlaces, type BirthPlace } from '@/lib/birth-place';
import type { Birth } from '@/lib/relationship-report';

export interface BirthFields {
  name: string; date: string; time: string; query: string; place: BirthPlace | null; fold: string;
  manual: boolean; latitude: string; longitude: string; zone: string;
}
export const emptyBirth: BirthFields = {
  name:'', date:'', time:'', query:'', place:null, fold:'', manual:false, latitude:'', longitude:'', zone:'',
};
function manualPlace(f: BirthFields): BirthPlace | null {
  if (!f.latitude.trim() || !f.longitude.trim() || !f.zone.trim()) return null;
  const latitude = Number(f.latitude), longitude = Number(f.longitude);
  if (!Number.isFinite(latitude) || Math.abs(latitude)>=90 || !Number.isFinite(longitude) || Math.abs(longitude)>180) return null;
  return {label:f.query.trim() || `${latitude}°, ${longitude}°`,latitude,longitude,zone:f.zone.trim()};
}
function resolve(f: BirthFields) {
  const place = f.manual ? manualPlace(f) : f.place;
  if (!place) throw Error(f.manual ? 'Enter coordinates and a regional time zone.' : 'Choose a birthplace from the city results.');
  let instants: Date[];
  try { instants = birthInstants(f.date,f.time,place.zone); }
  catch { throw Error('Enter a regional time zone such as America/Phoenix.'); }
  return {place,instants};
}
export function readBirth(f: BirthFields): Birth {
  const {place,instants} = resolve(f);
  if (!instants.length) throw Error('Check the birth date and local time. This clock time may have been skipped when clocks changed.');
  if (instants.length>1 && !f.fold) throw Error('Choose which occurrence of the repeated birth time to use.');
  const instant = instants[f.fold === 'later' ? instants.length-1 : 0];
  if (instant.getTime() > Date.now()) throw Error('Enter a birth time in the past.');
  return {name:f.name, date:f.date,time:f.time,place,instant};
}
export default function BirthDetails({form, change, person}: {form:BirthFields; change:(next:BirthFields)=>void; person:string}) {
  const [results,setResults] = useState<BirthPlace[]>([]);
  const [status,setStatus] = useState('');
  const update = (patch:Partial<BirthFields>) => change({...form, fold:'', ...patch});
  const q = form.query.trim();
  useEffect(() => {
    let current = true;
    setResults([]); setStatus('');
    if (form.manual || form.place || q.length<2) return;
    const timer = window.setTimeout(() => {
      setStatus('Looking up cities…');
      findBirthPlaces(q).then(rows => {
        if (current) { setResults(rows); setStatus(rows.length ? '' : 'No city found. Try a nearby city or enter coordinates.'); }
      }).catch(() => { if (current) setStatus('City list unavailable. Enter coordinates or try the search again.'); });
    },140);
    return () => { current = false; clearTimeout(timer); };
  },[q,form.place,form.manual]);
  let instants:Date[] = [];
  if (form.date && form.time) { try { instants = resolve(form).instants; } catch { /* Incomplete place input. */ } }
  return <fieldset className="birth-fields"><legend className="sr-only">{person} birth details</legend>
    <label>Name <small>(optional)</small><input value={form.name} maxLength={45} onChange={e => update({name:e.target.value})} autoComplete="off" placeholder="Name or nickname" /></label>
    <div className="birth-pair">
      <label>Birth date<input type="date" required value={form.date} onChange={e => update({date:e.target.value})} /></label>
      <label>Local birth time<input type="time" required value={form.time} onChange={e => update({time:e.target.value})} /></label>
    </div>
    <label>Birthplace {form.manual && <small>(optional label)</small>}<input type="text" autoComplete="off" required={!form.manual}
      value={form.query} placeholder="City or town of birth" maxLength={180}
      onChange={e => update({query:e.target.value,place:null})} /></label>
    {!form.manual && !form.place && results.length>0 && <ul className="birth-matches" aria-label="Matching birthplaces">{results.map(p =>
      <li key={p.label+p.latitude+p.longitude}><button type="button" onClick={() => update({place:p,query:p.label})}>{p.label}</button></li>)}</ul>}
    <div className="birth-helper" aria-live="polite">{form.manual ? '' : form.place ? form.place.zone.replaceAll('_',' ') : status}</div>
    <button type="button" className="birth-manual" onClick={() => update({manual:!form.manual,place:null,query:''})}>
      {form.manual ? 'Search for a city' : 'Enter coordinates instead'}</button>
    {form.manual && <>
      <div className="birth-pair">
        <label>Latitude<input type="number" min="-89.999999" max="89.999999" step="any" required value={form.latitude} onChange={e => update({latitude:e.target.value})} /></label>
        <label>Longitude<input type="number" min="-180" max="180" step="any" required value={form.longitude} onChange={e => update({longitude:e.target.value})} /></label>
      </div>
      <label>Regional time zone<input required value={form.zone} placeholder="America/Phoenix" onChange={e => update({zone:e.target.value})} /></label>
    </>}
    {instants.length>1 && <label>This time occurred twice<select value={form.fold} required onChange={e => update({fold:e.target.value})}>
      <option value="">Choose the recorded occurrence</option>
      {instants.map((d,i) => <option key={d.toISOString()} value={i ? 'later' : 'earlier'}>{i ? 'Later' : 'Earlier'} · {d.toISOString().slice(11,16)} UTC</option>)}
    </select></label>}
  </fieldset>;
}
