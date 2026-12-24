import { validateUsernameFormat } from './username-rules';
// Four letters at most, so any pair leaves room for three digits inside the twelve-character limit.
const first = ['Moss', 'Moon', 'Sage', 'Fern', 'Star', 'Rune', 'Ivy', 'Dusk', 'Dawn', 'Mist', 'Rain', 'Ash', 'Oak', 'Elm', 'Wolf', 'Owl', 'Crow', 'Luna', 'Nova', 'Opal', 'Jade', 'Ruby', 'Salt', 'Snow', 'Wild', 'Mint'];
const last = ['Song', 'Root', 'Glow', 'Wing', 'Veil', 'Wren', 'Leaf', 'Moth', 'Hare', 'Lore', 'Path', 'Bell', 'Tide', 'Vale', 'Wood', 'Fire', 'Seed', 'Echo', 'Wand', 'Cup'];

/** An editable starting name that always fits the 3–12 letter-and-digit rule. */
export function suggestUsername(random: () => number = Math.random): string {
  const pick = (list: string[]) => list[Math.floor(random() * list.length)]!;
  const digits = () => String(Math.floor(random() * 900) + 100);
  const name = pick(first) + pick(last) + digits();
  return validateUsernameFormat(name) ? 'Moon' + 'Moth' + digits() : name;
}
