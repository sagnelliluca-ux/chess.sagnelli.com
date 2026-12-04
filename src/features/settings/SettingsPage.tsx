import { PageHeader, PageBody } from '@/components/PageHeader';
import { Card, CardHeader, CardBody, Switch, Select, Field, Input, Segmented } from '@/components/ui';
import { useProfileStore } from '@/stores/profileStore';
import { useUIStore } from '@/stores/uiStore';
import type { AppSettings } from '@/types';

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
        </div>
      </PageBody>
    </>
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
