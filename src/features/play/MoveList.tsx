import { useEffect, useRef } from 'react';
import type { VerboseMove } from '@/domain/chess/types';
import { cn } from '@/lib/cn';

/**
 * Two-column move list (white | black) with the current ply highlighted.
 * Clicking a move navigates history. Auto-scrolls to the active move.
 */
export function MoveList({
  history,
  currentPly,
  onSelect,
}: {
  history: VerboseMove[];
  currentPly: number;
  onSelect: (ply: number) => void;
}) {
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [currentPly]);

  const rows = Array.from({ length: Math.ceil(history.length / 2) }, (_, r) => {
    const i = r * 2;
    return {
      num: r + 1,
      white: history[i],
      black: history[i + 1],
      wPly: i + 1,
      bPly: i + 2,
    };
  });

  if (history.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-4 text-center text-xs text-fg-subtle">
        Los movimientos aparecerán aquí.
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto px-1 py-1 text-sm">
      {rows.map((row) => (
        <div key={row.num} className="flex items-stretch">
          <span className="w-8 shrink-0 select-none py-1 pr-1 text-right text-xs tabular-nums text-fg-subtle">
            {row.num}.
          </span>
          <MoveCell
            move={row.white}
            ply={row.wPly}
            active={currentPly === row.wPly}
            onSelect={onSelect}
            activeRef={currentPly === row.wPly ? activeRef : undefined}
          />
          <MoveCell
            move={row.black}
            ply={row.bPly}
            active={currentPly === row.bPly}
            onSelect={onSelect}
            activeRef={currentPly === row.bPly ? activeRef : undefined}
          />
        </div>
      ))}
    </div>
  );
}

function MoveCell({
  move,
  ply,
  active,
  onSelect,
  activeRef,
}: {
  move?: VerboseMove;
  ply: number;
  active: boolean;
  onSelect: (ply: number) => void;
  activeRef?: React.RefObject<HTMLButtonElement>;
}) {
  if (!move) return <span className="flex-1" />;
  return (
    <button
      ref={activeRef}
      onClick={() => onSelect(ply)}
      className={cn(
        'flex-1 rounded px-2 py-1 text-left font-medium tabular-nums transition-colors',
        active ? 'bg-brand-muted text-brand' : 'text-fg hover:bg-surface-2',
      )}
    >
      {move.san}
    </button>
  );
}
