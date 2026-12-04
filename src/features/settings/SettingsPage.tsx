import { useState } from 'react';
import { PageHeader, PageBody } from '@/components/PageHeader';
import {
  Button,
  Card,
  CardHeader,
  CardBody,
  Switch,
  Select,
  Field,
  Input,
  Segmented,
  toast,
} from '@/components/ui';
import { useProfileStore } from '@/stores/profileStore';
import { useUIStore } from '@/stores/uiStore';
import { dataService } from '@/services/dataService';
import { parseBackup, serializeBackup } from '@/domain/storage/backup';
import { downloadText, pickTextFile, safeFilename } from '@/lib/fileIo';
import type { AppSettings } from '@/types';

const APP_VERSION = '0.1.0';

export function SettingsPage() {
  const settings = useProfileStore((s) => s.settings);
  const updateSettings = useProfileStore((s) => s.updateSettings);
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const setLocale = useUIStore((s) => s.setLocale);
  const locale = useUIStore((s) => s.locale);

  if (!settings) {
    return (
      <>
        <PageHeader title="Ajustes" />
        <PageBody>
          <div className="p-6 text-sm text-fg-muted">Cargando ajustes…</div>
        </PageBody>
      </>
    );
  }

  const set = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) =>
    void updateSettings({ [key]: value } as Partial<AppSettings>);

  return (
    <>
      <PageHeader title="Ajustes" subtitle="Personaliza la aplicación" />
      <PageBody>
        <div className="mx-auto max-w-3xl space-y-5 p-6">
          <Card>
            <CardHeader title="Apariencia" subtitle="Tema e idioma de la interfaz" />
            <CardBody className="space-y-4">
              <Row label="Tema">
                <Segmented
                  value={theme}
                  onChange={(v) => {
                    setTheme(v);
                    set('theme', v);
                  }}
                  options={[
                    { value: 'light', label: 'Claro' },
                    { value: 'dark', label: 'Oscuro' },
                  ]}
                />
              </Row>
              <Row label="Idioma">
                <Segmented
                  value={locale}
                  onChange={(v) => {
                    setLocale(v);
                    set('locale', v);
                  }}
                  options={[
                    { value: 'es', label: 'Español' },
                    { value: 'en', label: 'English' },
                  ]}
                />
              </Row>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Tablero" subtitle="Ayudas visuales y animaciones" />
            <CardBody className="space-y-4">
              <Row label="Mostrar coordenadas">
                <Switch
                  checked={settings.showCoordinates}
                  onCheckedChange={(v) => set('showCoordinates', v)}
                />
              </Row>
              <Row label="Resaltar movimientos legales">
                <Switch
                  checked={settings.showLegalMoves}
                  onCheckedChange={(v) => set('showLegalMoves', v)}
                />
              </Row>
              <Row label="Resaltar última jugada">
                <Switch
                  checked={settings.showLastMove}
                  onCheckedChange={(v) => set('showLastMove', v)}
                />
              </Row>
              <Row label="Sonidos">
                <Switch
                  checked={settings.soundEnabled}
                  onCheckedChange={(v) => set('soundEnabled', v)}
                />
              </Row>
              <Row label="Voltear tablero automáticamente">
                <Switch checked={settings.autoFlip} onCheckedChange={(v) => set('autoFlip', v)} />
              </Row>
              <Row label="Tema del tablero">
                <Select
                  value={settings.boardTheme}
                  onChange={(e) => set('boardTheme', e.target.value)}
                  className="w-44"
                  options={[
                    { value: 'emerald', label: 'Esmeralda' },
                    { value: 'classic', label: 'Clásico' },
                    { value: 'slate', label: 'Pizarra' },
                    { value: 'walnut', label: 'Nogal' },
                  ]}
                />
              </Row>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Motor y rendimiento"
              subtitle="Presupuesto de recursos para Stockfish"
            />
            <CardBody className="grid grid-cols-2 gap-4">
              <Field label="Hilos (análisis)">
                <Input
                  type="number"
                  min={1}
                  max={16}
                  value={settings.analysisThreads}
                  onChange={(e) => set('analysisThreads', clampInt(e.target.value, 1, 16))}
                />
              </Field>
              <Field label="Hash MB (análisis)">
                <Input
                  type="number"
                  min={16}
                  max={4096}
                  step={16}
                  value={settings.analysisHashMb}
                  onChange={(e) => set('analysisHashMb', clampInt(e.target.value, 16, 4096))}
                />
              </Field>
              <Field label="Hilos (juego)">
                <Input
                  type="number"
                  min={1}
                  max={8}
                  value={settings.playThreads}
                  onChange={(e) => set('playThreads', clampInt(e.target.value, 1, 8))}
                />
              </Field>
              <Field label="Hash MB (juego)">
                <Input
                  type="number"
                  min={16}
                  max={1024}
                  step={16}
                  value={settings.playHashMb}
                  onChange={(e) => set('playHashMb', clampInt(e.target.value, 16, 1024))}
                />
              </Field>
              <Field label="Profundidad de Game Review">
                <Input
                  type="number"
                  min={8}
                  max={30}
                  value={settings.reviewDepth}
                  onChange={(e) => set('reviewDepth', clampInt(e.target.value, 8, 30))}
                />
              </Field>
              <Field label="Líneas MultiPV (review)">
                <Input
                  type="number"
                  min={1}
                  max={5}
                  value={settings.reviewMultiPv}
                  onChange={(e) => set('reviewMultiPv', clampInt(e.target.value, 1, 5))}
                />
              </Field>
            </CardBody>
          </Card>

          <StorageCard />

          <p className="pb-4 text-center text-xs text-fg-subtle">
            Chess Sagnelli · versión {APP_VERSION}
          </p>
        </div>
      </PageBody>
    </>
  );
}

function StorageCard() {
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);

  const doExport = async () => {
    setBusy('export');
    try {
      const snapshot = await dataService.exportAll();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadText(
        `${safeFilename(`chess-sagnelli-backup-${stamp}`)}.json`,
        serializeBackup(snapshot),
        'application/json',
      );
      toast.success('Copia exportada', 'Se descargó un archivo JSON con todos tus datos.');
    } catch (err) {
      toast.danger('No se pudo exportar', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const doImport = async () => {
    const picked = await pickTextFile('.json');
    if (!picked) return;
    setBusy('import');
    try {
      const snapshot = parseBackup(picked.text);
      const res = await dataService.importAll(snapshot);
      toast.success(
        'Copia restaurada',
        `${res.games} partida(s) y ${res.exercises} ejercicio(s). La app se recargará.`,
      );
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      toast.danger('No se pudo importar', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardHeader title="Almacenamiento" subtitle="Copia de seguridad de tus datos locales" />
      <CardBody className="space-y-3">
        <p className="text-sm text-fg-subtle">
          Exporta todos tus datos (perfil, ajustes, partidas, historial de rating y ejercicios) a un
          archivo JSON, o restáuralos en otro equipo. Los análisis de partidas se recalculan
          volviendo a usar Game Review.
        </p>
        <div className="flex gap-2">
          <Button onClick={doExport} disabled={busy !== null} data-testid="export-backup">
            {busy === 'export' ? 'Exportando…' : 'Exportar copia'}
          </Button>
          <Button variant="secondary" onClick={doImport} disabled={busy !== null}>
            {busy === 'import' ? 'Importando…' : 'Importar copia'}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-sm text-fg">{label}</span>
      {children}
    </div>
  );
}

function clampInt(raw: string, min: number, max: number): number {
  const n = Math.round(Number(raw));
  if (Number.isNaN(n)) return min;
  return Math.min(max, Math.max(min, n));
}
