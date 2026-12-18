import { useCallback, useEffect, useState } from 'react';

const KEY = 'skyblock_compact_v1';

/** Compact mode: one small view instead of tabs. Stored locally; the desktop app also resizes its window once. */
export function useCompactMode(): [boolean, (on: boolean) => void] {
  const [compact, setCompactState] = useState(() => localStorage.getItem(KEY) === '1');

  useEffect(() => {
    // Tell the desktop shell on start too, so the minimum window size matches the mode.
    window.skyblockDesktop?.setCompactMode?.(compact);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setCompact = useCallback((on: boolean) => {
    setCompactState(on);
    localStorage.setItem(KEY, on ? '1' : '0');
    window.skyblockDesktop?.setCompactMode?.(on);
  }, []);

  return [compact, setCompact];
}
