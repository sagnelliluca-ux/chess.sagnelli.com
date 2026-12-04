import * as RadixSlider from '@radix-ui/react-slider';
import { cn } from '@/lib/cn';

export interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onValueChange: (value: number) => void;
  onValueCommit?: (value: number) => void;
  /** Tick marks rendered along the track, as raw values. */
  marks?: number[];
  className?: string;
  'aria-label'?: string;
  disabled?: boolean;
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onValueChange,
  onValueCommit,
  marks,
  className,
  disabled,
  ...aria
}: SliderProps) {
  const range = max - min || 1;
  return (
    <div className={cn('relative w-full', className)}>
      <RadixSlider.Root
        className="relative flex h-6 w-full touch-none select-none items-center"
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={(v) => onValueChange(v[0] ?? min)}
        onValueCommit={(v) => onValueCommit?.(v[0] ?? min)}
        aria-label={aria['aria-label']}
      >
        <RadixSlider.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-surface-3">
          <RadixSlider.Range className="absolute h-full rounded-full bg-brand" />
        </RadixSlider.Track>
        <RadixSlider.Thumb
          className={cn(
            'block h-5 w-5 rounded-full border-2 border-brand bg-surface shadow transition-transform',
            'hover:scale-110 focus-visible:shadow-focus focus-visible:outline-none',
            'disabled:opacity-50',
          )}
        />
      </RadixSlider.Root>
      {marks && marks.length > 0 && (
        <div className="pointer-events-none absolute inset-x-2.5 top-1.5 h-1.5">
          {marks.map((m) => {
            const pct = ((m - min) / range) * 100;
            return (
              <span
                key={m}
                className="absolute top-0 h-1.5 w-px -translate-x-1/2 bg-border-strong/60"
                style={{ left: `${pct}%` }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
