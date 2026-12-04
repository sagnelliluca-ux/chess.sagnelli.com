import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Card, CardBody, CardHeader, EmptyState, Spinner } from '@/components/ui';
import { dataService } from '@/services/dataService';
import { aggregateStats } from '@/domain/stats/aggregate';
import { CLASSIFICATIONS } from '@/features/statistics/counts';
import { classLabel, classStyle } from '@/features/game-review/classificationStyle';
import { t } from '@/i18n';
import type {
  BucketStat,
  GameSummary,
  PhaseStat,
  RatingHistoryPoint,
  StatsBundle,
  StoredReview,
  UserProfile,
  Weakness,
} from '@/types';

export function StatisticsPage() {
  const tr = t();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [games, setGames] = useState<GameSummary[]>([]);
  const [reviews, setReviews] = useState<StoredReview[]>([]);
  const [history, setHistory] = useState<RatingHistoryPoint[]>([]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [p, g, r, h] = await Promise.all([
        dataService.getProfile(),
        dataService.listGames(),
        dataService.listReviews(),
        dataService.ratingHistory(),
      ]);
      if (!active) return;
      setProfile(p);
      setGames(g);
      setReviews(r);
      setHistory(h);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo<StatsBundle | null>(
    () => (games.length ? aggregateStats({ games, reviews }) : null),
    [games, reviews],
  );

  if (loading) {
    return (
      <div className="flex justify-center p-12">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-fg">{tr.stats.title}</h1>
          <p className="text-sm text-fg-subtle">{tr.stats.subtitle}</p>
        </div>
        {profile && (
          <div className="flex gap-4">
            <RatingTile
              label={tr.stats.rating}
              value={Math.round(profile.rating)}
              note={`± ${Math.round(profile.ratingDeviation)}`}
            />
            <RatingTile label={tr.stats.estimatedRating} value={profile.estimatedRating} />
          </div>
        )}
      </header>

      {!stats ? (
        <EmptyState title={tr.stats.title} description={tr.stats.noData} />
      ) : (
        <>
          <RecordRow stats={stats} />

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title={tr.stats.ratingEvolution} subtitle={tr.stats.ratingNote} />
              <CardBody>
                <RatingChart history={history} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title={tr.stats.monthlyActivity} />
              <CardBody>
                <MonthlyChart stats={stats} />
              </CardBody>
            </Card>
          </div>

          {stats.accuracyTrend.length > 0 && (
            <Card>
              <CardHeader title={tr.stats.accuracyTrend} />
              <CardBody>
                <AccuracyChart stats={stats} />
              </CardBody>
            </Card>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader title={tr.stats.byColor} />
              <CardBody className="space-y-2">
                <ColorRow label={tr.common.white} w={stats.byColor.white} />
                <ColorRow label={tr.common.black} w={stats.byColor.black} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title={tr.stats.byTimeControl} />
              <CardBody>
                <BucketList buckets={stats.byTimePreset} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title={tr.stats.byBotElo} />
              <CardBody>
                <BucketList buckets={stats.byBotElo} />
              </CardBody>
            </Card>
          </div>

          {stats.openings.length > 0 && (
            <Card>
              <CardHeader title={tr.stats.openings} />
              <CardBody>
                <BucketList buckets={stats.openings.slice(0, 8)} />
              </CardBody>
            </Card>
          )}

          {stats.reviewedMoves > 0 ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader
                  title={tr.stats.classificationProfile}
                  subtitle={`${stats.reviewedGames} ${tr.stats.reviewedGames}`}
                />
                <CardBody>
                  <ClassificationBars stats={stats} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader title={tr.stats.phases} />
                <CardBody>
                  <PhaseTable phases={stats.phases} />
                </CardBody>
              </Card>
            </div>
          ) : (
            <Card>
              <CardBody>
                <p className="py-4 text-center text-sm text-fg-subtle">{tr.stats.noReviews}</p>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title={tr.stats.weaknesses} />
            <CardBody>
              {stats.weaknesses.length === 0 ? (
                <p className="py-2 text-sm text-fg-subtle">{tr.stats.noWeaknesses}</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {stats.weaknesses.map((w) => (
                    <WeaknessCard key={w.id} w={w} />
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}

function RatingTile({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="rounded-md border border-border px-4 py-2 text-right">
      <div className="text-xs text-fg-subtle">{label}</div>
      <div className="text-2xl font-semibold text-fg">{value}</div>
      {note && <div className="text-[11px] text-fg-subtle">{note}</div>}
    </div>
  );
}

function RecordRow({ stats }: { stats: StatsBundle }) {
  const tr = t();
  const { totals, averageAccuracy } = stats;
  const cells = [
    { label: tr.stats.gamesPlayed, value: String(totals.games) },
    { label: tr.stats.wins, value: String(totals.wins) },
    { label: tr.stats.losses, value: String(totals.losses) },
    { label: tr.stats.draws, value: String(totals.draws) },
    { label: tr.stats.winRate, value: `${Math.round(totals.winRate * 100)}%` },
    { label: tr.stats.currentStreak, value: String(totals.currentStreak) },
    { label: tr.stats.bestStreak, value: String(totals.bestStreak) },
    {
      label: tr.stats.avgAccuracy,
      value: averageAccuracy === null ? '—' : averageAccuracy.toFixed(1),
    },
  ];
  return (
    <Card>
      <CardBody>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {cells.map((c) => (
            <div key={c.label} className="text-center">
              <div className="text-xl font-semibold text-fg">{c.value}</div>
              <div className="text-[11px] text-fg-subtle">{c.label}</div>
            </div>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

function RatingChart({ history }: { history: RatingHistoryPoint[] }) {
  const data = history.map((h, i) => ({ i, rating: Math.round(h.rating), at: h.at.slice(0, 10) }));
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
          <XAxis dataKey="at" tick={{ fontSize: 10 }} minTickGap={24} />
          <YAxis tick={{ fontSize: 10 }} domain={['dataMin - 50', 'dataMax + 50']} width={44} />
          <RTooltip />
          <Line
            type="monotone"
            dataKey="rating"
            stroke="#20c4a2"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function MonthlyChart({ stats }: { stats: StatsBundle }) {
  const data = stats.monthly.map((m) => ({
    month: m.month,
    [t().stats.wins]: m.wins,
    [t().stats.losses]: m.losses,
    [t().stats.draws]: m.draws,
  }));
  const tr = t();
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -24 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
          <XAxis dataKey="month" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} allowDecimals={false} width={28} />
          <RTooltip />
          <Bar dataKey={tr.stats.wins} stackId="a" fill="#22a06b" isAnimationActive={false} />
          <Bar dataKey={tr.stats.draws} stackId="a" fill="#8a8f98" isAnimationActive={false} />
          <Bar dataKey={tr.stats.losses} stackId="a" fill="#c0392b" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function AccuracyChart({ stats }: { stats: StatsBundle }) {
  const data = stats.accuracyTrend.map((p, i) => ({ i: i + 1, accuracy: Number(p.accuracy.toFixed(1)) }));
  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
          <XAxis dataKey="i" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} domain={[0, 100]} width={32} />
          <RTooltip />
          <Line
            type="monotone"
            dataKey="accuracy"
            stroke="#3b82f6"
            strokeWidth={2}
            dot={{ r: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function ColorRow({ label, w }: { label: string; w: { games: number; wins: number; winRate: number } }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-fg">{label}</span>
      <span className="text-fg-subtle">
        {w.wins}/{w.games} · {Math.round(w.winRate * 100)}%
      </span>
    </div>
  );
}

function BucketList({ buckets }: { buckets: BucketStat[] }) {
  const tr = t();
  if (buckets.length === 0) return <p className="text-sm text-fg-subtle">—</p>;
  const max = Math.max(...buckets.map((b) => b.games), 1);
  return (
    <ul className="space-y-1.5">
      {buckets.map((b) => (
        <li key={b.key} className="text-sm">
          <div className="flex items-center justify-between">
            <span className="truncate text-fg">{b.label}</span>
            <span className="shrink-0 text-fg-subtle">
              {b.games} {tr.stats.games.toLowerCase()} · {Math.round(b.winRate * 100)}%
            </span>
          </div>
          <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full bg-brand" style={{ width: `${(b.games / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function ClassificationBars({ stats }: { stats: StatsBundle }) {
  const total = stats.reviewedMoves || 1;
  return (
    <ul className="space-y-1.5">
      {CLASSIFICATIONS.map((c) => {
        const n = stats.classification[c];
        if (n === 0) return null;
        const style = classStyle(c);
        return (
          <li key={c} className="text-sm">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-fg">
                <span style={{ color: style.color }}>{style.glyph}</span>
                {classLabel(c)}
              </span>
              <span className="text-fg-subtle">
                {n} · {Math.round((n / total) * 100)}%
              </span>
            </div>
            <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
              <div
                className="h-full"
                style={{ width: `${(n / total) * 100}%`, backgroundColor: style.color }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function PhaseTable({ phases }: { phases: PhaseStat[] }) {
  const tr = t();
  const label: Record<PhaseStat['phase'], string> = {
    opening: tr.stats.opening,
    middlegame: tr.stats.middlegame,
    endgame: tr.stats.endgame,
  };
  const data = phases.map((p) => ({ name: label[p.phase], errorRate: Number(p.errorRate.toFixed(1)), moves: p.moves }));
  return (
    <div className="space-y-3">
      <div className="h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -24 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 10 }} width={28} />
            <RTooltip formatter={(v: number) => [v, tr.stats.errorRate]} />
            <Bar dataKey="errorRate" isAnimationActive={false}>
              {data.map((_, i) => (
                <Cell key={i} fill={['#22a06b', '#e0a200', '#c0392b'][i] ?? '#20c4a2'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center text-xs text-fg-subtle">
        {phases.map((p) => (
          <div key={p.phase}>
            <div className="text-fg">{label[p.phase]}</div>
            <div>
              {p.moves} {tr.stats.moves.toLowerCase()}
            </div>
            <div>{p.avgAccuracy === null ? '—' : `${p.avgAccuracy.toFixed(0)}% prec.`}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function WeaknessCard({ w }: { w: Weakness }) {
  const tr = t();
  const tone = w.severity === 'high' ? 'danger' : w.severity === 'medium' ? 'warning' : 'neutral';
  return (
    <div className="rounded-md border border-border p-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="font-medium text-fg">{w.title}</span>
        <Badge tone={tone}>{w.severity}</Badge>
      </div>
      <p className="text-sm text-fg-subtle">{w.detail}</p>
      <p className="mt-1 text-[11px] text-fg-subtle">
        {tr.stats.sample}: {w.sample}
      </p>
    </div>
  );
}
