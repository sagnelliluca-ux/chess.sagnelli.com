import { useEffect, useState } from 'react';
import { Slider } from '@/components/ui';
import { ELO_MAX, ELO_MIN, clampElo } from '@/domain/engine/strength';
import { levelForElo, levelLabel } from './levels';
import { cn } from '@/lib/cn';
import { t } from '@/i18n';

/**
 * Synced ELO control: a slider (marks every 50) and an exact numeric input,
 * both bound to the same value. Any integer in [100, 3200] is selectable; the
 * value is never rounded to the 50-step marks. Out-of-range input is clamped on
 * commit.
 */
export function EloSelector({
  value,
  onChange,
}: {
  value: number;
  onChange: (elo: number) => void;
}) {
  const tr = t();
  const [text, setText] = useState(String(value));
  const level = levelForElo(value);

  // Keep the text field in sync when the value changes from the slider.
  useEffect(() => {
    setText(String(value));
  }, [value]);

  // Marks every 50 points (rendered as subtle ticks on the track).
  const firstMark = Math.ceil(ELO_MIN / 50) * 50;
  const marks: number[] = Array.from(
    { length: Math.floor((ELO_MAX - firstMark) / 50) + 1 },
    (_, i) => firstMark + i * 50,
  );

  const commitText = () => {
    const parsed = parseInt(text.replace(/[^0-9]/g, ''), 10);
    if (Number.isNaN(parsed)) {
      setText(String(value));
      return;
    }
    const clamped = clampElo(parsed);
    onChange(clamped);
    setText(String(clamped));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between">
        <div>
          <span className="text-3xl font-bold tabular-nums text-fg" data-testid="elo-value">
            {value}
          </span>
          <span className="ml-1 text-sm text-fg-muted">ELO</span>
        </div>
        <span className={cn('text-sm font-semibold', level.tone)}>{levelLabel(value)}</span>
      </div>

      <Slider
        value={value}
        min={ELO_MIN}
        max={ELO_MAX}
        step={1}
        marks={marks.filter((_, i) => i % 2 === 0)}
        onValueChange={(v) => onChange(clampElo(v))}
        aria-label={tr.play.elo}
      />

      <div className="flex items-center gap-2">
        <input
          type="number"
          inputMode="numeric"
          min={ELO_MIN}
          max={ELO_MAX}
          value={text}
          data-testid="elo-input"
          onChange={(e) => setText(e.target.value)}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitText();
          }}
          className="h-10 w-28 rounded-md border border-border bg-surface px-3 text-center text-sm tabular-nums text-fg focus-visible:border-brand focus-visible:shadow-focus"
        />
        <span className="text-xs text-fg-subtle">{tr.play.eloHint}</span>
      </div>
    </div>
  );
}
