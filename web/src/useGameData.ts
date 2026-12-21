import { useCallback, useEffect, useRef, useState } from 'react';
import { loadGame, loadProfile, loadWorld } from './lib/data';
import type { GameData } from './lib/types';

// Keep the map and profile downloads out of the way of the first clue. Repeated
// requests for the same data reuse any pending download.
function useExtra<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const started = useRef(false);
  const request = useCallback(() => {
    if (started.current) return;
    started.current = true;
    setFailed(false);
    load().then(setData).catch(() => {
      started.current = false;
      setFailed(true);
    });
  }, [load]);
  return { data, failed, request };
}

export function useGameData() {
  const [data, setData] = useState<GameData | null>(null);
  const [failed, setFailed] = useState(false);
  const world = useExtra(loadWorld);
  const profile = useExtra(loadProfile);

  useEffect(() => {
    loadGame().then(setData).catch((error) => {
      console.error('Game data failed to load:', error);
      setFailed(true);
    });
  }, []);

  return { data, failed, world, profile };
}
