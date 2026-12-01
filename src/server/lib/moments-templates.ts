/**
 * Spellful Moments — Email Template Library
 * Complete polished subjects, preheaders, HTML bodies, and plain-text fallbacks
 * for every lifecycle occasion. 2-3 variants per key journey.
 * Deterministic — no generative AI dependency.
 *
 * Every marketing email includes:
 *  - Unsubscribe footer with signed token links
 *  - Optional Plus CTA block (free members who consented to plus_offers)
 */

const SIGNATURE = 'With love, light & a little magic,\nThe High Coven 💜';
function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function memberFirstName(name: string): string {
  return name.trim().split(/\s+/)[0]?.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 50) || 'friend';
}

const BASE_URL = 'https://spellful.com';
const EMAIL_HEADER_URL = 'https://spellful.com/airo-assets/images/email/header-banner';
const EMAIL_FOOTER_URL = 'https://spellful.com/airo-assets/images/email/footer-banner';

// ─── Shared HTML Primitives ───────────────────────────────────────────────────

function emailShell(opts: {
  subject: string;
  preheader: string;
  bodyHtml: string;
  plusCtaHtml: string;
  unsubscribeUrl: string;
  preferencesUrl: string;
}): string {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    @media only screen and (max-width: 480px) {
      .email-outer { padding: 12px 8px !important; }
      .email-body { padding: 24px 20px !important; }
      .email-footer { padding: 16px 12px 20px !important; }
    }
  </style>
  <title>${escapeHtml(opts.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#0d0b14;font-family:Georgia,'Times New Roman',serif;">
  <!-- Preheader (hidden) -->
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">
    ${escapeHtml(opts.preheader)}&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
         style="background:#0B0614;" bgcolor="#0B0614">
    <tr><td align="center" class="email-outer" style="padding:24px 12px;">
        <!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
             style="max-width:600px;background:#1a1528;border-radius:12px;overflow:hidden;
                    border:1px solid #3d2f6e;" bgcolor="#1a1528">
        <!-- Header banner -->
        <tr>
          <td align="center" style="padding:0;line-height:0;">
            <a href="${BASE_URL}" style="display:block;line-height:0;">
              <img src="${EMAIL_HEADER_URL}" alt="Spellful" width="600"
                   style="display:block;width:100%;max-width:600px;height:auto;border:0;" />
            </a>
          </td>
        </tr>
        <!-- Body -->
        <tr>
          <td class="email-body" style="padding:32px 24px 28px;overflow-wrap:anywhere;word-wrap:break-word;">
            ${opts.bodyHtml}
            ${signatureHtml()}
            ${opts.plusCtaHtml}
          </td>
        </tr>
        <!-- Footer banner -->
        <tr>
          <td align="center" style="padding:0;line-height:0;">
            <img src="${EMAIL_FOOTER_URL}" alt="" width="600"
                 style="display:block;width:100%;max-width:600px;height:auto;border:0;" />
          </td>
        </tr>
        <!-- Legal footer -->
        <tr>
          <td align="center" class="email-footer" bgcolor="#0B0614" style="padding:16px 20px 24px;background:#0B0614;">
            <p style="margin:0 0 6px 0;font-size:12px;color:#b8a9d9;font-family:Arial,Helvetica,sans-serif;line-height:1.5;">
              &copy; ${year} Spellful &nbsp;&middot;&nbsp;
              <a href="${BASE_URL}" style="color:#b8a9d9;text-decoration:underline;">spellful.com</a>
            </p>
            <p style="margin:0 0 6px 0;font-size:12px;color:#b8a9d9;font-family:Arial,Helvetica,sans-serif;line-height:1.5;">
              <a href="${opts.preferencesUrl}" style="color:#D9B85C;text-decoration:underline;">Email preferences</a>
              &nbsp;&middot;&nbsp;
              <a href="${opts.unsubscribeUrl}" style="color:#b8a9d9;text-decoration:underline;">Unsubscribe</a>
            </p>
            <p style="margin:0;font-size:11px;color:#a99ac5;font-family:Arial,Helvetica,sans-serif;line-height:1.5;">
              Cast. Create. Explore.
            </p>
          </td>
        </tr>
      </table>
        <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`;
}

function goldButton(label: string, url: string): string {
  return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:24px auto 0;">
    <tr>
      <td style="border-radius:6px;background:#c9a84c;">
        <a href="${url}"
           style="display:inline-block;padding:13px 20px;font-family:Arial,sans-serif;
                  font-size:14px;font-weight:600;color:#1a1528;text-decoration:none;
                  letter-spacing:0.04em;line-height:20px;text-align:center;">
          ${escapeHtml(label)}
        </a>
      </td>
    </tr>
  </table>`;
}

function plusCtaBlock(name: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"
         style="margin-top:28px;border-top:1px solid #3d2f6e;">
    <tr>
      <td style="padding-top:24px;">
        <p style="margin:0 0 8px 0;font-size:13px;color:#b8a9d9;font-family:Arial,sans-serif;line-height:1.6;">
          Make your Spellful space truly your own, ${escapeHtml(name)}. Personalize your profile with avatar frames, banners, and accent colors through Spellful Plus.
        </p>
        <a href="${BASE_URL}/plus"
           style="font-size:13px;color:#c9a84c;font-family:Arial,sans-serif;text-decoration:underline;">
          Discover Spellful Plus &rarr;
        </a>
      </td>
    </tr>
  </table>`;
}

function h1(text: string): string {
  return `<h1 style="margin:0 0 20px 0;font-size:24px;font-weight:700;color:#f0eaff;
                     line-height:1.3;text-align:center;font-family:Georgia,'Times New Roman',serif;">
    ${escapeHtml(text)}
  </h1>`;
}

function p(text: string): string {
  return `<p style="margin:0 0 16px 0;font-size:16px;line-height:1.65;color:#c8bfe8;
                    font-family:Arial,sans-serif;">${escapeHtml(text)}</p>`;
}

// A small character-led note, not a separate campaign or tracking pixel.
function owlMailHtml(message: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;background:#211931;border:1px solid #54436e;border-radius:10px;">
    <tr><td width="56" valign="top" style="padding:14px 0 12px 14px;"><img src="${BASE_URL}/assets/media/spellful-owl.webp" alt="" width="44" height="44" style="display:block;border:1px solid #a9874b;border-radius:50%;width:44px;height:44px;" /></td>
    <td valign="top" style="padding:12px 14px 10px 10px;"><p style="margin:0 0 6px;color:#d9b85c;font:600 14px/1.5 Arial,sans-serif;">Owl Mail · Hexley</p>${p(message)}</td></tr>
  </table>`;
}

function owlMailText(message: string): string {
  return 'Owl Mail · Hexley\n' + message;
}

function signatureHtml(): string {
  return '<p style="margin:24px 0 0;color:#c8bfe8;font:16px/1.65 Arial,sans-serif;">With love, light &amp; a little magic,<br><strong>The High Coven 💜</strong></p>';
}

function divider(): string {
  return `<hr style="border:none;border-top:1px solid #3d2f6e;margin:20px 0;" />`;
}

// Convert our controlled, escaped template primitives into a full text version.
// Preserve the action label and URL; decode entities only after removing markup.
function bodyToPlainText(html: string): string {
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
  return html
    .replace(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (_, href, label) => label.trim() + ': ' + href)
    .replace(/<\/(?:h1|p|table)>/g, '\n\n')
    .replace(/<hr\b[^>]*>/g, '\n\n')
    .replace(/<[^>]+>/g, '')
    .split(/\n\s*\n/)
    .map(part => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, entity) => entities[entity] ?? entity);
}

// ─── Token URL helpers ────────────────────────────────────────────────────────

export function unsubscribeUrl(token: string): string {
  return `${BASE_URL}/unsubscribe?token=${encodeURIComponent(token)}`;
}

export function preferencesUrl(token: string): string {
  return `${BASE_URL}/email-preferences?token=${encodeURIComponent(token)}`;
}

// ─── Template result type ─────────────────────────────────────────────────────

export interface MomentsEmailResult {
  subject: string;
  html: string;
  text: string;
}

// ─── Birthday Templates ───────────────────────────────────────────────────────

export function buildBirthdayEmail(opts: {
  name: string;
  variant: 'a' | 'b' | 'c';
  token: string;
  isPlus: boolean;
  plusCtaConsented: boolean;
}): MomentsEmailResult {
  const { name, variant, token, isPlus, plusCtaConsented } = opts;
  const firstName = memberFirstName(name);
  const unsub = unsubscribeUrl(token);
  const prefs = preferencesUrl(token);
  const showPlusCta = !isPlus && plusCtaConsented;

  const variants = {
    a: {
      subject: `Happy birthday, ${firstName} ✨`,
      preheader: `Wishing you a magical birthday filled with wonder and light.`,
      bodyHtml: h1(`Happy Birthday, ${firstName}`) +
        p(`The wheel turns, and today the cosmos pauses to celebrate you. On this day, the universe marked your arrival — and we are so glad it did.`) +
        p(`May this year bring you clarity in your craft, depth in your connections, and magic in the everyday moments.`) +
        divider() +
        p(`Take a moment today to reflect on how far you have come. Light a candle, pull a card, or simply breathe in the magic of being alive.`) +
        owlMailHtml('Your Grimoire is yours, not homework. Scribble one little thought, or take today off. Even owls need a little rest. — Hexley') +
        goldButton('Open Your Grimoire', `${BASE_URL}/grimoire`),
    },
    b: {
      subject: `Your birthday reflection, ${firstName}`,
      preheader: `A new solar return, a new chapter in your magical journey.`,
      bodyHtml: h1(`Your Birthday Reflection, ${firstName}`) +
        p(`Your birthday invites a moment of reflection. In astrology, the solar return marks the sun's return to its natal position; your birthday is a lovely opportunity to honor the year ahead.`) +
        p(`This is a time of intention-setting, of honoring the path you have walked, and of opening yourself to the year ahead.`) +
        divider() +
        p(`We created a space for your magic. Come home to Spellful and write the next chapter.`) +
        goldButton('Visit Your Coven', `${BASE_URL}/community`),
    },
    c: {
      subject: `Blessed birthday, ${firstName}`,
      preheader: `The coven sends you love and light on your special day.`,
      bodyHtml: h1(`Blessed Birthday, ${firstName}`) +
        p(`From everyone in the Spellful coven — happy birthday. Today we celebrate you: your journey, your wisdom, and the unique magic you bring to this community.`) +
        p(`For your birthday, take a moment to explore your daily horoscope and see what the stars have in store for your new year.`) +
        goldButton('Read Your Birthday Horoscope', `${BASE_URL}/horoscope`),
    },
  };

  const v = variants[variant];
  const plusHtml = showPlusCta ? plusCtaBlock(firstName) : '';
  const plusText = showPlusCta ? `\n\n---\nMake your Spellful space truly your own. Discover Spellful Plus: ${BASE_URL}/plus` : '';

  return {
    subject: v.subject,
    html: emailShell({ subject: v.subject, preheader: v.preheader, bodyHtml: v.bodyHtml, plusCtaHtml: plusHtml, unsubscribeUrl: unsub, preferencesUrl: prefs }),
    text: bodyToPlainText(v.bodyHtml) + `\n\n${SIGNATURE}` + plusText + `\n\n---\nEmail preferences: ${prefs}\nUnsubscribe: ${unsub}`,
  };
}

// ─── New Moon Templates ───────────────────────────────────────────────────────

export function buildNewMoonEmail(opts: {
  name: string;
  moonName: string; // e.g. "New Moon in Scorpio"
  variant: 'a' | 'b';
  token: string;
  isPlus: boolean;
  plusCtaConsented: boolean;
}): MomentsEmailResult {
  const { name, moonName, variant, token, isPlus, plusCtaConsented } = opts;
  const firstName = memberFirstName(name);
  const unsub = unsubscribeUrl(token);
  const prefs = preferencesUrl(token);
  const showPlusCta = !isPlus && plusCtaConsented;

  const variants = {
    a: {
      subject: `${moonName} — a portal for new beginnings`,
      preheader: `The new moon opens a window for intention and renewal.`,
      bodyHtml: h1(moonName) +
        p(`The new moon invites reflection, ${firstName} — a sacred pause between cycles. In the darkness before the light returns, there is extraordinary power for planting seeds of intention.`) +
        p(`This is the moment to write your wishes, set your intentions, and call in what you want to grow over the coming lunar cycle.`) +
        divider() +
        p(`Light a black or white candle, find a quiet moment, and let the new moon hold your dreams.`) +
        goldButton('Explore Moon Rituals', `${BASE_URL}/moon-ritual`),
    },
    b: {
      subject: `New moon: set your intentions, ${firstName}`,
      preheader: `A fresh lunar cycle begins. What will you call in?`,
      bodyHtml: h1(`New Moon Intentions`) +
        p(`${firstName}, the new moon is here — the most potent time in the lunar cycle for manifestation and new beginnings.`) +
        p(`Take a few minutes to journal your intentions. What do you want to invite into your life? What are you ready to begin?`) +
        goldButton('Open Your Grimoire', `${BASE_URL}/grimoire`),
    },
  };

  const v = variants[variant];
  const plusHtml = showPlusCta ? plusCtaBlock(firstName) : '';
  const plusText = showPlusCta ? `\n\n---\nDiscover Spellful Plus: ${BASE_URL}/plus` : '';

  return {
    subject: v.subject,
    html: emailShell({ subject: v.subject, preheader: v.preheader, bodyHtml: v.bodyHtml, plusCtaHtml: plusHtml, unsubscribeUrl: unsub, preferencesUrl: prefs }),
    text: bodyToPlainText(v.bodyHtml) + `\n\n${SIGNATURE}` + plusText + `\n\n---\nEmail preferences: ${prefs}\nUnsubscribe: ${unsub}`,
  };
}

// ─── Full Moon Templates ──────────────────────────────────────────────────────

export function buildFullMoonEmail(opts: {
  name: string;
  moonName: string;
  variant: 'a' | 'b';
  token: string;
  isPlus: boolean;
  plusCtaConsented: boolean;
}): MomentsEmailResult {
  const { name, moonName, variant, token, isPlus, plusCtaConsented } = opts;
  const firstName = memberFirstName(name);
  const unsub = unsubscribeUrl(token);
  const prefs = preferencesUrl(token);
  const showPlusCta = !isPlus && plusCtaConsented;

  const variants = {
    a: {
      subject: `${moonName} — release, illuminate, celebrate`,
      preheader: `The full moon is here. What are you ready to let go of?`,
      bodyHtml: h1(moonName) +
        p(`The full moon invites reflection, ${firstName}. This is the peak of the lunar cycle — a time of culmination, revelation, and release.`) +
        p(`What has been building since the new moon? What are you ready to release? The full moon holds space for both celebration and letting go.`) +
        divider() +
        p(`Try a simple release ritual: write what you wish to release on paper, then safely burn or bury it under the moonlight.`) +
        goldButton('Explore Full Moon Rituals', `${BASE_URL}/moon-ritual`),
    },
    b: {
      subject: `Full moon energy is here, ${firstName}`,
      preheader: `Charge your crystals, pull a card, and bask in the moonlight.`,
      bodyHtml: h1(`Full Moon Reflections`) +
        p(`${firstName}, the full moon is at its peak. This is the most powerful time for divination, charging your tools, and releasing what no longer serves you.`) +
        p(`Pull a tarot card and ask: what is the full moon illuminating for me right now?`) +
        goldButton('Open Tarot', `${BASE_URL}/tarot`),
    },
  };

  const v = variants[variant];
  const plusHtml = showPlusCta ? plusCtaBlock(firstName) : '';
  const plusText = showPlusCta ? `\n\n---\nDiscover Spellful Plus: ${BASE_URL}/plus` : '';

  return {
    subject: v.subject,
    html: emailShell({ subject: v.subject, preheader: v.preheader, bodyHtml: v.bodyHtml, plusCtaHtml: plusHtml, unsubscribeUrl: unsub, preferencesUrl: prefs }),
    text: bodyToPlainText(v.bodyHtml) + `\n\n${SIGNATURE}` + plusText + `\n\n---\nEmail preferences: ${prefs}\nUnsubscribe: ${unsub}`,
  };
}

// ─── Sabbat / Seasonal Templates ─────────────────────────────────────────────

const SABBAT_COPY: Record<string, { greeting: string; body1: string; body2: string; cta: string; ctaUrl: string }> = {
  Imbolc:     { greeting: 'Blessed Imbolc', body1: 'The first breath of spring stirs beneath the frozen earth. Imbolc marks the midpoint between winter solstice and spring equinox — a time of purification, hope, and the return of light.', body2: 'Light a white candle tonight and set intentions for what you wish to grow in the coming season.', cta: 'Explore Imbolc Rituals', ctaUrl: `${BASE_URL}/community` },
  Ostara:     { greeting: 'Blessed Ostara', body1: 'The spring equinox arrives, bringing perfect balance between light and dark. Ostara is a time of renewal, fertility, and fresh beginnings — the world awakens.', body2: 'Plant seeds — literal or metaphorical — for what you wish to cultivate this spring.', cta: 'Explore Spring Rituals', ctaUrl: `${BASE_URL}/community` },
  Beltane:    { greeting: 'Blessed Beltane', body1: 'The fires of Beltane burn bright. This is the height of spring — a celebration of life, abundance, and the sacred union of earth and sky.', body2: 'Dance around a fire, weave flowers into your hair, and celebrate the wild, joyful magic of being alive.', cta: 'Join the Coven', ctaUrl: `${BASE_URL}/community` },
  Litha:      { greeting: 'Blessed Litha', body1: 'The summer solstice arrives — the longest day of the year. The sun is at its peak, and the world is bathed in golden light.', body2: 'Gather herbs at dawn, charge your crystals in the sunlight, and celebrate the fullness of the season.', cta: 'Explore Litha Rituals', ctaUrl: `${BASE_URL}/community` },
  Lughnasadh: { greeting: 'Blessed Lughnasadh', body1: 'The first harvest is here. Lughnasadh calls us to give thanks for the abundance in our lives and to begin the turn toward autumn.', body2: 'Bake bread, share a meal, and reflect on what you have harvested — in your garden, your craft, and your life.', cta: 'Explore Harvest Rituals', ctaUrl: `${BASE_URL}/community` },
  Mabon:      { greeting: 'Blessed Mabon', body1: 'The autumn equinox brings balance once more. Mabon is the second harvest — a time of gratitude, reflection, and preparation for the dark half of the year.', body2: 'Take stock of what you have gathered this year. What are you grateful for? What are you ready to release?', cta: 'Explore Mabon Rituals', ctaUrl: `${BASE_URL}/community` },
  Samhain:    { greeting: 'Blessed Samhain', body1: 'The veil between worlds grows thin. Samhain — the witch\'s new year — is the most sacred night on the Wheel of the Year.', body2: 'Honor your ancestors, release what no longer serves you, and step into the new year with intention and power.', cta: 'Explore Samhain Rituals', ctaUrl: `${BASE_URL}/community` },
  Yule:       { greeting: 'Blessed Yule', body1: 'The winter solstice arrives — the longest night of the year. In the darkness, we celebrate the rebirth of the sun and the return of light.', body2: 'Light candles, gather with loved ones, and honor the quiet magic of the darkest night.', cta: 'Explore Yule Rituals', ctaUrl: `${BASE_URL}/community` },
};

export function buildSabbatEmail(opts: {
  name: string;
  sabbatName: string;
  sabbatDescription: string;
  variant: 'a' | 'b';
  token: string;
  isPlus: boolean;
  plusCtaConsented: boolean;
}): MomentsEmailResult {
  const { name, sabbatName, variant, token, isPlus, plusCtaConsented } = opts;
  const firstName = memberFirstName(name);
  const unsub = unsubscribeUrl(token);
  const prefs = preferencesUrl(token);
  const showPlusCta = !isPlus && plusCtaConsented;
  const copy = SABBAT_COPY[sabbatName] ?? {
    greeting: `Blessed ${sabbatName}`,
    body1: opts.sabbatDescription,
    body2: 'May this sacred day bring you magic, connection, and wonder.',
    cta: 'Join the Coven',
    ctaUrl: `${BASE_URL}/community`,
  };

  const variants = {
    a: {
      subject: `${copy.greeting}, ${firstName} — the Wheel turns`,
      preheader: opts.sabbatDescription,
      bodyHtml: h1(copy.greeting) +
        p(`${firstName}, ${copy.body1}`) +
        divider() +
        p(copy.body2) +
        goldButton(copy.cta, copy.ctaUrl),
    },
    b: {
      subject: `The Wheel turns — ${sabbatName} is here`,
      preheader: `A sacred moment on the Wheel of the Year.`,
      bodyHtml: h1(`${sabbatName} Blessings`) +
        p(`${firstName}, today the Wheel of the Year turns to ${sabbatName}. ${copy.body1}`) +
        p(copy.body2) +
        goldButton('Explore the Wheel of the Year', `${BASE_URL}/resources`),
    },
  };

  const v = variants[variant];
  const plusHtml = showPlusCta ? plusCtaBlock(firstName) : '';
  const plusText = showPlusCta ? `\n\n---\nDiscover Spellful Plus: ${BASE_URL}/plus` : '';

  return {
    subject: v.subject,
    html: emailShell({ subject: v.subject, preheader: v.preheader, bodyHtml: v.bodyHtml, plusCtaHtml: plusHtml, unsubscribeUrl: unsub, preferencesUrl: prefs }),
    text: bodyToPlainText(v.bodyHtml) + `\n\n${SIGNATURE}` + plusText + `\n\n---\nEmail preferences: ${prefs}\nUnsubscribe: ${unsub}`,
  };
}

// ─── Anniversary Templates ────────────────────────────────────────────────────

export function buildAnniversaryEmail(opts: {
  name: string;
  years: number;
  variant: 'a' | 'b';
  token: string;
  isPlus: boolean;
  plusCtaConsented: boolean;
}): MomentsEmailResult {
  const { name, years, variant, token, isPlus, plusCtaConsented } = opts;
  const firstName = memberFirstName(name);
  const unsub = unsubscribeUrl(token);
  const prefs = preferencesUrl(token);
  const showPlusCta = !isPlus && plusCtaConsented;
  const yearLabel = years === 1 ? 'one year' : `${years} years`;

  const variants = {
    a: {
      subject: `Another year of magic together \u2728`,
      preheader: `Thank you for being part of our coven, ${firstName}.`,
      bodyHtml: h1(`We are glad you are here, ${firstName}`) +
        p(`It has been ${yearLabel} since you joined Spellful. Thank you for being part of this community and for bringing your own magic to the coven.`) +
        p(`Your journey here is your own — the Grimoire entries, the moon rituals, the daily check-ins. We hope Spellful has been a meaningful part of your year.`) +
        goldButton('Visit Your Profile', `${BASE_URL}/account/profile`),
    },
    b: {
      subject: `${yearLabel} of magic — thank you, ${firstName} \u2728`,
      preheader: `A small note of gratitude from The High Coven.`,
      bodyHtml: h1(`${yearLabel.charAt(0).toUpperCase() + yearLabel.slice(1)} of Spellful`) +
        p(`${firstName}, we wanted to take a moment to say thank you. ${yearLabel.charAt(0).toUpperCase() + yearLabel.slice(1)} ago you joined our coven, and we are so glad you did.`) +
        p(`The community is richer for having you in it. May the year ahead bring you wonder, connection, and moments of magic that feel entirely your own.`) +
        goldButton('See Your Journey', `${BASE_URL}/dashboard`),
    },
  };

  const v = variants[variant];
  const plusHtml = showPlusCta ? plusCtaBlock(firstName) : '';
  const plusText = showPlusCta ? `\n\n---\nDiscover Spellful Plus: ${BASE_URL}/plus` : '';

  return {
    subject: v.subject,
    html: emailShell({ subject: v.subject, preheader: v.preheader, bodyHtml: v.bodyHtml, plusCtaHtml: plusHtml, unsubscribeUrl: unsub, preferencesUrl: prefs }),
    text: bodyToPlainText(v.bodyHtml) + `\n\n${SIGNATURE}` + plusText + `\n\n---\nEmail preferences: ${prefs}\nUnsubscribe: ${unsub}`,
  };
}

// ─── Early member journey (optional feature tips) ──────────────────────

export function buildOnboardingEmail(opts: {
  name: string;
  token: string;
  stage: 'first_practice' | 'find_your_people';
}): MomentsEmailResult {
  const firstName = memberFirstName(opts.name);
  const unsub = unsubscribeUrl(opts.token);
  const prefs = preferencesUrl(opts.token);
  const v = opts.stage === 'first_practice'
    ? {
        subject: `A five-minute tarot ritual with Hexley, ${firstName}`,
        preheader: 'A little owl mail: one card, one question, and no experience needed.',
        bodyHtml: h1('Make a little time for yourself') +
          p(`${firstName}, your practice does not have to be elaborate. Choose a quiet moment, take a breath, and draw one card with the question: what deserves my attention today?`) +
          p('Notice what comes to mind without judging it. You can explore the card meaning or save a reflection in your Grimoire whenever you wish. Your practice is yours.') +
          owlMailHtml('Hoot! A tiny reminder from your resident owl: one card is plenty. A good cup of tea is optional but highly encouraged.') +
          goldButton('Draw a Tarot Card', `${BASE_URL}/tarot`),
      }
    : {
        subject: `Find your place in the Coven, ${firstName}`,
        preheader: 'Discover fellow practitioners, share ideas, or simply explore.',
        bodyHtml: h1('Magic is yours to share, or keep') +
          p(`${firstName}, Spellful is a space for curious beginners and experienced practitioners alike. You can explore the community without feeling pressured to introduce yourself.`) +
          p('When you are ready, discover conversations, connect with people who inspire you, or share a question about your craft. Your private practices stay yours.') +
          goldButton('Explore the Coven', `${BASE_URL}/community`),
      };
  return {
    subject: v.subject,
    html: emailShell({ subject: v.subject, preheader: v.preheader, bodyHtml: v.bodyHtml, plusCtaHtml: '', unsubscribeUrl: unsub, preferencesUrl: prefs }),
    text: bodyToPlainText(v.bodyHtml) + `\n\n${SIGNATURE}\n\n---\nEmail preferences: ${prefs}\nUnsubscribe: ${unsub}`,
  };
}

// ─── Feature Discovery Templates ─────────────────────────────────────────────

export function buildDiscoveryEmail(opts: {
  name: string;
  variant: 'a' | 'b' | 'c' | 'd';
  token: string;
  isPlus: boolean;
  plusCtaConsented: boolean;
}): MomentsEmailResult {
  const { name, variant, token, isPlus, plusCtaConsented } = opts;
  const firstName = memberFirstName(name);
  const unsub = unsubscribeUrl(token);
  const prefs = preferencesUrl(token);
  const showPlusCta = !isPlus && plusCtaConsented;

  const variants = {
    a: {
      subject: `A little magic for your Grimoire, ${firstName}`,
      preheader: `A feature of Spellful you might love.`,
      bodyHtml: h1(`Your Grimoire is waiting`) +
        p(`${firstName}, did you know your Grimoire can hold spells, tarot readings, herbal notes, dream entries, and moon rituals — all in one private space?`) +
        p(`Try starting with a simple reflection: save a card meaning, a ritual idea, or a note for your future self.`) +
        owlMailHtml('Hoot! Your Grimoire can start with just one little thought. There is no perfect way to keep one. — Hexley') +
        goldButton('Open Your Grimoire', `${BASE_URL}/grimoire`),
    },
    b: {
      subject: `Plan your next moon ritual, ${firstName}`,
      preheader: `Find your next new or full moon and choose a moment for your craft.`,
      bodyHtml: h1(`The Moon Calendar`) +
        p(`${firstName}, each month Spellful tracks new moons, full moons, and the turning of the Wheel of the Year — all in one place.`) +
        p(`You can use the moon calendar to plan rituals, set intentions, and stay connected to the seasonal rhythms that matter to you.`) +
        goldButton('Explore the Moon Calendar', `${BASE_URL}/moon-calendar`),
    },
    c: {
      subject: `Learn something magical today, ${firstName}`,
      preheader: 'Explore free lessons at your own pace.',
      bodyHtml: h1('There is always something to discover') +
        p(`${firstName}, if you have ever wondered where to begin with herbs, astrology, or tarot, Spellful Academy offers a place to explore.`) +
        p('Pick one topic that interests you. Give yourself permission to learn slowly, ask questions, and make your practice your own.') +
        goldButton('Explore the Academy', `${BASE_URL}/learn`),
    },
    d: {
      subject: `Explore your birth chart, ${firstName}`,
      preheader: 'Get to know your sun, moon and rising signs.',
      bodyHtml: h1('Your inner universe') +
        p(`${firstName}, a birth chart can offer a framework for reflection. Start with your sun, moon and rising signs and consider what each symbolizes for you.`) +
        p('Explore the free chart at your own pace. There is no right or wrong way to connect with astrology.') +
        goldButton('Explore Your Birth Chart', `${BASE_URL}/birth-chart`),
    },
  };

  const v = variants[variant];
  const plusHtml = showPlusCta ? plusCtaBlock(firstName) : '';
  const plusText = showPlusCta ? `\n\n---\nDiscover Spellful Plus: ${BASE_URL}/plus` : '';

  return {
    subject: v.subject,
    html: emailShell({ subject: v.subject, preheader: v.preheader, bodyHtml: v.bodyHtml, plusCtaHtml: plusHtml, unsubscribeUrl: unsub, preferencesUrl: prefs }),
    text: bodyToPlainText(v.bodyHtml) + `\n\n${SIGNATURE}` + plusText + `\n\n---\nEmail preferences: ${prefs}\nUnsubscribe: ${unsub}`,
  };
}

// ─── Re-engagement Templates ──────────────────────────────────────────────────

export function buildReEngagementEmail(opts: {
  name: string;
  variant: 'a' | 'b';
  token: string;
  isPlus: boolean;
  plusCtaConsented: boolean;
}): MomentsEmailResult {
  const { name, variant, token, isPlus, plusCtaConsented } = opts;
  const firstName = memberFirstName(name);
  const unsub = unsubscribeUrl(token);
  const prefs = preferencesUrl(token);
  const showPlusCta = !isPlus && plusCtaConsented;

  const variants = {
    a: {
      subject: `A little check-in from Hexley, ${firstName}`,
      preheader: `No pressure, just a little owl mail from Spellful.`,
      bodyHtml: h1(`We have been thinking of you`) +
        p(`${firstName}, life gets busy, and your practice can take whatever shape feels right for you. There is always room for a fresh start.`) +
        p(`Come back whenever you are ready. Your Grimoire is waiting, the community is here, and the moon keeps turning.`) +
        owlMailHtml('Hoot! Just flying by to remind you to drink some water and be gentle with yourself. No streaks to catch up on, no homework. I’ll be here when you feel like visiting.') +
        goldButton('Return to Spellful', `${BASE_URL}/dashboard`),
    },
    b: {
      subject: `A little magic awaits, ${firstName}`,
      preheader: `Make a little time for your craft whenever you are ready.`,
      bodyHtml: h1(`Welcome Back, ${firstName}`) +
        p(`Explore lunar rituals, community discussions, and daily reflection at your own pace.`) +
        p(`Your space is waiting whenever you feel ready to return.`) +
        goldButton('Explore the Coven', `${BASE_URL}/community`),
    },
  };

  const v = variants[variant];
  const plusHtml = showPlusCta ? plusCtaBlock(firstName) : '';
  const plusText = showPlusCta ? `\n\n---\nDiscover Spellful Plus: ${BASE_URL}/plus` : '';

  return {
    subject: v.subject,
    html: emailShell({ subject: v.subject, preheader: v.preheader, bodyHtml: v.bodyHtml, plusCtaHtml: plusHtml, unsubscribeUrl: unsub, preferencesUrl: prefs }),
    text: bodyToPlainText(v.bodyHtml) + `\n\n${SIGNATURE}` + plusText + `\n\n---\nEmail preferences: ${prefs}\nUnsubscribe: ${unsub}`,
  };
}
export function buildCommunityInvitation(opts: {
  question: string;
  invitation: string;
  owlNote?: string;
  forum: { slug: string; name: string } | null;
  horoscope: { sign: string; headline: string } | null;
  token: string;
}): MomentsEmailResult {
  const { question, invitation, owlNote, forum, horoscope, token } = opts;
  const subject = owlNote ? 'Owl Mail: ' + question : question;
  const url = forum ? BASE_URL + '/community/' + encodeURIComponent(forum.slug) : BASE_URL + '/community?view=forums';
  const label = forum ? 'Visit ' + forum.name : 'Explore the forums';
  const note = horoscope ? 'From your ' + horoscope.sign + ' horoscope' : '';
  const readingUrl = BASE_URL + '/horoscope';
  const prefs = preferencesUrl(token);
  const unsub = unsubscribeUrl(token);
  return {
    subject,
    html: emailShell({
      subject, preheader: owlNote ? 'A little check-in from your resident owl.' : 'A conversation starter for your Coven.',
      bodyHtml: h1(question) + p(invitation) + (owlNote ? owlMailHtml(owlNote) : '') + goldButton(escapeHtml(label), url)
        + (horoscope ? divider() + p(note) + p(horoscope.headline)
          + '<a href="' + readingUrl + '" style="color:#D9B85C">Read your horoscope</a>' : ''),
      plusCtaHtml: '', preferencesUrl: prefs, unsubscribeUrl: unsub,
    }),
    text: [question, invitation, ...(owlNote ? [owlMailText(owlNote)] : []), label + ' — ' + url,
      ...(horoscope ? [note + '\n' + horoscope.headline, 'Read your horoscope — ' + readingUrl] : []),
      SIGNATURE, 'Email preferences — ' + prefs, 'Unsubscribe — ' + unsub].join('\n\n'),
  };
}
