import { useEffect, useRef, useState } from 'react';
import { addressOf, readAddress, titleOf, type Selection } from './lib/address';
import { hosted } from './lib/config';

const describePage = () => { document.title = titleOf(window.location); };

/** The challenge and mode on screen. The address decides, including after Back and Forward. */
export function useSelection(onTravel: () => void) {
  const [selection, setSelection] = useState<Selection>(() => readAddress(window.location, hosted));
  const travelRef = useRef(onTravel);
  travelRef.current = onTravel;

  useEffect(() => {
    describePage();
    const travel = () => {
      describePage();
      setSelection(readAddress(window.location, hosted));
      travelRef.current();
    };
    window.addEventListener('popstate', travel);
    return () => window.removeEventListener('popstate', travel);
  }, []);

  const select = (next: Selection, address = addressOf(next, hosted)) => {
    // Choosing the current game again adds no step to Back.
    if (next.game === selection.game && next.mode === selection.mode) window.history.replaceState(null, '', address);
    else window.history.pushState(null, '', address);
    describePage();
    setSelection(next);
  };

  return { ...selection, select };
}
