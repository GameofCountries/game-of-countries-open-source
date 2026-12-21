/**
 * Short HS6 product names for the detail view. Official HS6 text reads "Heading; detail, qualifiers (asides)".
 * The detail is shown under its HS4 heading, so the heading word is dropped when that heading already names it.
 * Hand-written names in data/reference/hs6_short_names.csv win over this rule (see loadHs6Overrides).
 */
import fs from 'node:fs';
const NOISE = /^(n\.e\.c\.|n\.e\.s\.|not elsewhere|other than|excluding|excl\.|whether or not|not containing|containing|of a kind|for use|in item|of heading|of subheading|heading|subheading|but not|not further|including|includes|neither|nor\b|of a (weight|width|thickness)|weighing|width|thickness)/i;
const STATE = /^(fresh or chilled|fresh|chilled|frozen|dried|salted|smoked|live|raw|crude|vulcanised|synthetic|natural|cooked|prepared|preserved)$/i;
const HS_REF = /\b\d{4}(\.\d+)?\b/;
const TAIL = /\s+(n\.e\.c\.|n\.e\.s\.|excluding|other than|whether or not|not containing|of heading|of subheading|in heading|in item)\b.*$/i;
const PLAIN = [
  [/compression-ignition internal combustion piston engines?/gi, 'diesel engine'],
  [/spark-ignition internal combustion (reciprocating )?piston engines?/gi, 'petrol engine'],
  [/knitted or crocheted/gi, 'knit'],
  [/men's or boys'/gi, "men's"],
  [/women's or girls'/gi, "women's"],
  [/,? of textile materials/gi, ''],
  [/parts thereof/gi, 'parts'],
  [/machines and apparatus of a kind used solely or principally for the manufacture of/gi, 'machines for making'],
  [/of a kind used solely or principally (with|for|in)/gi, 'for'],
  [/ or of electronic integrated circuits/gi, ' or chips'],
];
export function shortHs6(text, parent = '', max = 56, budget = 34) {
  let s = String(text || '').replace(/\s+/g, ' ').trim();
  for (const [re, to] of PLAIN) s = s.replace(re, to);
  for (let i = 0; i < 3; i++) s = s.replace(/\s*\([^()]*\)/g, '');
  const parts = s.split(';').map((x) => x.trim()).filter(Boolean);
  const head = parts.length > 1 ? parts[0].split(',')[0].trim() : '';
  const body = parts.length > 1 ? parts.slice(1).join(', ') : parts[0] || s;
  const kept = [];
  for (const b of body.split(/,\s*/).map((x) => x.trim()).filter(Boolean)) {
    if (NOISE.test(b) || HS_REF.test(b) || /^fish meat\b/i.test(b)) continue;
    const cut = b.replace(TAIL, '').replace(/\s+(of|for|with|and|or|in|to|by)$/i, '').trim();
    if (cut) kept.push(cut);
    if (kept.join(', ').length > budget) break;
  }
  // "Frozen, Alaska pollock" reads better as "Alaska pollock, frozen".
  if (kept.length > 1 && STATE.test(kept[0])) kept.push(kept.shift().toLowerCase());
  let detail = kept.join(', ');
  const p = parent.toLowerCase();
  const named = !head || head.toLowerCase().split(/[^a-z]+/).some((w) => w.length >= 4 && p.includes(w.slice(0, 5)));
  let out;
  if (!detail) out = head ? 'Other ' + head.toLowerCase() : parts[0] || s;
  else if (named) out = detail;
  else out = head + ', ' + detail.charAt(0).toLowerCase() + detail.slice(1);
  if (out.length > max) {
    const floor = named || !detail ? 15 : head.length + 2 + Math.min(kept[0].length, max - head.length - 2);
    const k = out.lastIndexOf(',', max);
    out = k >= floor ? out.slice(0, k) : out.slice(0, max - 2).replace(/\s+\S*$/, '') + '…';
  }
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** Short names for every HS6 code, falling back to longer text where siblings would read the same. */
export function shortHs6All(hs6, hs4) {
  const out = {};
  const name = (c, max, budget) => shortHs6(hs6[c], hs4[c.slice(0, 4)] || '', max, budget);
  const codes = Object.keys(hs6);
  for (const c of codes) out[c] = name(c, 56, 34);
  for (const [max, budget] of [[80, 60], [110, 100]]) {
    const seen = {};
    for (const c of codes) (seen[c.slice(0, 4) + '|' + out[c]] ||= []).push(c);
    for (const group of Object.values(seen)) if (group.length > 1) for (const c of group) out[c] = name(c, max, budget);
  }
  return out;
}

/** Reads data/reference/hs6_short_names.csv (hs6,short_name; names with commas are double-quoted). */
export function loadHs6Overrides(file) {
  const out = {};
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).slice(1);
  for (const line of lines) {
    const m = line.match(/^(\d{6}),(?:"((?:[^"]|"")*)"|(.*))$/);
    if (m) out[m[1]] = (m[2] !== undefined ? m[2].replace(/""/g, '"') : m[3]).trim();
  }
  return out;
}
