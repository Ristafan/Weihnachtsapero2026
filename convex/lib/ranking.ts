/**
 * FR-33 competition ranking: points descending, ties share a place
 * (1, 2, 2, 4) and are sorted alphabetically within the tie.
 */
export function rank<T extends { name: string; points: number }>(items: T[]): (T & { place: number })[] {
  const sorted = [...items].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "de-CH"));
  const out: (T & { place: number })[] = [];
  sorted.forEach((item, i) => {
    const place = i > 0 && item.points === sorted[i - 1].points ? out[i - 1].place : i + 1;
    out.push({ ...item, place });
  });
  return out;
}
