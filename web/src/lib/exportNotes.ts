import { pct } from './format';
import type { GoodsBlock } from './types';

export const exportGdpNote =
  'In some countries, exports can be worth more than GDP. How is that possible? Exports count the full sale price of goods. GDP counts only the value added in the country. For example, if a factory imports $60 worth of parts and sells a finished bicycle abroad for $100, that’s $100 in exports but only $40 in GDP.';

export const productNote = 'Each product group has a four-digit Harmonized System (HS) code. We shorten the product names for readability.';

const partsNote = 'These figures show sales abroad. They don’t tell us where the parts were made.';

/** The chart and profile use the same warning, without giving away the answer. */
export function exportWarning(g: GoodsBlock): string {
  const notes = [];
  if (g.vs != null) {
    const aircraft = g.items.some(([code]) => code === '8802');
    const vessels = g.items.some(([code]) => code.startsWith('89'));
    const subject = aircraft && vessels ? 'Aircraft and vessels' : aircraft ? 'Aircraft' : 'Ships and boats';
    notes.push(`${subject} make up ${pct(g.vs * 100)} of goods exports. A sale abroad can count where they’re registered, even if they were built elsewhere.`);
  }
  if (g.aps != null) notes.push(`Aircraft parts make up ${pct(g.aps * 100)} of goods exports. ${partsNote}`);
  return notes.join(' ');
}

/** Smaller shares can still be prominent tiles, for example cargo ships in Panama. */
export function exportItemNote(code: string): string {
  if (code === '8807') return partsNote;
  if (code === '8802' || code.startsWith('89')) {
    const subject = code === '8802' ? 'An aircraft' : 'A vessel';
    return `${subject} sold abroad can count as an export of the country where it was registered, even if it was built elsewhere.`;
  }
  return '';
}
