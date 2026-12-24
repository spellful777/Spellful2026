const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
/** One plain line from a stored reply. The client renders it as text, never as HTML. */
export function voiceText(body: string) {
  const text = body.replace(/<[^>]*>/g, ' ').replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_all, name: string) => entities[name]!)
    .replace(/\bhttps?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim();
  const letters = Array.from(text);
  return letters.length > 140 ? letters.slice(0, 139).join('').trimEnd() + '…' : text;
}
