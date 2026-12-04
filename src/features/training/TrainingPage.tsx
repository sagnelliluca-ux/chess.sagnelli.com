import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, CardBody, EmptyState, Spinner, toast } from '@/components/ui';
import { Board } from '@/components/board/Board';
import { ChessGame } from '@/domain/chess/ChessGame';
import { dataService } from '@/services/dataService';
import { generateExercises } from '@/domain/training/generate';
import { reviewCard } from '@/domain/training/schedule';
import { dueCount, selectQueue } from '@/domain/training/select';
import { aggregateStats } from '@/domain/stats/aggregate';
import { t } from '@/i18n';
import type { PieceSymbol, Square } from '@/domain/chess/types';
import type { SrsGrade, TrainingExercise, TrainingTheme } from '@/types';

type Phase = 'solving' | 'correct' | 'wrong' | 'revealed';

export function TrainingPage() {
  const tr = t();
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [exercises, setExercises] = useState<TrainingExercise[]>([]);
  const [weakThemes, setWeakThemes] = useState<TrainingTheme[]>([]);
  const [hasReviews, setHasReviews] = useState(false);

  const [current, setCurrent] = useState<TrainingExercise | null>(null);
  const [phase, setPhase] = useState<Phase>('solving');
  const [hints, setHints] = useState(0);
  const [boardFen, setBoardFen] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState(0);

  const now = () => new Date().toISOString();

  const refresh = useCallback(async () => {
    const [list, reviews, games] = await Promise.all([
      dataService.listExercises(),
      dataService.listReviews(),
      dataService.listGames(),
    ]);
    setExercises(list);
    setHasReviews(reviews.length > 0);
    // Derive weak themes from statistics weaknesses (offline, honest mapping).
    const stats = games.length ? aggregateStats({ games, reviews }) : null;
    const weak = new Set<TrainingTheme>();
    for (const w of stats?.weaknesses ?? []) {
      if (w.id === 'phase-endgame') weak.add('endgame');
      if (w.id === 'blunders') {
        weak.add('tactic');
        weak.add('mate');
      }
    }
    setWeakThemes([...weak]);
    return list;
  }, []);

  useEffect(() => {
    void (async () => {
      await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const due = useMemo(() => dueCount(exercises, now()), [exercises]);
  // Only auto-present cards that are actually due; upcoming ones wait.
  const activeQueue = useMemo(
    () => (due > 0 ? selectQueue(exercises, { now: now(), weakThemes }) : []),
    [exercises, weakThemes, due],
  );

  // Load the first due exercise whenever we have none in progress.
  useEffect(() => {
    if (!current && activeQueue.length > 0) {
      startExercise(activeQueue[0]!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQueue, current]);

  function startExercise(ex: TrainingExercise) {
    setCurrent(ex);
    setPhase('solving');
    setHints(0);
    setBoardFen(ex.fen);
    setStartedAt(Date.now());
  }

  const game = useMemo(() => (current ? new ChessGame(current.fen) : null), [current]);
  const sideToMove = game?.turn() ?? 'w';

  const solutionSans = useMemo(() => {
    if (!current) return [];
    return pvToSan(current.fen, current.solution, 8);
  }, [current]);

  const hintArrows = useMemo(() => {
    if (!current || hints === 0) return [];
    const from = current.bestMoveUci.slice(0, 2) as Square;
    const to = current.bestMoveUci.slice(2, 4) as Square;
    if (hints >= 2) return [{ from, to, color: '#20c4a2' }];
    return []; // hint 1 only highlights the piece (below)
  }, [current, hints]);

  const hintHighlights = useMemo(() => {
    if (!current || hints < 1) return [];
    return [current.bestMoveUci.slice(0, 2) as Square];
  }, [current, hints]);

  const onMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (!current || !game || phase === 'correct') return;
    const uci = from + to + (promotion ?? '');
    // Show the attempted move on the board.
    const g = new ChessGame(current.fen);
    const mv = g.move({ from, to, promotion });
    if (mv) setBoardFen(g.fen());
    if (uci === current.bestMoveUci || mv?.uci === current.bestMoveUci) {
      setPhase('correct');
    } else {
      setPhase('wrong');
      // Reset the board back to the puzzle after a brief show.
      setTimeout(() => setBoardFen(current.fen), 600);
    }
  };

  const grade = async (g: SrsGrade) => {
    if (!current) return;
    const card = reviewCard(
      { ease: current.ease, intervalDays: current.intervalDays, reps: current.reps, dueAt: current.dueAt },
      g,
      now(),
    );
    try {
      await dataService.recordAttempt({
        exerciseId: current.id,
        solved: phase === 'correct',
        moveUci: null,
        timeMs: Date.now() - startedAt,
        hintsUsed: hints,
        ease: card.ease,
        intervalDays: card.intervalDays,
        reps: card.reps,
        dueAt: card.dueAt,
      });
    } catch {
      /* best-effort */
    }
    const list = await refresh();
    // Advance to the next DUE exercise (recomputed from the fresh list).
    const stamp = now();
    const nextQueue = dueCount(list, stamp) > 0 ? selectQueue(list, { now: stamp, weakThemes }) : [];
    const next = nextQueue.find((e) => e.id !== current.id) ?? null;
    setCurrent(null);
    if (next) startExercise(next);
  };

  const toggleFavorite = async () => {
    if (!current) return;
    await dataService.setExerciseFavorite(current.id, !current.favorite);
    setCurrent({ ...current, favorite: !current.favorite });
    void refresh();
  };

  const runGenerate = async () => {
    setGenerating(true);
    try {
      const [reviews, games] = await Promise.all([
        dataService.listReviews(),
        dataService.listGames(),
      ]);
      const drafts = generateExercises(reviews, { games });
      const n = await dataService.saveExercises(drafts);
      toast.success(tr.training.generated(n));
      await refresh();
    } catch (err) {
      toast.danger(tr.training.title, err instanceof Error ? err.message : String(err));
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center p-12">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-fg">{tr.training.title}</h1>
          <p className="text-sm text-fg-subtle">{tr.training.subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          {exercises.length > 0 && (
            <div className="text-right text-xs text-fg-subtle">
              <div>
                {tr.training.due}: <span className="font-semibold text-fg">{due}</span>
              </div>
              <div>
                {tr.training.total}: <span className="font-semibold text-fg">{exercises.length}</span>
              </div>
            </div>
          )}
          <Button onClick={runGenerate} disabled={generating} data-testid="generate-exercises">
            {generating ? tr.training.generating : tr.training.generate}
          </Button>
        </div>
      </header>

      {exercises.length === 0 ? (
        <EmptyState
          title={tr.training.title}
          description={hasReviews ? tr.training.noExercises : tr.training.noReviews}
        />
      ) : !current ? (
        <EmptyState title={tr.training.title} description={tr.training.allCaughtUp} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="mx-auto w-full max-w-[560px]">
            <Board
              fen={boardFen ?? current.fen}
              orientation={sideToMove === 'w' ? 'white' : 'black'}
              interactive={phase === 'solving' || phase === 'wrong'}
              arrows={hintArrows}
              highlights={hintHighlights}
              getLegalTargets={game ? (sq) => game.legalDestinations(sq) : undefined}
              canSelect={game ? (sq) => game.pieceAt(sq)?.color === sideToMove : undefined}
              needsPromotion={game ? (f, s) => game.needsPromotion(f, s) : undefined}
              onMove={onMove}
            />
          </div>

          <div className="space-y-3">
            <Card>
              <CardBody className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge tone="brand">{tr.training.themes[current.theme]}</Badge>
                    <span className="text-xs text-fg-subtle">
                      {tr.training.difficulty} {current.difficulty}
                    </span>
                  </div>
                  <button
                    onClick={toggleFavorite}
                    className="text-lg"
                    title={tr.training.favorite}
                    aria-label={tr.training.favorite}
                  >
                    {current.favorite ? '★' : '☆'}
                  </button>
                </div>

                <p className="text-sm font-medium text-fg">{tr.training.yourMove}</p>
                <p className="text-xs text-fg-subtle">
                  {sideToMove === 'w' ? tr.training.whiteToMove : tr.training.blackToMove}
                </p>

                {phase === 'wrong' && <p className="text-sm text-danger">{tr.training.incorrect}</p>}
                {hints === 1 && phase !== 'correct' && (
                  <p className="text-xs text-warning">{tr.training.hintPiece}</p>
                )}

                {phase === 'correct' || phase === 'revealed' ? (
                  <Feedback current={current} sans={solutionSans} revealed={phase === 'revealed'} />
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setHints((h) => Math.min(2, h + 1))}
                      disabled={hints >= 2}
                    >
                      {tr.training.hint} ({hints}/2)
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setHints(2);
                        setPhase('revealed');
                      }}
                    >
                      {tr.training.reveal}
                    </Button>
                  </div>
                )}
              </CardBody>
            </Card>

            {(phase === 'correct' || phase === 'revealed') && (
              <Card>
                <CardBody>
                  <div className="grid grid-cols-3 gap-2">
                    <Button variant="secondary" onClick={() => grade('again')} data-testid="grade-again">
                      {tr.training.again}
                    </Button>
                    <Button variant="secondary" onClick={() => grade('good')}>
                      {tr.training.good}
                    </Button>
                    <Button onClick={() => grade('easy')}>{tr.training.easy}</Button>
                  </div>
                </CardBody>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Feedback({
  current,
  sans,
  revealed,
}: {
  current: TrainingExercise;
  sans: string[];
  revealed: boolean;
}) {
  const tr = t();
  const bestSan = sans[0] ?? current.bestMoveUci;
  return (
    <div className="space-y-1">
      <p className={`text-sm font-semibold ${revealed ? 'text-fg' : 'text-success'}`}>
        {revealed ? `${tr.training.bestWas}: ${bestSan}` : tr.training.correct}
      </p>
      {sans.length > 0 && (
        <p className="text-xs text-fg-subtle">
          {tr.training.solution}: <span className="font-mono text-fg">{sans.join(' ')}</span>
        </p>
      )}
    </div>
  );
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
