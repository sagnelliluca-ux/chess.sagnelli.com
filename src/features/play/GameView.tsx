import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Board } from '@/components/board/Board';
import { ChessGame } from '@/domain/chess/ChessGame';
import type { PieceColor, PieceSymbol, Square } from '@/domain/chess/types';
import { useGameStore } from './gameStore';
import { useGameClock } from './useGameClock';
import { PlayerBar } from './PlayerBar';
import { MoveList } from './MoveList';
import { ResultBanner } from './ResultBanner';
import { capturedFromFen } from './capturedMaterial';
import { useProfileStore } from '@/stores/profileStore';
import { useEngineStore } from '@/features/engine/engineStore';
import { Button, Tooltip, toast } from '@/components/ui';
import {
  IconFlip,
  IconFlag,
  IconHandshake,
  IconChevronLeft,
  IconChevronRight,
  IconChevronsLeft,
  IconChevronsRight,
} from '@/components/icons';
import { botDescriptor } from '@/features/bots/botProfile';
import { t } from '@/i18n';
import { cn } from '@/lib/cn';

export function GameView() {
  useGameClock();
  const navigate = useNavigate();
  const tr = t();
  const settings = useProfileStore((s) => s.settings);
  const engineState = useEngineStore((s) => s.play);

  const {
    fen,
    history,
    viewPly,
    orientation,
    humanColor,
    bot,
    mode,
    clock,
    lastMove,
    checkSquare,
    phase,
    thinking,
    result,
    termination,
    openingName,
    savedGameId,
  } = useGameStore();

  const playHumanMove = useGameStore((s) => s.playHumanMove);
  const resign = useGameStore((s) => s.resign);
  const agreeDraw = useGameStore((s) => s.agreeDraw);
  const newGame = useGameStore((s) => s.newGame);
  const flip = useGameStore((s) => s.flip);
  const navigateHistory = useGameStore((s) => s.navigate);

  const isLive = viewPly === history.length;
  const viewGame = useMemo(() => new ChessGame(fen), [fen]);
  const turn = viewGame.turn();

  const canSelect = (sq: Square): boolean => {
    if (!isLive || phase !== 'playing' || thinking) return false;
    const piece = viewGame.pieceAt(sq);
    if (!piece) return false;
    if (piece.color !== turn) return false;
    if (mode === 'bot' && humanColor) return piece.color === colorToPiece(humanColor);
    return true; // local: either side may move on its turn
  };

  const getLegalTargets = (from: Square): Square[] => viewGame.legalDestinations(from);
  const needsPromotion = (from: Square, to: Square): boolean => viewGame.needsPromotion(from, to);

  const onMove = (from: Square, to: Square, promotion?: PieceSymbol) =>
    playHumanMove(from, to, promotion);

  const captured = useMemo(() => capturedFromFen(fen), [fen]);

  const whiteName =
    mode === 'local' ? 'Blancas' : humanColor === 'white' ? 'Jugador' : (bot?.name ?? 'Bot');
  const blackName =
    mode === 'local' ? 'Negras' : humanColor === 'black' ? 'Jugador' : (bot?.name ?? 'Bot');
  const botSub = bot ? botDescriptor(bot.targetElo, bot.style) : undefined;

  const topColor: PieceColor = orientation === 'white' ? 'b' : 'w';
  const bottomColor: PieceColor = orientation === 'white' ? 'w' : 'b';

  const barFor = (color: PieceColor) => (
    <PlayerBar
      name={color === 'w' ? whiteName : blackName}
      subtitle={mode === 'bot' && bot && humanColor !== (color === 'w' ? 'white' : 'black') ? botSub : undefined}
      color={color}
      clockMs={color === 'w' ? clock.whiteMs : clock.blackMs}
      unlimited={clock.unlimited}
      active={phase === 'playing' && turn === color}
      lostPieces={color === 'w' ? captured.whiteLost : captured.blackLost}
      advantage={
        color === 'w'
          ? Math.max(0, captured.whiteAdvantage)
          : Math.max(0, -captured.whiteAdvantage)
      }
    />
  );

  const offerDraw = () => {
    if (mode === 'local') {
      agreeDraw();
      return;
    }
    // Bot accepts a draw only in a roughly equal, non-trivial position.
    const equalish = Math.abs(captured.whiteAdvantage) <= 1 && history.length >= 30;
    if (equalish) agreeDraw();
    else toast.info('El motor rechaza las tablas', 'La posición no está equilibrada.');
  };

  const confirmResign = () => {
    if (!settings?.confirmResign || window.confirm(tr.common.confirmResign)) resign();
  };

  return (
    <div className="flex h-full min-h-0 gap-5 p-5">
      {/* Board column */}
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-2">
        <div className="w-full max-w-[min(72vh,680px)] space-y-2">
          {barFor(topColor)}
          <Board
            fen={fen}
            orientation={orientation}
            interactive={phase === 'playing'}
            canSelect={canSelect}
            getLegalTargets={getLegalTargets}
            needsPromotion={needsPromotion}
            onMove={onMove}
            lastMove={lastMove}
            checkSquare={checkSquare}
            showCoordinates={settings?.showCoordinates ?? true}
            showLegalMoves={settings?.showLegalMoves ?? true}
            showLastMove={settings?.showLastMove ?? true}
            animationMs={settings?.animationMs ?? 180}
            boardTheme={settings?.boardTheme ?? 'emerald'}
          />
          {barFor(bottomColor)}
        </div>
      </div>

      {/* Side panel */}
      <div className="flex w-80 shrink-0 flex-col gap-3">
        <div className="flex items-center justify-between rounded-md bg-surface-2 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-fg">
              {openingName ?? (mode === 'bot' ? 'Partida contra la máquina' : 'Partida local')}
            </p>
            <p className="text-[11px] text-fg-subtle">
              {thinking ? tr.play.thinking : phase === 'playing' ? statusText(turn, tr) : tr.play.gameOver}
            </p>
          </div>
          <EngineChip state={engineState.status} />
        </div>

        <div className="min-h-0 flex-1 rounded-md border border-border bg-surface">
          <MoveList history={history} currentPly={viewPly} onSelect={navigateHistory} />
        </div>

        {/* History navigation */}
        <div className="flex items-center justify-center gap-1">
          <NavBtn onClick={() => navigateHistory(0)} disabled={viewPly === 0} label="Inicio">
            <IconChevronsLeft size={18} />
          </NavBtn>
          <NavBtn onClick={() => navigateHistory(viewPly - 1)} disabled={viewPly === 0} label="Anterior">
            <IconChevronLeft size={18} />
          </NavBtn>
          <NavBtn
            onClick={() => navigateHistory(viewPly + 1)}
            disabled={viewPly >= history.length}
            label="Siguiente"
          >
            <IconChevronRight size={18} />
          </NavBtn>
          <NavBtn
            onClick={() => navigateHistory(history.length)}
            disabled={viewPly >= history.length}
            label="Final"
          >
            <IconChevronsRight size={18} />
          </NavBtn>
        </div>

        {phase === 'finished' ? (
          <ResultBanner
            result={result}
            termination={termination}
            onRematch={newGame}
            reviewDisabled={!savedGameId}
            onReview={() => savedGameId && navigate(`/review/${savedGameId}`)}
          />
        ) : (
          <div className="flex gap-2">
            <Button variant="secondary" fullWidth leftIcon={<IconFlip size={16} />} onClick={flip}>
              Girar
            </Button>
            <Button variant="secondary" leftIcon={<IconHandshake size={16} />} onClick={offerDraw}>
              {tr.common.draw}
            </Button>
            <Button variant="danger" leftIcon={<IconFlag size={16} />} onClick={confirmResign}>
              {tr.common.resign}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function NavBtn({
  children,
  onClick,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <Tooltip content={label}>
      <button
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className="flex h-9 w-9 items-center justify-center rounded-md border border-border text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40"
      >
        {children}
      </button>
    </Tooltip>
  );
}

function EngineChip({ state }: { state: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    ready: { label: 'Motor', cls: 'bg-success/15 text-success' },
    thinking: { label: 'Pensando', cls: 'bg-info/15 text-info' },
    starting: { label: 'Iniciando', cls: 'bg-warning/15 text-warning' },
    error: { label: 'Motor', cls: 'bg-danger/15 text-danger' },
    uninitialized: { label: 'Motor', cls: 'bg-surface-3 text-fg-subtle' },
  };
  const s = map[state] ?? map.uninitialized!;
  return (
    <span className={cn('flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', s.cls)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {s.label}
    </span>
  );
}

function statusText(turn: PieceColor, tr: ReturnType<typeof t>): string {
  return turn === 'w' ? `${tr.common.white} juegan` : `${tr.common.black} juegan`;
}

function colorToPiece(c: 'white' | 'black'): PieceColor {
  return c === 'white' ? 'w' : 'b';
}
