import type { TimeControl } from '@/types';

export interface TimePreset {
  key: string;
  label: string;
  group: 'bullet' | 'blitz' | 'rapid' | 'classical' | 'unlimited';
  baseSeconds: number;
  incrementSeconds: number;
}

export const TIME_PRESETS: TimePreset[] = [
  { key: '1+0', label: '1 min', group: 'bullet', baseSeconds: 60, incrementSeconds: 0 },
  { key: '2+1', label: '2 | 1', group: 'bullet', baseSeconds: 120, incrementSeconds: 1 },
  { key: '3+0', label: '3 min', group: 'blitz', baseSeconds: 180, incrementSeconds: 0 },
  { key: '3+2', label: '3 | 2', group: 'blitz', baseSeconds: 180, incrementSeconds: 2 },
  { key: '5+0', label: '5 min', group: 'blitz', baseSeconds: 300, incrementSeconds: 0 },
  { key: '5+3', label: '5 | 3', group: 'blitz', baseSeconds: 300, incrementSeconds: 3 },
  { key: '10+0', label: '10 min', group: 'rapid', baseSeconds: 600, incrementSeconds: 0 },
  { key: '10+5', label: '10 | 5', group: 'rapid', baseSeconds: 600, incrementSeconds: 5 },
  { key: '15+10', label: '15 | 10', group: 'rapid', baseSeconds: 900, incrementSeconds: 10 },
  { key: '30+0', label: '30 min', group: 'classical', baseSeconds: 1800, incrementSeconds: 0 },
  { key: '30+20', label: '30 | 20', group: 'classical', baseSeconds: 1800, incrementSeconds: 20 },
  { key: 'unlimited', label: 'Sin límite', group: 'unlimited', baseSeconds: 0, incrementSeconds: 0 },
];

export const GROUP_LABELS: Record<TimePreset['group'], string> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
  unlimited: 'Libre',
};

export function presetToTimeControl(p: TimePreset): TimeControl {
  return { baseSeconds: p.baseSeconds, incrementSeconds: p.incrementSeconds, preset: p.group };
}

export function customTimeControl(baseMinutes: number, incrementSeconds: number): TimeControl {
  return {
    baseSeconds: Math.max(0, Math.round(baseMinutes * 60)),
    incrementSeconds: Math.max(0, Math.round(incrementSeconds)),
    preset: 'custom',
  };
}
