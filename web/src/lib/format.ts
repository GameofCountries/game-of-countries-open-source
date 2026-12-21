export function money(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e12) return '$' + (v / 1e12).toFixed(2) + ' tn';
  if (a >= 1e10) return '$' + (v / 1e9).toFixed(0) + ' bn';
  if (a >= 1e9) return '$' + (v / 1e9).toFixed(1) + ' bn';
  if (a >= 1e8) return '$' + Math.round(v / 1e6) + ' m';
  if (a >= 1e6) return '$' + (v / 1e6).toFixed(1) + ' m';
  return '$' + Math.round(v / 1e3) + ' k';
}

export function pct(v: number): string {
  // A share just under 100 never reads "100%" next to another source's "<1%".
  if (v >= 99.5 && v < 100) return '>99%';
  if (v >= 10) return Math.round(v) + '%';
  if (v >= 1) return v.toFixed(1) + '%';
  if (v > 0) return '<1%';
  return '0%';
}

/** Difference between two shares, measured in percentage points. */
export function pointChange(change: number | undefined, year: number): string {
  const since = `since ${year - 10}`;
  if (change == null) return `No comparison for ${year - 10}`;
  if (change === 0) return `Unchanged ${since}`;
  const magnitude = Math.abs(change);
  const amount = magnitude < 0.05 ? 'less than 0.1' : magnitude.toFixed(1);
  return `${change > 0 ? 'Up' : 'Down'} ${amount} percentage ${amount === '1.0' || magnitude < 0.05 ? 'point' : 'points'} ${since}`;
}

export function twh(v: number): string {
  if (v >= 100) return Math.round(v).toLocaleString('en-US');
  if (v >= 1) return v.toFixed(1);
  return v.toFixed(2);
}

export function people(p: number): string {
  if (p >= 1e9) return (p / 1e9).toFixed(2) + ' billion';
  if (p >= 1e8) return Math.round(p / 1e6).toLocaleString('en-US') + ' million';
  if (p >= 1e6) return (p / 1e6).toFixed(1) + ' million';
  return Math.round(p / 1e3).toLocaleString('en-US') + ' thousand';
}

export function usd(v: number): string {
  return '$' + Math.round(v).toLocaleString('en-US');
}

export function km(v: number): string {
  return Math.round(v).toLocaleString('en-US') + ' km';
}

/** Lower-case the first letter unless the word looks like a name or acronym. */
/** "a", "a and b", "a, b and c". */
export function listAnd(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function lc(s: string): string {
  return /^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

export function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const THE = /^(United States|United Kingdom|United Arab|Netherlands|Philippines|Bahamas|Gambia|Maldives|Marshall|Solomon|Comoros|Seychelles|Czech Republic|Dominican Republic|Central African|Democratic Republic|Republic of|Congo|Holy See)/;
export function the(name: string): string {
  return THE.test(name) ? 'the ' + name : name;
}

export function poss(name: string): string {
  return name.endsWith('s') ? name + '’' : name + '’s';
}

/** First clause of an official HS description, kept readable. */
export function shortDesc(t: string, max = 110): string {
  let s = String(t || '').trim();
  if (s.length > max) {
    const k = s.lastIndexOf(',', max);
    s = k > 40 ? s.slice(0, k) : s.slice(0, max) + '…';
  }
  return s.replace(/[.,:;]\s*$/, '');
}

// Years: the reference year (data.year) is stated once; a figure shows its year only when it differs.
let baseYear = 0;
export function setBaseYear(y: number): void {
  baseYear = y;
}
/** The year if it differs from the reference year, else ''. */
export function yr(y: number | null | undefined): string {
  return y == null || y === baseYear ? '' : String(y);
}
/** ", 2019" if the year differs from the reference year, else ''. */
export const yrc = (y: number | null | undefined): string => (yr(y) ? `, ${y}` : '');
/** " (2019)" if the year differs from the reference year, else ''. */
export const yrp = (y: number | null | undefined): string => (yr(y) ? ` (${y})` : '');
/** " in 2019" if the year differs from the reference year, else ''. */
export const yri = (y: number | null | undefined): string => (yr(y) ? ` in ${y}` : '');

/** Soft hyphens at likely syllable breaks in words of 6 letters or more, with at least 3 letters on each side,
 *  so a narrow tile breaks "Dia-monds" or "plas-tics", never "chemica-ls". A break goes before a consonant that
 *  follows a vowel and precedes one (V-CV), or between two consonants after a vowel (VC-CV), except inside
 *  ch, ck, gh, ph, qu, sh, th, wh. Browsers without English hyphenation data honour soft hyphens too. */
const VOWEL = /[aeiouyàáâäãåæèéêëìíîïòóôöõøùúûü]/i;
const KEEP = new Set(['ch', 'ck', 'gh', 'ph', 'qu', 'sh', 'th', 'wh']);
export const softHyphens = (s: string) =>
  s.replace(/\p{L}{6,}/gu, (w) => {
    const c = [...w];
    const v = (i: number) => i >= 0 && i < c.length && VOWEL.test(c[i]);
    let out = c[0];
    for (let i = 1; i < c.length; i++) {
      const room = i >= 3 && c.length - i >= 3;
      const vcv = v(i - 1) && !v(i) && v(i + 1);
      const vccv = v(i - 2) && !v(i - 1) && !v(i) && v(i + 1) && !KEEP.has((c[i - 1] + c[i]).toLowerCase());
      out += (room && (vcv || vccv) ? '\u00AD' : '') + c[i];
    }
    return out;
  });

/** Display figures: a narrow no-break space between a number and its unit ("$15 bn", "8.8 TWh"), so the mono
 *  font's wide space does not split value from unit. */
export const tight = (s: string) => s.replace(/(\d) (?=[A-Za-z$€%])/g, '$1 ');
