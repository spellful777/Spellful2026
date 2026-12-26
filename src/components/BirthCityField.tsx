import { useEffect, useId, useState } from 'react';
import { findBirthPlaces, type BirthPlace } from '@/lib/birth-place';
import { chosenPlace, repeatedTimes, type BirthForm } from '@/lib/birth-form';

/** Birth city with suggestions from Spellful's own list. The time zone and daylight saving follow from the choice. */
export function BirthCityField({ form, change, label, labelClass, inputClass }: {
  form: BirthForm; change: (patch: Partial<BirthForm>) => void; label: string; labelClass: string; inputClass: string;
}) {
  const id = useId();
  const [places, setPlaces] = useState<BirthPlace[]>([]);
  const query = form.city.trim();
  useEffect(() => {
    let current = true;
    if (form.zone || query.length < 2) { setPlaces([]); return; }
    const timer = window.setTimeout(() => {
      findBirthPlaces(query).then(found => { if (current) setPlaces(found); }, () => { if (current) setPlaces([]); });
    }, 140);
    return () => { current = false; window.clearTimeout(timer); };
  }, [query, form.zone]);
  const twice = repeatedTimes(form);

  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <input id={id} name="city" value={form.city} autoComplete="off" maxLength={180} placeholder="Start typing your city"
        aria-describedby={`${id}-help`} className={inputClass}
        onChange={event => change({ city: event.target.value, lat: '', lon: '', zone: '', fold: '' })} />
      {places.length > 0 && !form.zone && (
        <ul aria-label="Matching cities" className="mt-2 max-h-60 overflow-y-auto rounded-lg border border-border bg-background">
          {places.map(place => (
            <li key={`${place.label}${place.latitude}`}>
              <button type="button" onClick={() => change(chosenPlace(place))}
                className="min-h-11 w-full px-4 py-2 text-left text-sm text-foreground hover:bg-primary/10 focus-visible:bg-primary/10">{place.label}</button>
            </li>
          ))}
        </ul>
      )}
      <p id={`${id}-help`} aria-live="polite" className="mt-2 text-xs text-muted-foreground">
        {form.zone ? `Time zone: ${form.zone.replaceAll('_', ' ')}. Daylight saving is included.` : 'We work out the time zone and daylight saving for you.'}
      </p>
      {twice.length > 0 && (
        <label className="mt-3 block text-sm text-foreground">The clocks went back that night, so this time happened twice.
          <select value={form.fold} onChange={event => change({ fold: event.target.value })} className={`mt-2 ${inputClass}`}>
            <option value="">Choose which one</option>
            <option value="earlier">The first time, before the clocks changed</option>
            <option value="later">The second time, after the clocks changed</option>
          </select>
        </label>
      )}
    </div>
  );
}
