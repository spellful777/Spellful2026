// Match the widget's local calendar day, including on either side of DST.
// This featured card is independent of a user's shuffled deck.
export function dailyTarotId(date: Date): number {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  return ((day * 17) % 78 + 78) % 78;
}
