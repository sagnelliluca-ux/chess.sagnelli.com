import { useState } from 'react';
import { Card, CardBody, Button, Segmented, Field, Input } from '@/components/ui';
import { EloSelector } from './EloSelector';
import { TIME_PRESETS, GROUP_LABELS, presetToTimeControl, customTimeControl } from './timeControls';
import { botName, styleLabel } from '@/features/bots/botProfile';
import type { BotStyle, Color, TimeControl } from '@/types';
import type { MatchConfig } from './gameStore';
import { cn } from '@/lib/cn';
import { t } from '@/i18n';
import { IconPlay } from '@/components/icons';
import { validateFenString, STARTING_FEN } from '@/domain/chess/fen';

const LAST_KEY = 'chess-sagnelli-last-match';

function loadLast(): Partial<MatchConfig> | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    return raw ? (JSON.parse(raw) as Partial<MatchConfig>) : null;
  } catch {
    return null;
  }
}

export function PlaySetup({ onStart }: { onStart: (config: MatchConfig) => void }) {
  const tr = t();
  const last = loadLast();
  const [elo, setElo] = useState(last?.bot?.targetElo ?? 1200);
  const [style, setStyle] = useState<BotStyle>(last?.bot?.style ?? 'balanced');
  const [color, setColor] = useState<Color | 'random'>(last?.humanColor ?? 'white');
  const [presetKey, setPresetKey] = useState('10+0');
  const [customOpen, setCustomOpen] = useState(false);
  const [customMin, setCustomMin] = useState(10);
  const [customInc, setCustomInc] = useState(0);
  const [fenOpen, setFenOpen] = useState(false);
  const [fen, setFen] = useState('');

  const fenTrimmed = fen.trim();
  const fenState = fenOpen && fenTrimmed ? validateFenString(fenTrimmed) : null;
  const fenInvalid = fenState !== null && !fenState.ok;

  const resolveTime = (): TimeControl => {
    if (customOpen) return customTimeControl(customMin, customInc);
    const preset = TIME_PRESETS.find((p) => p.key === presetKey) ?? TIME_PRESETS[6]!;
    return presetToTimeControl(preset);
  };

  const start = (mode: MatchConfig['mode']) => {
    const startFen = fenOpen && fenState?.ok ? fenTrimmed : undefined;
    const config: MatchConfig = {
      mode,
      humanColor: color,
      bot: { targetElo: elo, style, name: botName(elo) },
      time: resolveTime(),
      ...(startFen && startFen !== STARTING_FEN ? { startFen } : {}),
    };
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify(config));
    } catch {
      /* ignore */
    }
    onStart(config);
  };

  const grouped = Object.entries(GROUP_LABELS) as [keyof typeof GROUP_LABELS, string][];

  return (
    <div className="mx-auto max-w-2xl space-y-5 p-6">
      <Card>
        <CardBody className="space-y-5 pt-5">
          <div>
            <h2 className="text-sm font-semibold text-fg">{tr.play.elo}</h2>
            <p className="mb-3 text-xs text-fg-subtle">{botName(elo)} · {styleLabel(style)}</p>
            <EloSelector value={elo} onChange={setElo} />
          </div>

          <Field label={tr.play.style}>
            <Segmented
              value={style}
              onChange={setStyle}
              options={[
                { value: 'balanced', label: tr.play.styleBalanced },
                { value: 'aggressive', label: tr.play.styleAggressive },
                { value: 'defensive', label: tr.play.styleDefensive },
                { value: 'positional', label: tr.play.stylePositional },
              ]}
            />
          </Field>

          <Field label={tr.play.color}>
            <Segmented
              value={color}
              onChange={setColor}
              options={[
                { value: 'white', label: tr.common.white },
                { value: 'random', label: tr.common.random },
                { value: 'black', label: tr.common.black },
              ]}
            />
          </Field>

          <Field label={tr.play.timeControl}>
            <div className="space-y-2">
              {grouped.map(([group, label]) => {
                const presets = TIME_PRESETS.filter((p) => p.group === group);
                return (
                  <div key={group} className="flex items-center gap-2">
                    <span className="w-16 shrink-0 text-xs font-medium text-fg-subtle">{label}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {presets.map((p) => (
                        <button
                          key={p.key}
                          onClick={() => {
                            setPresetKey(p.key);
                            setCustomOpen(false);
                          }}
                          className={cn(
                            'h-8 rounded-md border px-3 text-xs font-medium transition-colors',
                            !customOpen && presetKey === p.key
                              ? 'border-brand bg-brand-muted text-brand'
                              : 'border-border text-fg-muted hover:bg-surface-2',
                          )}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
              <button
                onClick={() => setCustomOpen((v) => !v)}
                className={cn(
                  'h-8 rounded-md border px-3 text-xs font-medium transition-colors',
                  customOpen
                    ? 'border-brand bg-brand-muted text-brand'
                    : 'border-border text-fg-muted hover:bg-surface-2',
                )}
              >
                Personalizado
              </button>
              {customOpen && (
                <div className="flex items-end gap-3 pt-1">
                  <Field label="Minutos" className="w-28">
                    <Input
                      type="number"
                      min={0}
                      max={180}
                      value={customMin}
                      onChange={(e) => setCustomMin(Number(e.target.value))}
                    />
                  </Field>
                  <Field label="Incremento (s)" className="w-32">
                    <Input
                      type="number"
                      min={0}
                      max={60}
                      value={customInc}
                      onChange={(e) => setCustomInc(Number(e.target.value))}
                    />
                  </Field>
                </div>
              )}
            </div>
          </Field>

          <div>
            <button
              type="button"
              onClick={() => setFenOpen((v) => !v)}
              className={cn(
                'h-8 rounded-md border px-3 text-xs font-medium transition-colors',
                fenOpen
                  ? 'border-brand bg-brand-muted text-brand'
                  : 'border-border text-fg-muted hover:bg-surface-2',
              )}
            >
              {tr.fen.startFrom}
            </button>
            {fenOpen && (
              <div className="pt-2">
                <Input
                  placeholder={tr.fen.paste}
                  value={fen}
                  onChange={(e) => setFen(e.target.value)}
                  aria-label={tr.fen.startFrom}
                  aria-invalid={fenInvalid}
                />
                <div className="mt-1 flex items-center justify-between">
                  <span
                    className={cn(
                      'text-xs',
                      fenInvalid ? 'text-danger' : fenState?.ok ? 'text-success' : 'text-fg-subtle',
                    )}
                  >
                    {fenTrimmed
                      ? fenInvalid
                        ? `${tr.fen.invalid}: ${fenState?.error ?? ''}`
                        : tr.fen.valid
                      : tr.fen.paste}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFen(STARTING_FEN)}
                    className="text-xs text-fg-subtle underline-offset-2 hover:underline"
                  >
                    {tr.fen.useStart}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-1">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              leftIcon={<IconPlay size={18} />}
              onClick={() => start('bot')}
              disabled={fenInvalid}
            >
              {tr.play.title}
            </Button>
            <Button variant="outline" size="lg" onClick={() => start('local')} disabled={fenInvalid}>
              2 jugadores
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
