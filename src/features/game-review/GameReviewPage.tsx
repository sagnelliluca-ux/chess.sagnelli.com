import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Button, Card, CardBody, EmptyState, Spinner, toast } from '@/components/ui';
import { Board } from '@/components/board/Board';
import { ChessGame } from '@/domain/chess/ChessGame';
import { dataService } from '@/services/dataService';
import { reviewGame } from './reviewService';
import { classLabel, classStyle } from './classificationStyle';
import { isTauri } from '@/lib/platform';
import { t } from '@/i18n';
import type { AnalyzedMove, GameRecord, GameSummary, ReviewResult } from '@/types';
import type { PieceSymbol, Square } from '@/domain/chess/types';

export function GameReviewPage() {
  const { gameId } = useParams();
  if (!gameId) return <GamePicker />;
  return <ReviewView key={gameId} gameId={Number(gameId)} />;
}

function GamePicker() {
  const tr = t();
  const [games, setGames] = useState<GameSummary[] | null>(null);
  useEffect(() => {
    void dataService.listGames().then(setGames);
  }, []);
  return (
    <div className="mx-auto w-full max-w-3xl p-6">
      <h1 className="mb-1 text-2xl font-semibold text-fg">{tr.nav.review}</h1>
      <p className="mb-4 text-sm text-fg-subtle">{tr.review.pickGame}</p>
      {games === null ? (
        <div className="flex justify-center p-12">
          <Spinner />
        </div>
      ) : games.length === 0 ? (
        <EmptyState title={tr.nav.review} description={tr.review.noGames} />
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {games.map((g) => (
              <li key={g.id}>
                <Link
                  to={`/review/${g.id}`}
                  className="flex items-center justify-between px-4 py-3 text-sm hover:bg-surface-2"
                >
                  <span className="text-fg">
                    {g.whiteName} <span className="text-fg-subtle">–</span> {g.blackName}
                  </span>
                  <span className="font-mono text-fg-subtle">{g.result}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function ReviewView({ gameId }: { gameId: number }) {
  const tr = t();
  const [game, setGame] = useState<GameRecord | null>(null);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [status, setStatus] = useState<'idle' | 'running' | 'done'>('idle');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [viewPly, setViewPly] = useState(0);
  const [scratchFen, setScratchFen] = useState<string | null>(null);
  const cancelRef = useRef(false);

  useEffect(() => {
    void dataService.getGame(gameId).then((g) => {
      setGame(g);
      setViewPly(g ? g.moves.length : 0);
    });
  }, [gameId]);

  const orientation = game?.humanColor === 'black' ? 'black' : 'white';
  const moves = useMemo(() => result?.moves ?? [], [result]);
  const current: AnalyzedMove | null = viewPly > 0 ? moves[viewPly - 1] ?? null : null;

  const boardFen = useMemo(() => {
    if (scratchFen) return scratchFen;
    if (!game) return undefined;
    if (viewPly === 0) return game.startFen;
    return game.moves[viewPly - 1]?.fenAfter ?? game.startFen;
  }, [scratchFen, game, viewPly]);

  const lastMove = useMemo(() => {
    if (scratchFen || !game || viewPly === 0) return null;
    const m = game.moves[viewPly - 1];
    return m ? { from: m.uci.slice(0, 2) as Square, to: m.uci.slice(2, 4) as Square } : null;
  }, [scratchFen, game, viewPly]);

  const arrows = useMemo(() => {
    if (scratchFen || !current || !lastMove) return [];
    return [{ from: lastMove.from, to: lastMove.to, color: classStyle(current.classification).color }];
  }, [scratchFen, current, lastMove]);

  const runReview = useCallback(async () => {
    if (!game) return;
    cancelRef.current = false;
    setStatus('running');
    setProgress({ done: 0, total: game.moves.length });
    const settings = await dataService.getSettings();
    // The browser fallback engine is a slow pure-JS negamax: cap the review
    // depth low so a browser review stays responsive. Desktop uses real
    // Stockfish at the configured depth.
    const depth = isTauri() ? settings.reviewDepth : Math.min(settings.reviewDepth, 4);
    const rating = (await dataService.getProfile()).estimatedRating;
    try {
      const res = await reviewGame(
        game,
        { depth, multipv: Math.max(2, settings.reviewMultiPv), rating },
        {
          onProgress: (p) => {
            setProgress({ done: p.done, total: p.total });
            setResult({ moves: p.partial, summary: { white: zero(), black: zero() } });
          },
          shouldCancel: () => cancelRef.current,
        },
      );
      setResult(res);
      setStatus('done');
      setViewPly(game.moves.length);
      // Persist the full review (analysis_runs + move_analyses) so statistics
      // and training have real per-move data, and stamp the game accuracies.
      await dataService.saveReview({
        gameId: game.id,
        engineVersion: isTauri() ? 'Stockfish' : 'mock-fallback',
        depth,
        multipv: Math.max(2, settings.reviewMultiPv),
        playerRating: rating,
        accuracyWhite: res.summary.white.accuracy,
        accuracyBlack: res.summary.black.accuracy,
        moves: res.moves.map((m) => ({
          ply: m.ply,
          classification: m.classification,
          epBefore: m.epBefore,
          epAfter: m.epAfter,
          epLost: m.epLoss,
          accuracy: m.accuracy,
          bestMoveUci: m.bestMoveUci,
          bestMoveSan: m.bestMoveSan,
          evalBeforeCp: m.evalBefore.cp ?? null,
          evalBeforeMate: m.evalBefore.mate ?? null,
          evalAfterCp: m.evalAfter.cp ?? null,
          evalAfterMate: m.evalAfter.mate ?? null,
          pv: m.pv,
        })),
      });
    } catch (err) {
      toast.danger(tr.review.failed, err instanceof Error ? err.message : String(err));
      setStatus('idle');
    }
  }, [game, tr.review.failed]);

  // Keyboard navigation.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (scratchFen) return;
      if (e.key === 'ArrowLeft') setViewPly((p) => Math.max(0, p - 1));
      if (e.key === 'ArrowRight') setViewPly((p) => Math.min(moves.length || game?.moves.length || 0, p + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [scratchFen, moves.length, game]);

  const chartData = useMemo(() => {
    const pts = [{ ply: 0, eval: 0 }];
    for (const m of moves) pts.push({ ply: m.ply, eval: m.evalForChart });
    return pts;
  }, [moves]);

  const enterScratch = () => setScratchFen(boardFen ?? null);
  const exitScratch = () => setScratchFen(null);
  const onScratchMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (!scratchFen) return;
    const g = new ChessGame(scratchFen);
    const mv = g.move({ from, to, promotion });
    if (mv) setScratchFen(g.fen());
  };
  const scratchGame = useMemo(() => (scratchFen ? new ChessGame(scratchFen) : null), [scratchFen]);

  if (game === null) {
    return (
      <div className="flex justify-center p-12">
        <Spinner />
      </div>
    );
  }
  if (!game) {
    return <EmptyState title={tr.nav.review} description={tr.review.notFound} />;
  }

  const maxPly = game.moves.length;

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* Board column */}
      <div className="space-y-3">
        <div className="mx-auto w-full max-w-[560px]">
          <Board
            fen={boardFen ?? game.startFen}
            orientation={orientation}
            interactive={!!scratchFen}
            lastMove={lastMove}
            arrows={arrows}
            getLegalTargets={scratchGame ? (sq) => scratchGame.legalDestinations(sq) : undefined}
            canSelect={scratchGame ? () => true : undefined}
            needsPromotion={scratchGame ? (f, tsq) => scratchGame.needsPromotion(f, tsq) : undefined}
            onMove={scratchFen ? onScratchMove : undefined}
          />
        </div>
        <div className="flex items-center justify-center gap-2">
          <Button variant="ghost" size="sm" disabled={!!scratchFen} onClick={() => setViewPly(0)}>
            ⏮
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={!!scratchFen}
            onClick={() => setViewPly((p) => Math.max(0, p - 1))}
          >
            ◀
          </Button>
          <span className="min-w-[4rem] text-center text-sm text-fg-subtle">
            {viewPly}/{maxPly}
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={!!scratchFen}
            onClick={() => setViewPly((p) => Math.min(maxPly, p + 1))}
          >
            ▶
          </Button>
          <Button variant="ghost" size="sm" disabled={!!scratchFen} onClick={() => setViewPly(maxPly)}>
            ⏭
          </Button>
          {scratchFen ? (
            <Button variant="secondary" size="sm" onClick={exitScratch}>
              {tr.review.exitExplore}
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={enterScratch}>
              {tr.review.explore}
            </Button>
          )}
        </div>
        {scratchFen && (
          <p className="text-center text-xs text-warning">{tr.review.exploreHint}</p>
        )}
      </div>

      {/* Side column */}
      <div className="space-y-4">
        {status === 'idle' && (
          <Card>
            <CardBody className="space-y-3">
              <p className="text-sm text-fg-subtle">{tr.review.intro}</p>
              {!isTauri() && <p className="text-xs text-warning">{tr.review.browserNote}</p>}
              <Button fullWidth onClick={runReview} data-testid="run-review">
                {tr.review.analyze}
              </Button>
            </CardBody>
          </Card>
        )}
        {status === 'running' && (
          <Card>
            <CardBody className="space-y-3">
              <div className="flex items-center justify-between text-sm text-fg">
                <span>{tr.review.analyzing}</span>
                <span className="font-mono text-fg-subtle">
                  {progress.done}/{progress.total}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                <div
                  className="h-full bg-brand transition-all"
                  style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
                />
              </div>
              <Button variant="secondary" fullWidth onClick={() => (cancelRef.current = true)}>
                {tr.common.cancel}
              </Button>
            </CardBody>
          </Card>
        )}

        {result && status === 'done' && (
          <SummaryCard result={result} />
        )}

        {moves.length > 0 && (
          <Card>
            <CardBody>
              <div className="mb-2 text-xs font-medium text-fg-subtle">{tr.engine.eval}</div>
              <div className="h-28 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 4, right: 4, bottom: 0, left: -24 }}
                    onClick={(e: { activeLabel?: string | number }) => {
                      if (e && e.activeLabel != null && !scratchFen) setViewPly(Number(e.activeLabel));
                    }}
                  >
                    <ReferenceLine y={0} stroke="var(--color-border)" />
                    <XAxis dataKey="ply" hide />
                    <YAxis domain={[-10, 10]} tick={{ fontSize: 10 }} width={28} />
                    <RTooltip
                      formatter={(v: number) => [v.toFixed(2), tr.engine.eval]}
                      labelFormatter={(l) => `${tr.review.ply} ${l}`}
                    />
                    <Area
                      type="monotone"
                      dataKey="eval"
                      stroke="#22a06b"
                      fill="#22a06b"
                      fillOpacity={0.25}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardBody>
          </Card>
        )}

        {current && <MoveDetail move={current} />}

        {moves.length > 0 && (
          <Card>
            <CardBody>
              <MoveList moves={moves} viewPly={viewPly} onSelect={setViewPly} />
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}

function SummaryCard({ result }: { result: ReviewResult }) {
  const tr = t();
  return (
    <Card>
      <CardBody className="space-y-3" data-testid="review-summary">
        <div className="grid grid-cols-2 gap-3 text-center">
          <AccuracyTile label={tr.common.white} value={result.summary.white.accuracy} />
          <AccuracyTile label={tr.common.black} value={result.summary.black.accuracy} />
        </div>
      </CardBody>
    </Card>
  );
}

function AccuracyTile({ label, value }: { label: string; value: number }) {
  const tr = t();
  return (
    <div className="rounded-md border border-border p-3">
      <div className="text-xs text-fg-subtle">{label}</div>
      <div className="text-2xl font-semibold text-fg">{value.toFixed(1)}</div>
      <div className="text-[11px] text-fg-subtle">{tr.review.accuracy}</div>
    </div>
  );
}

function MoveDetail({ move }: { move: AnalyzedMove }) {
  const tr = t();
  const style = classStyle(move.classification);
  const pvSans = pvToSan(move.fenBefore, move.pv).slice(0, 6);
  return (
    <Card>
      <CardBody className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold" style={{ color: style.color }}>
            {style.glyph}
          </span>
          <span className="font-semibold text-fg">{move.san}</span>
          <Badge tone="neutral">{classLabel(move.classification)}</Badge>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Stat label={tr.review.accuracy} value={`${move.accuracy.toFixed(0)}`} />
          <Stat label={tr.review.epLoss} value={`${(move.epLoss * 100).toFixed(1)}%`} />
        </div>
        {move.bestMoveSan && move.bestMoveSan !== move.san && (
          <div className="text-sm text-fg-subtle">
            {tr.engine.bestMove}: <span className="font-medium text-fg">{move.bestMoveSan}</span>
          </div>
        )}
        {pvSans.length > 0 && (
          <div className="text-xs text-fg-subtle">
            {tr.review.bestLine}: <span className="font-mono text-fg">{pvSans.join(' ')}</span>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-surface-2 p-2">
      <div className="text-[11px] text-fg-subtle">{label}</div>
      <div className="font-semibold text-fg">{value}</div>
    </div>
  );
}

function MoveList({
  moves,
  viewPly,
  onSelect,
}: {
  moves: AnalyzedMove[];
  viewPly: number;
  onSelect: (ply: number) => void;
}) {
  const rows: { num: number; white?: AnalyzedMove; black?: AnalyzedMove }[] = [];
  for (const m of moves) {
    const num = Math.floor((m.ply - 1) / 2) + 1;
    let row = rows[rows.length - 1];
    if (!row || (m.color === 'white' && row.white)) {
      row = { num };
      rows.push(row);
    }
    if (m.color === 'white') row.white = m;
    else row.black = m;
  }
  return (
    <div className="max-h-72 overflow-auto font-mono text-sm">
      {rows.map((r) => (
        <div key={r.num} className="flex items-center gap-1 py-0.5">
          <span className="w-7 shrink-0 text-right text-fg-subtle">{r.num}.</span>
          <MoveCell m={r.white} viewPly={viewPly} onSelect={onSelect} />
          <MoveCell m={r.black} viewPly={viewPly} onSelect={onSelect} />
        </div>
      ))}
    </div>
  );
}

function MoveCell({
  m,
  viewPly,
  onSelect,
}: {
  m?: AnalyzedMove;
  viewPly: number;
  onSelect: (ply: number) => void;
}) {
  if (!m) return <span className="flex-1" />;
  const style = classStyle(m.classification);
  const active = viewPly === m.ply;
  return (
    <button
      onClick={() => onSelect(m.ply)}
      className={`flex flex-1 items-center gap-1 rounded px-1 text-left ${active ? 'bg-brand-muted' : 'hover:bg-surface-2'}`}
    >
      <span className="text-fg">{m.san}</span>
      <span style={{ color: style.color }}>{style.glyph}</span>
    </button>
  );
}

function pvToSan(fenBefore: string, pv: string[]): string[] {
  const g = new ChessGame(fenBefore);
  const out: string[] = [];
  for (const uci of pv) {
    const mv = g.moveUci(uci);
    if (!mv) break;
    out.push(mv.san);
  }
  return out;
}

function zero() {
  return {
    accuracy: 0,
    counts: {
      brilliant: 0,
      great: 0,
      best: 0,
      excellent: 0,
      good: 0,
      book: 0,
      inaccuracy: 0,
      mistake: 0,
      miss: 0,
      blunder: 0,
    },
  };
}
