import { useCallback, useMemo, useRef, useState } from 'react';
import type { PieceColor, PieceSymbol, Square } from '@/domain/chess/types';
import { cn } from '@/lib/cn';
import { PieceGlyph } from './pieces';
import { useBoardLayout } from './useBoardLayout';
import {
  allSquares,
  FILES,
  isLightSquare,
  type Orientation,
  parseFenBoard,
  RANKS,
  squareToPercent,
} from './geometry';

export interface BoardArrow {
  from: Square;
  to: Square;
  color?: string;
}

export interface BoardProps {
  fen: string;
  orientation?: Orientation;
  interactive?: boolean;
  /** Legal destinations for a selected/dragged square. */
  getLegalTargets?: (from: Square) => Square[];
  /** Whether a square's piece can be picked up right now. */
  canSelect?: (from: Square) => boolean;
  /** Whether from->to needs a promotion choice. */
  needsPromotion?: (from: Square, to: Square) => boolean;
  onMove?: (from: Square, to: Square, promotion?: PieceSymbol) => void;
  lastMove?: { from: Square; to: Square } | null;
  checkSquare?: Square | null;
  arrows?: BoardArrow[];
  highlights?: Square[];
  showCoordinates?: boolean;
  showLegalMoves?: boolean;
  showLastMove?: boolean;
  animationMs?: number;
  boardTheme?: string;
}

const THEME_CLASS: Record<string, string> = {
  emerald: 'board-emerald',
  classic: 'board-classic',
  slate: 'board-slate',
  walnut: 'board-walnut',
};

export function Board({
  fen,
  orientation = 'white',
  interactive = false,
  getLegalTargets,
  canSelect,
  needsPromotion,
  onMove,
  lastMove,
  checkSquare,
  arrows = [],
  highlights = [],
  showCoordinates = true,
  showLegalMoves = true,
  showLastMove = true,
  animationMs = 180,
  boardTheme = 'emerald',
}: BoardProps) {
  const pieces = useBoardLayout(fen);
  const [selected, setSelected] = useState<Square | null>(null);
  const [dragging, setDragging] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square; color: PieceColor } | null>(
    null,
  );
  const boardRef = useRef<HTMLDivElement>(null);

  const targets = useMemo<Set<Square>>(() => {
    if (!selected || !getLegalTargets) return new Set();
    return new Set(getLegalTargets(selected));
  }, [selected, getLegalTargets]);

  const occupied = useMemo(() => parseFenBoard(fen), [fen]);

  const tryMove = useCallback(
    (from: Square, to: Square) => {
      if (!onMove) return;
      if (needsPromotion?.(from, to)) {
        const color = occupied.get(from)?.color ?? 'w';
        setPromotion({ from, to, color });
        return;
      }
      onMove(from, to);
    },
    [onMove, needsPromotion, occupied],
  );

  const handleSquareClick = useCallback(
    (sq: Square) => {
      if (!interactive) return;
      if (selected) {
        if (sq === selected) {
          setSelected(null);
          return;
        }
        if (targets.has(sq)) {
          tryMove(selected, sq);
          setSelected(null);
          return;
        }
        // Clicked another of own pieces -> reselect; else deselect.
        if (canSelect?.(sq)) {
          setSelected(sq);
        } else {
          setSelected(null);
        }
        return;
      }
      if (canSelect?.(sq)) setSelected(sq);
    },
    [interactive, selected, targets, tryMove, canSelect],
  );

  const resolvePromotion = (piece: PieceSymbol) => {
    if (promotion) onMove?.(promotion.from, promotion.to, piece);
    setPromotion(null);
    setSelected(null);
  };

  return (
    <div
      ref={boardRef}
      className={cn(
        'relative aspect-square w-full select-none overflow-hidden rounded-md shadow-md',
        THEME_CLASS[boardTheme] ?? THEME_CLASS.emerald,
      )}
      role="grid"
      aria-label="Tablero de ajedrez"
    >
      {/* Square layer */}
      {allSquares().map((sq) => {
        const { x, y } = squareToPercent(sq, orientation);
        const light = isLightSquare(sq);
        const isLast =
          showLastMove && lastMove && (sq === lastMove.from || sq === lastMove.to);
        const isCheck = sq === checkSquare;
        const isHl = highlights.includes(sq);
        return (
          <div
            key={sq}
            role="gridcell"
            onClick={() => handleSquareClick(sq)}
            onDragOver={(e) => {
              if (dragging && targets.has(sq)) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragging && targets.has(sq)) {
                tryMove(dragging, sq);
                setDragging(null);
                setSelected(null);
              }
            }}
            className={cn(
              'absolute',
              light ? 'bg-[var(--sq-light)]' : 'bg-[var(--sq-dark)]',
              isLast && 'after:absolute after:inset-0 after:bg-[var(--hl-last)]',
              isCheck && 'shadow-[inset_0_0_0_9999px_rgba(220,54,54,0.38)]',
              isHl && 'ring-2 ring-inset ring-brand/70',
            )}
            style={{ left: `${x}%`, top: `${y}%`, width: '12.5%', height: '12.5%' }}
          />
        );
      })}

      {/* Coordinates */}
      {showCoordinates && <Coordinates orientation={orientation} />}

      {/* Legal move hints */}
      {showLegalMoves &&
        Array.from(targets).map((sq) => {
          const { x, y } = squareToPercent(sq, orientation);
          const capture = occupied.has(sq);
          return (
            <div
              key={`t-${sq}`}
              className="pointer-events-none absolute flex items-center justify-center"
              style={{ left: `${x}%`, top: `${y}%`, width: '12.5%', height: '12.5%' }}
            >
              {capture ? (
                <span className="absolute inset-[6%] rounded-full ring-[6px] ring-brand/45" />
              ) : (
                <span className="h-[30%] w-[30%] rounded-full bg-brand/40" />
              )}
            </div>
          );
        })}

      {/* Selected highlight */}
      {selected && (
        <SquareOverlay square={selected} orientation={orientation} className="bg-[var(--hl-sel)]" />
      )}

      {/* Piece layer (absolutely positioned, animated via transform) */}
      {pieces.map((p) => {
        const { x, y } = squareToPercent(p.square, orientation);
        const draggable = interactive && (canSelect?.(p.square) ?? false);
        return (
          <div
            key={p.id}
            className={cn(
              'absolute flex items-center justify-center',
              draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-default',
              dragging === p.square && 'opacity-40',
            )}
            style={{
              left: 0,
              top: 0,
              width: '12.5%',
              height: '12.5%',
              transform: `translate(${x / 12.5 * 100}%, ${y / 12.5 * 100}%)`,
              transition: `transform ${animationMs}ms var(--ease-out-expo)`,
              zIndex: dragging === p.square ? 30 : 10,
            }}
            draggable={draggable}
            onDragStart={() => {
              if (draggable) {
                setDragging(p.square);
                setSelected(p.square);
              }
            }}
            onDragEnd={() => setDragging(null)}
            onClick={() => handleSquareClick(p.square)}
          >
            <div className="h-[86%] w-[86%] drop-shadow-sm">
              <PieceGlyph type={p.type} color={p.color} size={undefined} />
            </div>
          </div>
        );
      })}

      {/* Arrows */}
      {arrows.length > 0 && <ArrowLayer arrows={arrows} orientation={orientation} />}

      {/* Promotion picker */}
      {promotion && (
        <PromotionPicker
          color={promotion.color}
          square={promotion.to}
          orientation={orientation}
          onPick={resolvePromotion}
          onCancel={() => {
            setPromotion(null);
            setSelected(null);
          }}
        />
      )}
    </div>
  );
}

function SquareOverlay({
  square,
  orientation,
  className,
}: {
  square: Square;
  orientation: Orientation;
  className?: string;
}) {
  const { x, y } = squareToPercent(square, orientation);
  return (
    <div
      className={cn('pointer-events-none absolute', className)}
      style={{ left: `${x}%`, top: `${y}%`, width: '12.5%', height: '12.5%' }}
    />
  );
}

function Coordinates({ orientation }: { orientation: Orientation }) {
  const files = orientation === 'white' ? FILES : [...FILES].reverse();
  const ranks = orientation === 'white' ? [...RANKS].reverse() : RANKS;
  return (
    <div className="pointer-events-none absolute inset-0 text-[1.4vmin] font-semibold">
      {files.map((f, i) => (
        <span
          key={f}
          className="absolute bottom-0.5 text-[color:var(--coord)] opacity-80"
          style={{ left: `calc(${i * 12.5}% + 0.4vmin)` }}
        >
          {f}
        </span>
      ))}
      {ranks.map((r, i) => (
        <span
          key={r}
          className="absolute right-0.5 text-[color:var(--coord)] opacity-80"
          style={{ top: `calc(${i * 12.5}% + 0.4vmin)` }}
        >
          {r}
        </span>
      ))}
    </div>
  );
}

function ArrowLayer({ arrows, orientation }: { arrows: BoardArrow[]; orientation: Orientation }) {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100">
      <defs>
        <marker id="ah" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto">
          <path d="M0 0 L4 2 L0 4 z" fill="context-stroke" />
        </marker>
      </defs>
      {arrows.map((a, idx) => {
        const from = center(a.from, orientation);
        const to = center(a.to, orientation);
        return (
          <line
            key={idx}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke={a.color ?? 'rgba(32,196,162,0.8)'}
            strokeWidth={1.6}
            strokeLinecap="round"
            markerEnd="url(#ah)"
          />
        );
      })}
    </svg>
  );
}

function center(square: Square, orientation: Orientation): { x: number; y: number } {
  const { x, y } = squareToPercent(square, orientation);
  return { x: x + 6.25, y: y + 6.25 };
}

function PromotionPicker({
  color,
  square,
  orientation,
  onPick,
  onCancel,
}: {
  color: PieceColor;
  square: Square;
  orientation: Orientation;
  onPick: (piece: PieceSymbol) => void;
  onCancel: () => void;
}) {
  const { x } = squareToPercent(square, orientation);
  const pieces: PieceSymbol[] = ['q', 'r', 'b', 'n'];
  // Anchor to the promotion file; drop from the top of the board.
  return (
    <div className="absolute inset-0 z-40 bg-overlay/40" onClick={onCancel}>
      <div
        className="absolute flex flex-col rounded-md bg-surface shadow-lg"
        style={{ left: `${x}%`, top: 0, width: '12.5%' }}
        onClick={(e) => e.stopPropagation()}
      >
        {pieces.map((p) => (
          <button
            key={p}
            onClick={() => onPick(p)}
            className="flex aspect-square items-center justify-center hover:bg-brand-muted"
            aria-label={`Promocionar a ${p}`}
          >
            <PieceGlyph type={p} color={color} size={undefined} />
          </button>
        ))}
      </div>
    </div>
  );
}
