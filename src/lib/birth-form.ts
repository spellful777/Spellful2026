import { birthInstants, findBirthPlaces, findSmallTown, offsetHours, onlyMatch, type BirthPlace } from './birth-place';

/** Birth details as typed on the chart page. `lat`, `lon` and `zone` are empty until a city is chosen. */
export interface BirthForm {
  name: string; year: string; month: string; day: string; hour: string; minute: string;
  city: string; lat: string; lon: string; zone: string; fold: string; utcOffset: number;
}
export const emptyBirthForm: BirthForm = {
  name: '', year: '', month: '', day: '', hour: '12', minute: '0', city: '', lat: '', lon: '', zone: '', fold: '', utcOffset: 0,
};

export const chosenPlace = (place: BirthPlace) => ({
  city: place.label, lat: place.latitude.toFixed(4), lon: place.longitude.toFixed(4), zone: place.zone, fold: '',
});

const pad = (value: string | number, length = 2) => String(Number(value)).padStart(length, '0');
export const birthDate = (form: BirthForm) => `${pad(form.year, 4)}-${pad(form.month)}-${pad(form.day)}`;
export const birthTime = (form: BirthForm) => `${pad(form.hour)}:${pad(form.minute)}`;

/** Both moments a clock time can mean on the night the clocks go back; otherwise empty. */
export function repeatedTimes(form: BirthForm): Date[] {
  if (!form.zone || !form.year || !form.month || !form.day) return [];
  const moments = birthInstants(birthDate(form), birthTime(form), form.zone);
  return moments.length > 1 ? moments : [];
}

/** Works out the city, time zone and daylight saving. `problem` is a message for the person when something is missing. */
export async function settleBirth(form: BirthForm): Promise<{ form: BirthForm; problem?: string }> {
  if (!form.year || !form.month || !form.day || !form.city.trim()) return { form, problem: 'Please fill in the birth date and city.' };
  let settled = form;
  if (!form.zone) {
    let place;
    try {
      const listed = await findBirthPlaces(form.city);
      place = onlyMatch(form.city, listed);
      if (!place && listed.length) return { form, problem: 'Choose your city from the list.' };
      place ??= await findSmallTown(form.city);
    } catch { place = null; }
    if (!place) return { form, problem: `We couldn’t find “${form.city.trim()}”. Check the spelling or choose the nearest larger city.` };
    settled = { ...form, ...chosenPlace(place) };
  }
  const date = birthDate(settled), time = birthTime(settled);
  const moments = birthInstants(date, time, settled.zone);
  if (!moments.length) return { form: settled, problem: 'Please check the date and time. The clocks in this city never showed that time.' };
  if (moments.length > 1 && !settled.fold) return { form: settled, problem: 'The clocks went back that night, so this time happened twice. Choose which one.' };
  const instant = moments[settled.fold === 'later' ? moments.length - 1 : 0];
  return { form: { ...settled, utcOffset: offsetHours(date, time, instant) } };
}
