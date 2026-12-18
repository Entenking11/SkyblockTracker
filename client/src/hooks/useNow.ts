import { useEffect, useState } from 'react';

type Listener = (nowMs: number) => void;

const listeners = new Set<Listener>();
let sharedTimer: ReturnType<typeof setInterval> | null = null;
let sharedDomListenersAttached = false;

function broadcastNow(): void {
  const now = Date.now();
  for (const listener of listeners) {
    listener(now);
  }
}

function attachGlobalTick(): void {
  if (!sharedTimer) {
    // Countdowns nobody can see don't need re-rendering; visibilitychange catches up on return.
    sharedTimer = setInterval(() => {
      if (!document.hidden) broadcastNow();
    }, 1000);
  }
  if (!sharedDomListenersAttached && typeof window !== 'undefined') {
    sharedDomListenersAttached = true;
    window.addEventListener('focus', broadcastNow);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        broadcastNow();
      }
    });
  }
}

function detachGlobalTickIfIdle(): void {
  if (listeners.size === 0 && sharedTimer) {
    clearInterval(sharedTimer);
    sharedTimer = null;
  }
}

/**
 * Local live clock hook for ticking countdowns without causing full-app rerenders.
 */
export function useNow(intervalMs = 1000): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (intervalMs === 1000) {
      listeners.add(setNowMs);
      attachGlobalTick();
      return () => {
        listeners.delete(setNowMs);
        detachGlobalTickIfIdle();
      };
    }

    const id = setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return nowMs;
}
