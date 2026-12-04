import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, CardBody, EmptyState, Input, Modal, Select, Spinner, Switch, toast } from '@/components/ui';
import { dataService } from '@/services/dataService';
import { downloadText, pickTextFile, safeFilename } from '@/lib/fileIo';
import { exportRecordPgn, pgnTextToSaveInputs } from './pgnAdapters';
import { t } from '@/i18n';
import type { GameResult, GameSummary } from '@/types';

type ResultFilter = 'all' | GameResult;

export function LibraryPage() {
  const tr = t();
  const [games, setGames] = useState<GameSummary[] | null>(null);
  const [query, setQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [reviewedOnly, setReviewedOnly] = useState(false);
  const [resultFilter, setResultFilter] = useState<ResultFilter>('all');
  const [pgnModal, setPgnModal] = useState<{ title: string; text: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<GameSummary | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const list = await dataService.listGames();
    setGames(list);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const filtered = useMemo(() => {
    if (!games) return [];
    const q = query.trim().toLowerCase();
    return games.filter((g) => {
      if (favoritesOnly && !g.favorite) return false;
      if (reviewedOnly && !g.reviewed) return false;
      if (resultFilter !== 'all' && g.result !== resultFilter) return false;
      if (q) {
        const hay = `${g.whiteName} ${g.blackName} ${g.openingName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [games, query, favoritesOnly, reviewedOnly, resultFilter]);

  const onToggleFavorite = async (g: GameSummary) => {
    await dataService.setFavorite(g.id, !g.favorite);
    setGames((prev) =>
      prev ? prev.map((x) => (x.id === g.id ? { ...x, favorite: !g.favorite } : x)) : prev,
    );
  };

  const onExport = async (g: GameSummary) => {
    const record = await dataService.getGame(g.id);
    if (!record) return;
    const text = exportRecordPgn(record);
    downloadText(`${safeFilename(`${record.whiteName}_vs_${record.blackName}`)}.pgn`, text);
  };

  const onViewPgn = async (g: GameSummary) => {
    const record = await dataService.getGame(g.id);
    if (!record) return;
    setPgnModal({ title: `${record.whiteName} – ${record.blackName}`, text: exportRecordPgn(record) });
  };

  const onDelete = async () => {
    if (!pendingDelete) return;
    await dataService.deleteGame(pendingDelete.id);
    setPendingDelete(null);
    await reload();
  };

  const onImport = async () => {
    const picked = await pickTextFile();
    if (!picked) return;
    setBusy(true);
    try {
      const inputs = pgnTextToSaveInputs(picked.text);
      if (inputs.length === 0) {
        toast.warning(tr.library.importFailed, 'No se encontraron partidas.');
        return;
      }
      for (const input of inputs) await dataService.saveGame(input);
      toast.success(tr.library.imported(inputs.length));
      await reload();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      toast.danger(tr.library.importFailed, message);
    } finally {
      setBusy(false);
    }
  };

  const copyPgn = async () => {
    if (!pgnModal) return;
    try {
      await navigator.clipboard.writeText(pgnModal.text);
      toast.success(tr.common.copied);
    } catch {
      toast.warning(tr.common.copy, 'El portapapeles no está disponible.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl p-6">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-fg">{tr.library.title}</h1>
          <p className="text-sm text-fg-subtle">{tr.library.subtitle}</p>
        </div>
        <Button onClick={onImport} disabled={busy} data-testid="import-pgn">
          {busy ? <Spinner size={16} /> : tr.library.importPgn}
        </Button>
      </div>

      <Card className="mb-4">
        <CardBody className="flex flex-wrap items-center gap-4">
          <div className="min-w-[14rem] flex-1">
            <Input
              placeholder={tr.library.searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={tr.common.search}
            />
          </div>
          <Select
            aria-label={tr.library.filterResult}
            value={resultFilter}
            onChange={(e) => setResultFilter(e.target.value as ResultFilter)}
            options={[
              { value: 'all', label: tr.common.all },
              { value: '1-0', label: '1–0' },
              { value: '0-1', label: '0–1' },
              { value: '1/2-1/2', label: '½–½' },
            ]}
          />
          <label className="flex items-center gap-2 text-sm text-fg">
            <Switch checked={favoritesOnly} onCheckedChange={setFavoritesOnly} />
            {tr.library.favoritesOnly}
          </label>
          <label className="flex items-center gap-2 text-sm text-fg">
            <Switch checked={reviewedOnly} onCheckedChange={setReviewedOnly} />
            {tr.library.reviewedOnly}
          </label>
        </CardBody>
      </Card>

      {games === null ? (
        <div className="flex justify-center p-12">
          <Spinner />
        </div>
      ) : games.length === 0 ? (
        <EmptyState title={tr.library.title} description={tr.library.empty} />
      ) : filtered.length === 0 ? (
        <EmptyState title={tr.library.title} description={tr.library.noMatches} />
      ) : (
        <Card>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-fg-subtle">
                <th className="p-3 font-medium" />
                <th className="p-3 font-medium">{tr.library.columns.date}</th>
                <th className="p-3 font-medium">{tr.library.columns.players}</th>
                <th className="p-3 font-medium">{tr.library.columns.result}</th>
                <th className="p-3 font-medium">{tr.library.columns.opening}</th>
                <th className="p-3 text-right font-medium">{tr.library.columns.moves}</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((g) => (
                <tr key={g.id} className="border-b border-border/60 last:border-0 hover:bg-surface-2">
                  <td className="p-3">
                    <button
                      aria-label={g.favorite ? 'Quitar de favoritas' : 'Marcar como favorita'}
                      onClick={() => void onToggleFavorite(g)}
                      className={g.favorite ? 'text-amber-400' : 'text-fg-subtle hover:text-fg'}
                    >
                      {g.favorite ? '★' : '☆'}
                    </button>
                  </td>
                  <td className="p-3 text-fg-subtle">{formatDate(g.createdAt)}</td>
                  <td className="p-3 text-fg">
                    {g.whiteName} <span className="text-fg-subtle">–</span> {g.blackName}
                    {g.reviewed && (
                      <Badge tone="info" className="ml-2">
                        {tr.library.reviewed}
                      </Badge>
                    )}
                  </td>
                  <td className="p-3 font-mono text-fg">{resultGlyph(g.result)}</td>
                  <td className="p-3 text-fg-subtle">{g.openingName ?? '—'}</td>
                  <td className="p-3 text-right text-fg-subtle">{g.moveCount}</td>
                  <td className="p-3">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => void onViewPgn(g)}>
                        {tr.library.viewPgn}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void onExport(g)}>
                        {tr.common.export}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setPendingDelete(g)}>
                        {tr.common.delete}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal
        open={!!pgnModal}
        onOpenChange={(o) => !o && setPgnModal(null)}
        title={pgnModal?.title}
        size="lg"
      >
        <pre className="max-h-[50vh] overflow-auto rounded-md bg-surface-2 p-4 font-mono text-xs text-fg">
          {pgnModal?.text}
        </pre>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={copyPgn}>
            {tr.common.copy}
          </Button>
          <Button onClick={() => setPgnModal(null)}>{tr.common.close}</Button>
        </div>
      </Modal>

      <Modal
        open={!!pendingDelete}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title={tr.library.deleteGame}
      >
        <p className="text-sm text-fg-subtle">{tr.library.confirmDelete}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setPendingDelete(null)}>
            {tr.common.cancel}
          </Button>
          <Button variant="danger" onClick={() => void onDelete()}>
            {tr.common.delete}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function resultGlyph(result: GameResult): string {
  switch (result) {
    case '1-0':
      return '1–0';
    case '0-1':
      return '0–1';
    case '1/2-1/2':
      return '½–½';
    default:
      return '*';
  }
}
