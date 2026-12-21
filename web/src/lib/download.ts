import type { SaveFile } from './storage';

// Keep the guide outside data so existing importers ignore it. Only exported text needs it.
export function statisticsText({ app, format, exported, data }: SaveFile): string {
  const editingGuide = {
    'Before editing': 'Keep the original. Import replaces all progress, including unfinished games.',
    'Where to edit': 'Under data, edit the stats sections for chart games or compare:free for Compare. Keep the commas and brackets.',
    'Free play': 'stats:exports:free is Exports. stats:power:free is Electricity mix.',
    'played and won': 'played counts all finished rounds, including losses. won counts solves.',
    dist: 'Wins in 1 to 6 guesses, in order. The six counts must add up to won.',
    Example: 'For a missing four-guess win, add 1 to played, won and the fourth number in dist. If it already counted as a loss, leave played alone.',
    Compare: 'played and correct count picks. A miss resets streak to zero. Keep streak at or below best, and best at or below correct. Leave question IDs, order, pick and flipped unchanged.',
    'Other chart fields': 'Leave streak, maxStreak and lastPuzzle at 0 for Free play.',
  };
  const stats: SaveFile['data'] = {};
  for (const key of ['stats:exports:free', 'stats:power:free']) {
    if (Object.hasOwn(data, key)) stats[key] = data[key];
  }
  // Keep the six guess counts together so players can count across the row.
  return JSON.stringify({ app, format, exported, editingGuide, data: { ...stats, ...data } }, null, 2)
    .replace(/"dist": \[([\d,\s]+)\]/g, (_, counts: string) => `"dist": [${counts.trim().replace(/,\s+/g, ', ')}]`);
}
