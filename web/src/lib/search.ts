import type { Country } from './types';

export function norm(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface Match {
  c: Country;
  alias?: string;
}

/** Name prefix first, then alias prefix, then a word or substring match. */
export function search(q: string, list: Country[], limit = 8): Match[] {
  const n = norm(q);
  if (!n) return [];
  const a: Match[] = [];
  const b: Match[] = [];
  const c2: Match[] = [];
  for (const c of list) {
    const nm = norm(c.name);
    if (nm.startsWith(n)) {
      a.push({ c });
      continue;
    }
    const al = c.al.find((x) => norm(x).startsWith(n));
    if (al) {
      b.push({ c, alias: al });
      continue;
    }
    if (nm.includes(' ' + n) || (n.length > 2 && nm.includes(n))) c2.push({ c });
  }
  return [...a, ...b, ...c2].slice(0, limit);
}

/** The country whose name or alias matches exactly, ignoring case, accents and punctuation. */
export function exact(q: string, list: Country[]): Country | null {
  const n = norm(q);
  if (!n) return null;
  return list.find((c) => norm(c.name) === n) ?? list.find((c) => c.al.some((x) => norm(x) === n)) ?? null;
}
