import { useEffect, useRef } from 'react';
import { useGameStore } from './gameStore';

/**
 * Drives the chess clock while a game is live. Uses wall-clock deltas so the
 * countdown stays accurate even if the interval is throttled; pauses when the
 * game is not in progress or the clock is unlimited.
 */
export function useGameClock() {
  const phase = useGameStore((s) => s.phase);
  const unlimited = useGameStore((s) => s.clock.unlimited);
  const tick = useGameStore((s) => s.tick);
  const last = useRef<number>(Date.now());

  useEffect(() => {
    if (phase !== 'playing' || unlimited) return;
    last.current = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const delta = now - last.current;
      last.current = now;
      tick(delta);
    }, 200);
    return () => window.clearInterval(id);
  }, [phase, unlimited, tick]);
}
