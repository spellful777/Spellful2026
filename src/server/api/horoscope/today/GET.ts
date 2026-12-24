import type { Request, Response } from 'express';
import { horoscopeDate } from '../../../../lib/horoscope-date.js';
import { parseSign } from '../../../../lib/horoscope-share.js';
import { db } from '../../../db/client.js';
import { user } from '../../../db/schema.js';
import { eq } from 'drizzle-orm';
import { getAuthSession } from '../../../lib/auth-session.js';
import { generateDailyHoroscope, profileSunSign } from '../../../../lib/horoscope-engine.js';

export default async function handler(req: Request, res: Response) {
  const session = await getAuthSession(req);
  if (!session) {
    // Visitors get the general reading for a sign they name, which is the same text members already share.
    const sign = parseSign(req.query.sign);
    if (!sign) return res.status(401).json({ error: 'Unauthorized' });
    return res.set('Cache-Control', 'private, no-store')
      .json(generateDailyHoroscope(sign, horoscopeDate(new Date(), req.query.timeZone)));
  }

  try {
    const [profile] = await db
      .select({ birthDate: user.birthDate, sunSign: user.sunSign, moonSign: user.moonSign, risingSign: user.risingSign })
      .from(user)
      .where(eq(user.id, session.user.id))
      .limit(1);

    const sign = profileSunSign(profile?.birthDate ?? null, profile?.sunSign ?? null);
    if (!profile || !sign) {
      return res.status(400).json({ error: 'no_birth_date', message: 'A valid birth date is required for your daily horoscope.' });
    }

    // Compute the civil day from the server clock and the device's IANA time zone.
    // Older clients without a time zone retain the UTC fallback.
    const today = horoscopeDate(new Date(), req.query.timeZone);

    // Pass Moon and Rising signs for personalized context lines (optional — only shown when stored)
    const horoscope = generateDailyHoroscope(sign, today, profile.moonSign, profile.risingSign);

    res.set('Cache-Control', 'private, no-store');
    res.json(horoscope);
  } catch {
    res.status(500).json({ error: 'Failed to generate horoscope', message: 'Internal server error' });
  }
}
