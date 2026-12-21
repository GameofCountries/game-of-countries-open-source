import type { GameData, ProfileData, WorldData } from './types';

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, init);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return (await r.json()) as T;
}

export async function loadGame(): Promise<GameData> {
  // During rollout the new scripts can meet the cached two-game file. Both menus
  // need the bank, so retry once before showing the usual reload screen.
  const path = __GAME_FILES__.game;
  const hasBank = (data: GameData) => Array.isArray(data?.compare) && data.compare.length > 0;
  const game = await getJson<GameData>(path);
  if (hasBank(game)) return game;
  const fresh = await getJson<GameData>(path, { cache: 'reload' });
  if (!hasBank(fresh)) throw new Error('Missing Compare questions');
  return fresh;
}

export const loadProfile = () => getJson<ProfileData>(__GAME_FILES__.profile);
export const loadWorld = () => getJson<WorldData>(__GAME_FILES__.world);
