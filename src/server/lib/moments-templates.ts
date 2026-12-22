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
  return name.trim().split(/\s+/)[0]?.replace(/\p{Cc}/gu, '').slice(0, 50) || 'friend';
}

const BASE_URL = 'https://spellful.com';
const EMAIL_HEADER_URL = 'https://spellful.com/assets/media/email-header-banner-45daac55.jpg';
const EMAIL_FOOTER_URL = 'https://spellful.com/assets/media/email-footer-banner-7fcc502a.jpg';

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
    .replace(/ &rarr;<\/a>/g, '</a>')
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

// ─── Shared rendering ─────────────────────────────────────────────────────────

function renderMoment(
  message: { subject: string; preheader: string; bodyHtml: string },
  token: string,
  plusCtaHtml = '',
): MomentsEmailResult {
  const prefs = preferencesUrl(token);
  const unsub = unsubscribeUrl(token);
  const plusText = plusCtaHtml ? '\n\n' + bodyToPlainText(plusCtaHtml) : '';
  return {
    subject: message.subject,
    html: emailShell({ ...message, plusCtaHtml, unsubscribeUrl: unsub, preferencesUrl: prefs }),
    text: bodyToPlainText(message.bodyHtml) + `\n\n${SIGNATURE}${plusText}\n\n---\nEmail preferences: ${prefs}\nUnsubscribe: ${unsub}`,
  };
}

// ─── New Moon Templates ───────────────────────────────────────────────────────

interface MoonEmailOptions {
  name: string;
  moonName: string;
  variant: 'a' | 'b' | 'c';
  token: string;
  isPlus: boolean;
  plusCtaConsented: boolean;
}


export function buildNewMoonEmail(opts: MoonEmailOptions): MomentsEmailResult {
  const { name, moonName, variant, token, isPlus, plusCtaConsented } = opts;
  const firstName = memberFirstName(name);
  const variants = {
    a: {
      subject: `${moonName} • What would you like to begin?`,
      preheader: 'Try a new moon ritual with one intention and a few quiet minutes.',
      bodyHtml: h1(moonName) +
        p(`Take a breath, ${firstName}. How would you finish the sentence “This moon, I want to make room for…”?`) +
        p('Choose New Moon in the ritual planner and pick the intention closest to your answer. Try just the first step if that’s all you have time for.') +
        goldButton('Open the Moon Ritual Planner', `${BASE_URL}/moon-ritual`),
    },
    b: {
      subject: 'A new moon note to your future self',
      preheader: `Write one line under the ${moonName} and revisit it at the full moon.`,
      bodyHtml: h1(moonName) +
        p(`${firstName}, what would you love to have tried by the next full moon? Write a note to yourself in your Grimoire.`) +
        p('It can be as small as “I’ll learn the name of the tree outside my window.” Come back to the note at the full moon and see what you noticed.') +
        goldButton('Open your Grimoire', `${BASE_URL}/grimoire`),
    },
    c: {
      subject: 'One tarot card for the new moon',
      preheader: `A question for the ${moonName}. What’s my first step?`,
      bodyHtml: h1(moonName) +
        p(`${firstName}, think of something you’d like to begin. Draw one card and ask, “What’s a first step I could take today?”`) +
        p('Look for movement in the picture. Is someone setting off, reaching out or sitting still? Let that detail suggest one small thing to try.') +
        goldButton('Open tarot', `${BASE_URL}/tarot`),
    },
  };
  return renderMoment(variants[variant], token, !isPlus && plusCtaConsented ? plusCtaBlock(firstName) : '');
}

// ─── Full Moon Templates ──────────────────────────────────────────────────────

export function buildFullMoonEmail(opts: MoonEmailOptions): MomentsEmailResult {
  const { name, moonName, variant, token, isPlus, plusCtaConsented } = opts;
  const firstName = memberFirstName(name);
  const variants = {
    a: {
      subject: `${moonName} • What can you put down?`,
      preheader: 'A simple release ritual you can do with empty hands.',
      bodyHtml: h1(moonName) +
        p(`${firstName}, hold your hands together and name one thing you’re ready to put down for tonight. A worry, perhaps, or a task that can wait.`) +
        p('Slowly open your hands as you breathe out. If you’d like a longer ritual, choose Full Moon in the planner.') +
        goldButton('Open the Moon Ritual Planner', `${BASE_URL}/moon-ritual`),
    },
    b: {
      subject: 'What’s changed since the new moon?',
      preheader: `Mark the ${moonName} with a small win worth remembering.`,
      bodyHtml: h1(moonName) +
        p(`${firstName}, think back over the last couple of weeks. Was there a moment when something you’ve been practicing came a little more easily?`) +
        p('Give that moment a line in your Grimoire. Try starting with “I surprised myself when…”') +
        goldButton('Open your Grimoire', `${BASE_URL}/grimoire`),
    },
    c: {
      subject: 'A full moon tarot reading in one card',
      preheader: `Look beyond the center of the card for the ${moonName}.`,
      bodyHtml: h1(moonName) +
        p(`${firstName}, draw a card and ask yourself, “What have I been overlooking?”`) +
        p('Let your eyes wander to the edges of the card. Pick a detail you might usually miss. What does it remind you of in your own life?') +
        goldButton('Open tarot', `${BASE_URL}/tarot`),
    },
  };
  return renderMoment(variants[variant], token, !isPlus && plusCtaConsented ? plusCtaBlock(firstName) : '');
}

// ─── Sabbat / Seasonal Templates ─────────────────────────────────────────────

const SABBAT_COPY: Record<string, { question: string; prompt: string }> = {
  Imbolc: {
    question: 'What’s beginning to stir?',
    prompt: 'Look for a small sign of change. It might be a green shoot in a pot or an idea you’ve started thinking about again.',
  },
  Ostara: {
    question: 'What needs a little more room?',
    prompt: 'Think of two things competing for your attention. Name one small way to bring them back into balance.',
  },
  Beltane: {
    question: 'What brings a spark of joy?',
    prompt: 'Imagine putting together a Beltane playlist. Pick the first song and remember where you were when you first heard it.',
  },
  Litha: {
    question: 'Where does the light fall?',
    prompt: 'Picture your favorite place at its brightest. What color would you borrow from that moment for your altar?',
  },
  Lughnasadh: {
    question: 'What have you grown?',
    prompt: 'Think of a skill you’ve been tending, even for a few minutes at a time. What can you do now that once felt out of reach?',
  },
  Mabon: {
    question: 'What can you set aside?',
    prompt: 'Imagine sorting a basket at harvest. Choose one habit to carry into the next season and one you can leave behind.',
  },
  Samhain: {
    question: 'Whose words do you carry?',
    prompt: 'Remember a saying, a recipe or a small kindness someone passed on to you. How might you keep it alive?',
  },
  Yule: {
    question: 'What makes a place feel warm?',
    prompt: 'Think of a familiar light, a favorite mug or a voice you love. Choose one detail to weave into a Yule blessing.',
  },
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
  const { question, prompt } = SABBAT_COPY[sabbatName] ?? {
    question: 'What will you remember about today?',
    prompt: opts.sabbatDescription,
  };
  const journal = variant === 'a';
  return renderMoment({
    subject: journal ? `${sabbatName} • ${question}` : `A one-card reading for ${sabbatName}`,
    preheader: journal ? `A Grimoire prompt for ${sabbatName} from The High Coven.` : question,
    bodyHtml: h1(`Blessed ${sabbatName}, ${firstName}`) +
      p(question) + p(prompt) +
      (journal
        ? p('Keep a line or two in your Grimoire to revisit when the Wheel turns back to this day.') +
          goldButton('Open your Grimoire', `${BASE_URL}/grimoire`)
        : p('Hold that thought as you draw a single tarot card. What does the picture add to your answer?') +
          goldButton('Open tarot', `${BASE_URL}/tarot`)),
  }, token, !isPlus && plusCtaConsented ? plusCtaBlock(firstName) : '');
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

// Keep the copyable public address separate from personal links and tracked buttons.
function shareCommunityHtml(): string {
  return divider() +
    p('Know a friend who’d feel at home here? Send them just this public link. Please don’t forward this email. It contains your personal settings links.') +
    p('https://www.spellful.com/community');
}

// ─── Early member journey ─────────────────────────────────────────────────────

export function buildOnboardingEmail(opts: {
  name: string;
  token: string;
  stage: 'first_practice' | 'find_your_people';
}): MomentsEmailResult {
  const firstName = memberFirstName(opts.name);
  const v = opts.stage === 'first_practice'
    ? {
        subject: 'What deserves your attention today?',
        preheader: 'Try a one-card tarot reading. You can start with the picture.',
        bodyHtml: h1('One card, one question') +
          p(`${firstName}, take a breath and ask, “What deserves my attention today?” Choose a one-card reading and draw your card.`) +
          p('Before you read the meaning, notice where your eye lands. A color, a face, a tiny symbol. What does it bring to mind?') +
          goldButton('Open tarot', `${BASE_URL}/tarot`),
      }
    : {
        subject: `Find your people on Spellful, ${firstName}`,
        preheader: 'A first hello can be as simple as a question.',
        bodyHtml: h1('A little hello goes a long way') +
          p(`${firstName}, look for a post about something you love. Maybe it’s a new tarot deck or a tiny altar on a windowsill.`) +
          p('Curious about how someone got started? Try asking, “What drew you to this practice?” You’re just as welcome to read quietly.') +
          goldButton('Browse community posts', `${BASE_URL}/community`) +
          shareCommunityHtml(),
      };
  return renderMoment(v, opts.token);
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
  const variants = {
    a: {
      subject: 'A Grimoire entry in three lines',
      preheader: 'Give a small moment from your day a place to live.',
      bodyHtml: h1('A page for today') +
        p(`${firstName}, think of a moment that stayed with you today. Maybe a bird landed nearby or the same word turned up twice.`) +
        p('In your Grimoire, start three lines with “I noticed…”, “I felt…” and “I wonder…”') +
        goldButton('Open your Grimoire', `${BASE_URL}/grimoire`),
    },
    b: {
      subject: 'When’s the next full moon?',
      preheader: 'Find the date and plan a small ritual that fits your evening.',
      bodyHtml: h1('Make a date with the moon') +
        p(`${firstName}, find the next full moon on your Moon Calendar. Picture where you’ll be that evening.`) +
        p('Choose one thing you can do there, even if the sky is cloudy. A cup of tea by a window counts.') +
        goldButton('Check the Moon Calendar', `${BASE_URL}/moon-calendar`),
    },
    c: {
      subject: 'What have you always wanted to ask about tarot?',
      preheader: 'Bring one question to a free lesson at Spellful Academy.',
      bodyHtml: h1('Start with a question') +
        p(`${firstName}, have you ever wondered what the suits mean or how to read cards together? Pick one question and explore a free tarot lesson at Spellful Academy.`) +
        p('When you finish, try explaining one idea in your own words, as if you were teaching a friend.') +
        goldButton('Browse Academy lessons', `${BASE_URL}/learn`),
    },
    d: {
      subject: 'What feels familiar in your birth chart?',
      preheader: 'Begin with your sun sign and one memory.',
      bodyHtml: h1('One sign at a time') +
        p(`${firstName}, open your free birth chart and start with your sun sign. Pick one trait that catches your attention.`) +
        p('When have you seen that side of yourself? If the description feels off, what words would you use instead?') +
        goldButton('Explore your birth chart', `${BASE_URL}/birth-chart`),
    },
  };
  return renderMoment(variants[variant], token, !isPlus && plusCtaConsented ? plusCtaBlock(firstName) : '');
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
      subject: `A moment for yourself, ${firstName}`,
      preheader: `The magic is still here whenever you are ready to return.`,
      bodyHtml: h1(`We have been thinking of you`) +
        p(`${firstName}, life gets busy, and your practice can take whatever shape feels right for you. There is always room for a fresh start.`) +
        p(`Come back whenever you are ready. Your Grimoire is waiting, the community is here, and the moon keeps turning.`) +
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

// ─── Community emails ─────────────────────────────────────────────────────────

function forumUrl(slug: string): string {
  return `${BASE_URL}/community/${encodeURIComponent(slug)}`;
}

export function buildCommunityInvitation(opts: {
  question: string;
  invitation: string;
  forum: { slug: string; name: string } | null;
  horoscope: { sign: string; headline: string } | null;
  token: string;
}): MomentsEmailResult {
  const { question, invitation, forum, horoscope, token } = opts;
  const url = forum ? forumUrl(forum.slug) : BASE_URL + '/community?view=forums';
  const label = forum ? 'Visit ' + forum.name : 'Explore the forums';
  const reading = horoscope
    ? divider() + p(`From your ${horoscope.sign} horoscope`) + p(horoscope.headline) +
      `<a href="${BASE_URL}/horoscope" style="color:#D9B85C">Read your horoscope</a>`
    : '';
  return renderMoment({
    subject: question,
    preheader: 'A question to bring to the forums, even if you’re just getting started.',
    bodyHtml: h1(question) + p(invitation) +
      p('Start a discussion with your answer, or simply see what others are talking about.') +
      goldButton(label, url) + reading + shareCommunityHtml(),
  }, token);
}

export function buildWeeklyDigestEmail(opts: {
  topics: { name: string; slug: string; posts: number }[];
  token: string;
}): MomentsEmailResult {
  const topics = opts.topics.filter(topic => topic.posts > 0).slice(0, 3);
  const links = topics.map(({ name, slug, posts }) =>
    `<p style="margin:0 0 16px;font:16px/1.65 Arial,sans-serif;color:#c8bfe8;">` +
    `<a href="${forumUrl(slug)}" style="color:#D9B85C;text-decoration:underline;">${escapeHtml(name)}</a>` +
    ` · ${posts} public ${posts === 1 ? 'post' : 'posts'}</p>`,
  ).join('');
  return renderMoment({
    subject: 'This week in the Spellful Coven',
    preheader: topics.map(({ name, posts }) => `${name} (${posts})`).join(' • ') || 'Pick a forum to explore.',
    bodyHtml: h1('Your weekly Coven digest') +
      (links
        ? p('Here’s where members posted in the past seven days. Pick a forum that catches your eye and see where the conversation takes you.') + links
        : p('Take a quiet moment to explore the forums.') + goldButton('Explore the forums', BASE_URL + '/community?view=forums')) +
      shareCommunityHtml(),
  }, opts.token);
}
