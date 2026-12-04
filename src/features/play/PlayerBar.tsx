import type { PieceColor, PieceSymbol } from '@/domain/chess/types';
import { PieceGlyph } from '@/components/board/pieces';
import { formatClock } from '@/domain/chess/clock';
import { cn } from '@/lib/cn';

export function PlayerBar({
  name,
  subtitle,
  color,
  clockMs,
  unlimited,
  active,
  lostPieces,
  advantage,
}: {
  name: string;
  subtitle?: string;
  color: PieceColor;
  clockMs: number;
  unlimited: boolean;
  active: boolean;
  lostPieces: PieceSymbol[];
  advantage: number;
}) {
  const low = !unlimited && clockMs < 20_000;
  return (
    <div className="flex items-center justify-between gap-3 rounded-md bg-surface-2 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border',
            color === 'w' ? 'bg-[#f7f8f6]' : 'bg-[#2c3338]',
          )}
        >
          <span className="h-6 w-6">
            <PieceGlyph type="k" color={color} />
          </span>
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-fg">{name}</p>
          <div className="flex items-center gap-1 text-fg-subtle">
            {subtitle && <span className="text-[11px]">{subtitle}</span>}
            <CapturedRow pieces={lostPieces} color={color === 'w' ? 'b' : 'w'} />
            {advantage > 0 && <span className="text-[11px] font-medium text-fg-muted">+{advantage}</span>}
          </div>
        </div>
      </div>
      {!unlimited && (
        <div
          className={cn(
            'rounded-md px-3 py-1 font-mono text-lg font-semibold tabular-nums transition-colors',
            active ? 'bg-fg text-bg' : 'bg-surface-3 text-fg-muted',
            low && active && 'bg-danger text-white',
          )}
        >
          {formatClock(clockMs)}
        </div>
      )}
    </div>
  );
}

function CapturedRow({ pieces, color }: { pieces: PieceSymbol[]; color: PieceColor }) {
  if (pieces.length === 0) return null;
  const order: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
  const sorted = [...pieces].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return (
    <span className="flex items-center">
      {sorted.map((p, i) => (
        <span key={i} className="-ml-0.5 h-3.5 w-3.5 first:ml-0">
          <PieceGlyph type={p} color={color} />
        </span>
      ))}
    </span>
  );
}
