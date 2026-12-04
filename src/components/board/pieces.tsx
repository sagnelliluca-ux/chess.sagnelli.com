/**
 * Original "Sagnelli" chess piece set. Flat, geometric, hand-authored on a
 * 45x45 grid. White pieces use a light fill with a dark outline; black pieces a
 * dark fill with a light outline, so both read on any board color. No
 * third-party piece artwork is used.
 */
import type { PieceColor, PieceSymbol } from '@/domain/chess/types';

interface PieceProps {
  color: PieceColor;
  size?: number;
}

function usePalette(color: PieceColor) {
  // Fills chosen for strong contrast in both board themes.
  return color === 'w'
    ? { fill: '#f7f8f6', stroke: '#2a2f33', line: '#2a2f33' }
    : { fill: '#2c3338', stroke: '#0c0f11', line: '#e8edf0' };
}

function Svg({ children, size }: { children: React.ReactNode; size?: number }) {
  return (
    <svg
      viewBox="0 0 45 45"
      width={size ?? '100%'}
      height={size ?? '100%'}
      className="pointer-events-none select-none"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function Pawn({ color, size }: PieceProps) {
  const p = usePalette(color);
  return (
    <Svg size={size}>
      <g fill={p.fill} stroke={p.stroke} strokeWidth={1.5} strokeLinejoin="round">
        <circle cx="22.5" cy="14" r="5.5" />
        <path d="M17 19c-1 1.5-1.6 3-1.6 4.8 0 2.4 1.4 3.6 2.1 5-2.4 1.2-5 3.4-5 7.2h20c0-3.8-2.6-6-5-7.2.7-1.4 2.1-2.6 2.1-5 0-1.8-.6-3.3-1.6-4.8Z" />
        <path d="M11 38h23v2.5H11Z" />
      </g>
    </Svg>
  );
}

export function Rook({ color, size }: PieceProps) {
  const p = usePalette(color);
  return (
    <Svg size={size}>
      <g fill={p.fill} stroke={p.stroke} strokeWidth={1.5} strokeLinejoin="round">
        <path d="M11 11h4v3h4v-3h5v3h4v-3h4v7l-3 3v12l3 3v2.5H11V37l3-3V22l-3-3Z" />
        <path d="M14 22h17v12H14Z" fill="none" stroke={p.line} strokeWidth={1} />
        <path d="M9 40h27v2.5H9Z" />
      </g>
    </Svg>
  );
}

export function Knight({ color, size }: PieceProps) {
  const p = usePalette(color);
  return (
    <Svg size={size}>
      <g fill={p.fill} stroke={p.stroke} strokeWidth={1.5} strokeLinejoin="round">
        <path d="M21 10c4 .5 10 3 11.5 10.5C34 29 33 33 33.5 37H15c0-5 3.5-7.5 6.5-10.5 1.5-1.5 2-3 1-4l-4 4.5-3-1 .5-3-3 1.5-1.5-2.5c2-3 4.5-5 7-7l-.5-2.5Z" />
        <circle cx="17" cy="19.5" r="1.1" fill={p.line} stroke="none" />
        <path d="M12 40h24v2.5H12Z" />
      </g>
    </Svg>
  );
}

export function Bishop({ color, size }: PieceProps) {
  const p = usePalette(color);
  return (
    <Svg size={size}>
      <g fill={p.fill} stroke={p.stroke} strokeWidth={1.5} strokeLinejoin="round">
        <circle cx="22.5" cy="9.5" r="2.3" />
        <path d="M22.5 12c4 2.5 6.5 6 6.5 10 0 3-1.5 5-3 6.5h-7c-1.5-1.5-3-3.5-3-6.5 0-4 2.5-7.5 6.5-10Z" />
        <path d="M19.5 18.5h6M22.5 15.5v6" stroke={p.line} strokeWidth={1.1} fill="none" />
        <path d="M15 29h15c0 2-1.5 3.2-3 3.8 1.8.7 3.5 2 3.5 4.2H14.5c0-2.2 1.7-3.5 3.5-4.2-1.5-.6-3-1.8-3-3.8Z" />
        <path d="M12 40h21v2.5H12Z" />
      </g>
    </Svg>
  );
}

export function Queen({ color, size }: PieceProps) {
  const p = usePalette(color);
  return (
    <Svg size={size}>
      <g fill={p.fill} stroke={p.stroke} strokeWidth={1.5} strokeLinejoin="round">
        <path d="M9 16l3.5 4 2.5-7 3 8 2.5-9 2.5 9 3-8 2.5 7 3.5-4-2 18H11Z" />
        <circle cx="9" cy="14.5" r="2" />
        <circle cx="36" cy="14.5" r="2" />
        <circle cx="22.5" cy="11.5" r="2" />
        <path d="M11 34h23c0 2-1.5 3-3 3.6H14c-1.5-.6-3-1.6-3-3.6Z" />
        <path d="M10 40h25v2.5H10Z" />
      </g>
    </Svg>
  );
}

export function King({ color, size }: PieceProps) {
  const p = usePalette(color);
  return (
    <Svg size={size}>
      <g fill={p.fill} stroke={p.stroke} strokeWidth={1.5} strokeLinejoin="round">
        <path d="M22.5 5v6M19.5 8h6" stroke={p.stroke} strokeWidth={1.8} fill="none" />
        <path d="M22.5 12c3.5 0 6 2.5 6 5.5 0 2-1 3.5-2 4.5l3-1c3 0 5 2 5 5 0 4-5 6-11 6s-11-2-11-6c0-3 2-5 5-5l3 1c-1-1-2-2.5-2-4.5 0-3 2.5-5.5 6-5.5Z" />
        <path d="M11 37h23c0 1.8-1.5 2.8-3 3.3H14c-1.5-.5-3-1.5-3-3.3Z" />
        <path d="M10 41h25v2.5H10Z" />
      </g>
    </Svg>
  );
}

const MAP: Record<PieceSymbol, (p: PieceProps) => JSX.Element> = {
  p: Pawn,
  r: Rook,
  n: Knight,
  b: Bishop,
  q: Queen,
  k: King,
};

export function PieceGlyph({
  type,
  color,
  size,
}: {
  type: PieceSymbol;
  color: PieceColor;
  size?: number;
}) {
  const Component = MAP[type];
  return <Component color={color} size={size} />;
}
