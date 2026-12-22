export type Caption = { start: number; end: number; text: string };

// Authors may time each line with a seconds offset. Plain transcripts share
// the available time evenly when the author hasn't provided timestamps.
export function captionCues(description: string, duration: number): Caption[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const lines = description.trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const entries = lines.map(line => /^\[(\d{1,2}(?:\.\d{1,3})?)\]\s+(.+)$/.exec(line));
  const timed = entries.every((match, i) => match && +match[1] < duration && (!i || +match[1] > +entries[i - 1]![1]));
  return lines.map((line, i) => ({
    start: timed ? +entries[i]![1] : duration * i / lines.length,
    end: timed ? entries[i + 1] ? +entries[i + 1]![1] : duration : duration * (i + 1) / lines.length,
    text: timed ? entries[i]![2] : line,
  }));
}

export function mediaDescriptions(input: unknown, count: number): string[] | null {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length !== count ||
      !input.every(value => typeof value === 'string' && value.length <= 1000)) return null;
  return input.map(value => value.trim());
}
