import { describe, expect, it } from 'vitest';
import { CARD_BOTTOM, layoutHoroscopeCard, readingExcerpts, wrapBalanced, type Measure } from './horoscope-card-layout';
import { generateDailyHoroscope, SIGN_NAMES } from './horoscope-engine';

// Advance widths of the card's own fonts, in thousandths of the size: space to ~, then the em dash and curly apostrophe.
const widths = {
  hook: '234 219 337 444 404 529 765 139 290 290 448 398 234 305 207 305 448 291 373 354 433 374 425 392 440 426 207 222 407 468 407 295 729 605 561 588 636 531 485 633 675 336 317 625 505 742 655 655 532 655 635 470 553 620 599 833 580 535 557 253 305 251 353 363 166 444 451 347 450 357 268 388 455 247 249 412 247 685 475 408 405 421 356 316 301 476 448 628 430 453 344 263 152 264 443 830 190',
  text: '234 257 295 526 418 574 709 147 309 309 448 398 222 323 204 348 477 332 402 392 454 409 465 429 489 465 204 229 407 468 407 336 726 711 582 683 700 547 518 725 762 339 333 653 541 850 732 766 549 766 689 507 640 701 662 918 649 616 602 274 348 274 392 398 213 420 514 420 511 414 305 449 505 266 261 491 265 772 523 486 512 497 374 337 337 501 438 680 440 430 405 289 168 283 443 830 188',
  itemItalic: '234 219 331 441 394 526 760 136 287 287 448 398 231 305 204 305 445 291 369 350 430 374 423 390 440 424 204 222 407 468 407 295 726 603 547 587 628 525 484 632 674 326 304 615 502 739 654 654 522 654 628 467 553 619 597 830 580 533 554 251 305 250 353 363 166 441 445 346 448 352 266 385 452 247 246 414 244 682 472 405 406 419 350 311 299 472 442 625 427 449 344 262 152 263 443 830 188',
};
const letters = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)).join('') + '—’';
const table = (list: string) => new Map(list.split(' ').map((width, index) => [letters[index], Number(width) / 1000]));
const tables = { hook: table(widths.hook), text: table(widths.text), item: table(widths.text), itemItalic: table(widths.itemItalic) };
const measure: Measure = (text, face) => [...text].reduce((sum, letter) => sum + (tables[face].get(letter) ?? 1), 0);

describe('horoscope share card', () => {
  it('fits every reading for two years', () => {
    const seen = new Set<string>();
    for (const sign of SIGN_NAMES) for (let day = 0; day < 730; day++) {
      const date = new Date(Date.UTC(2026, 11, 25 + day)).toISOString().slice(0, 10);
      const reading = generateDailyHoroscope(sign, date);
      const key = reading.headline + reading.body + reading.do.join();
      if (seen.has(key)) continue;
      seen.add(key);
      const layout = layoutHoroscopeCard({ headline: reading.headline, body: reading.body, dos: reading.do, donts: reading.dont }, measure);
      expect(layout, `${sign} ${date}`).not.toBeNull();
      expect(layout!.bottom).toBeLessThanOrEqual(CARD_BOTTOM);
      expect(layout!.hook.lines.join(' ')).toBe(reading.headline);
      expect(reading.body.startsWith(layout!.reading.lines.join(' '))).toBe(true);
    }
  }, 60_000);

  it('shortens a reading only at the end of a sentence', () => {
    for (const excerpt of readingExcerpts('One thing is true. It is small. The rest can wait until morning.')) expect(excerpt).toMatch(/[.!?]$/);
    expect(readingExcerpts('One thing is true. It is small. The rest can wait.', 32)[0]).toBe('One thing is true. It is small.');
  });

  it('refuses a word that cannot fit instead of letting it run off the card', () => {
    expect(wrapBalanced('a'.repeat(200), 274, 20, 'text', measure)).toBeNull();
  });
});
