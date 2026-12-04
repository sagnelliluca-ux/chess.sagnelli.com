import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Card, CardBody, Field, Input, Segmented, Spinner } from '@/components/ui';
import { Board } from '@/components/board/Board';
import { ChessGame } from '@/domain/chess/ChessGame';
import { STARTING_FEN } from '@/domain/chess/types';
import { validateFenString } from '@/domain/chess/fen';
import { engineService } from '@/services/engineService';
import { dataService } from '@/services/dataService';
import { isTauri } from '@/lib/platform';
import { t } from '@/i18n';
import type { PieceSymbol, Square } from '@/domain/chess/types';
import type { PvLine, SearchProgress } from '@/types';

export function AnalysisPage() {
  const tr = t();
  const [fen, setFen] = useState(STARTING_FEN);
  const [fenInput, setFenInput] = useState('');
  const [lines, setLines] = useState<PvLine[]>([]);
  const [running, setRunning] = useState(false);
  const [depth, setDepth] = useState(18);
  const [multipv, setMultipv] = useState(3);
  const runToken = useRef(0);

  // Pull sensible defaults from settings once.
  useEffect(() => {
    void dataService.getSettings().then((s) => {
      const d = isTauri() ? s.reviewDepth : Math.min(s.reviewDepth, 8);
      setDepth(d);
      setMultipv(Math.max(1, s.reviewMultiPv));
    });
  }, []);

  const game = useMemo(() => new ChessGame(fen), [fen]);
  const status = useMemo(() => game.status(), [game]);
  const orientation = 'white';

  const sideToMove = game.turn();
  const checkSquare = status.inCheck ? game.kingSquare(sideToMove) : null;

  const best = lines[0];
  const whiteEval = useMemo(() => toWhiteEval(best, sideToMove), [best, sideToMove]);

  const analyze = useCallback(
    async (targetFen: string) => {
      const token = ++runToken.current;
      setRunning(true);
      setLines([]);
      try {
        await engineService.analyze(
          targetFen,
          { depth, multipv },
          (p: SearchProgress) => {
            if (runToken.current === token) setLines(p.lines);
          },
        );
      } catch {
        /* reported below via empty lines */
      } finally {
        if (runToken.current === token) setRunning(false);
      }
    },
    [depth, multipv],
  );

  const stop = useCallback(() => {
    runToken.current++; // ignore late progress
    void engineService.stop('analysis');
    setRunning(false);
  }, []);

  // Re-analyze whenever the position, depth or multipv changes while active.
  useEffect(() => {
    if (!running) return;
    void analyze(fen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, depth, multipv]);

  const playMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    const g = new ChessGame(fen);
    const mv = g.move({ from, to, promotion });
    if (mv) {
      setFen(g.fen());
      if (running) void analyze(g.fen());
    }
  };

  const playUci = (uci: string) => {
    const g = new ChessGame(fen);
    if (g.moveUci(uci)) {
      setFen(g.fen());
      if (running) void analyze(g.fen());
    }
  };

  const loadFen = () => {
    const v = validateFenString(fenInput.trim());
    if (!v.ok) return;
    setFen(fenInput.trim());
    setLines([]);
    setFenInput('');
    if (running) void analyze(fenInput.trim());
  };

  const reset = () => {
    setFen(STARTING_FEN);
    setLines([]);
    if (running) void analyze(STARTING_FEN);
  };

  const fenValid = fenInput.trim() === '' || validateFenString(fenInput.trim()).ok;

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_400px]">
      {/* Board + eval bar */}
      <div className="space-y-3">
        <div className="mx-auto flex w-full max-w-[600px] gap-3">
          <EvalBar whiteEval={whiteEval} />
          <div className="flex-1">
            <Board
              fen={fen}
              orientation={orientation}
              interactive
              checkSquare={checkSquare}
              getLegalTargets={(sq) => game.legalDestinations(sq)}
              canSelect={(sq) => {
                const p = game.pieceAt(sq);
                return !!p && p.color === sideToMove;
              }}
              needsPromotion={(f, s) => game.needsPromotion(f, s)}
              onMove={playMove}
            />
          </div>
        </div>
        <div className="mx-auto max-w-[600px] space-y-2">
          <div className="flex items-center gap-2">
            <Input
              value={fenInput}
              onChange={(e) => setFenInput(e.target.value)}
              placeholder={tr.analysis.fenPlaceholder}
              className={!fenValid ? 'border-danger' : undefined}
            />
            <Button variant="secondary" onClick={loadFen} disabled={!fenValid || fenInput.trim() === ''}>
              {tr.analysis.loadFen}
            </Button>
            <Button variant="ghost" onClick={reset}>
              {tr.analysis.reset}
            </Button>
          </div>
          <p className="truncate font-mono text-xs text-fg-subtle">{fen}</p>
        </div>
      </div>

      {/* Controls + lines */}
      <div className="space-y-4">
        <Card>
          <CardBody className="space-y-3">
            {!isTauri() && <p className="text-xs text-warning">{tr.analysis.browserNote}</p>}
            <div className="flex items-center gap-2">
              {running ? (
                <Button variant="secondary" fullWidth onClick={stop}>
                  {tr.analysis.stop}
                </Button>
              ) : (
                <Button fullWidth onClick={() => void analyze(fen)} disabled={status.isGameOver}>
                  {tr.analysis.start}
                </Button>
              )}
            </div>
            <Field label={tr.analysis.multipv}>
              <Segmented
                value={String(multipv)}
                onChange={(v) => setMultipv(Number(v))}
                options={[
                  { value: '1', label: '1' },
                  { value: '2', label: '2' },
                  { value: '3', label: '3' },
                  { value: '4', label: '4' },
                ]}
              />
            </Field>
            <Field label={`${tr.analysis.depthLabel}: ${depth}`}>
              <Segmented
                value={String(depth)}
                onChange={(v) => setDepth(Number(v))}
                options={depthOptions(isTauri())}
              />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-fg-subtle">{tr.analysis.lines}</span>
              {running && <Spinner size={14} />}
            </div>
            {lines.length === 0 ? (
              <p className="py-6 text-center text-sm text-fg-subtle">
                {status.isGameOver ? tr.play.gameOver : tr.analysis.noLines}
              </p>
            ) : (
              <ol className="space-y-1">
                {lines.map((line) => (
                  <PvLineRow
                    key={line.multipv}
                    line={line}
                    fen={fen}
                    sideToMove={sideToMove}
                    onPlay={playUci}
                  />
                ))}
              </ol>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function PvLineRow({
  line,
  fen,
  sideToMove,
  onPlay,
}: {
  line: PvLine;
  fen: string;
  sideToMove: 'w' | 'b';
  onPlay: (uci: string) => void;
}) {
  const sans = useMemo(() => pvToSan(fen, line.pv, 10), [fen, line.pv]);
  const label = scoreLabel(line, sideToMove);
  return (
    <li className="rounded-md bg-surface-2 px-2 py-1.5" data-testid="pv-line">
      <div className="flex items-start gap-2 text-sm">
        <Badge tone={label.tone} className="shrink-0 font-mono">
          {label.text}
        </Badge>
        <div className="flex flex-wrap gap-x-1 gap-y-0.5 font-mono text-fg">
          {sans.length === 0 ? (
            <span className="text-fg-subtle">—</span>
          ) : (
            sans.map((san, i) => (
              <button
                key={i}
                className="rounded px-0.5 hover:bg-brand-muted"
                onClick={() => i === 0 && onPlay(line.pv[0]!)}
                disabled={i !== 0}
                title={i === 0 ? san : undefined}
              >
                {san}
              </button>
            ))
          )}
        </div>
      </div>
    </li>
  );
}

function EvalBar({ whiteEval }: { whiteEval: { pawns: number; text: string } }) {
  // Map pawns (clamped ±8) to a 0..100% white share.
  const clamped = Math.max(-8, Math.min(8, whiteEval.pawns));
  const whitePct = 50 + (clamped / 8) * 50;
  return (
    <div className="relative hidden w-7 shrink-0 overflow-hidden rounded bg-[#3a3a3a] sm:block">
      <div
        className="absolute bottom-0 left-0 right-0 bg-[#f2f2f2] transition-[height] duration-300"
        style={{ height: `${whitePct}%` }}
      />
      <span className="absolute inset-x-0 bottom-1 text-center text-[10px] font-semibold text-[#1a1a1a]">
        {whiteEval.pawns >= 0 ? whiteEval.text : ''}
      </span>
      <span className="absolute inset-x-0 top-1 text-center text-[10px] font-semibold text-[#f2f2f2]">
        {whiteEval.pawns < 0 ? whiteEval.text : ''}
      </span>
    </div>
  );
}

function toWhiteEval(line: PvLine | undefined, sideToMove: 'w' | 'b'): { pawns: number; text: string } {
  if (!line) return { pawns: 0, text: '0.0' };
  const sign = sideToMove === 'w' ? 1 : -1;
  if (line.mateIn !== null) {
    const m = line.mateIn * sign;
    return { pawns: m > 0 ? 8 : -8, text: `M${Math.abs(line.mateIn)}` };
  }
  const cp = (line.scoreCp ?? 0) * sign;
  const pawns = cp / 100;
  return { pawns, text: `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}` };
}

function scoreLabel(
  line: PvLine,
  sideToMove: 'w' | 'b',
): { text: string; tone: 'brand' | 'neutral' | 'danger' } {
  const w = toWhiteEval(line, sideToMove);
  const tone = w.pawns > 0.5 ? 'brand' : w.pawns < -0.5 ? 'danger' : 'neutral';
  return { text: w.text, tone };
}

function pvToSan(fen: string, pv: string[], max: number): string[] {
  const g = new ChessGame(fen);
  const out: string[] = [];
  for (const uci of pv.slice(0, max)) {
    const mv = g.moveUci(uci);
    if (!mv) break;
    out.push(mv.san);
  }
  return out;
}

function depthOptions(desktop: boolean): { value: string; label: string }[] {
  const vals = desktop ? [12, 16, 18, 22, 26] : [4, 6, 8];
  return vals.map((v) => ({ value: String(v), label: String(v) }));
}
