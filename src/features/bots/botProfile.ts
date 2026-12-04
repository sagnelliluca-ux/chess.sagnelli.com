import type { BotStyle } from '@/types';
import { levelLabel } from '@/features/play/levels';

/** Deterministic original bot names across the ELO spectrum. */
const NAMES = [
  'Peón',
  'Aprendiz',
  'Escudero',
  'Centinela',
  'Táctico',
  'Estratega',
  'Veterano',
  'Maestro',
  'Oráculo',
  'Titán',
];

export function botName(elo: number): string {
  const idx = Math.min(NAMES.length - 1, Math.floor((elo - 100) / 310));
  return `${NAMES[idx]} ${elo}`;
}

export function styleLabel(style: BotStyle): string {
  switch (style) {
    case 'aggressive':
      return 'Agresivo';
    case 'defensive':
      return 'Defensivo';
    case 'positional':
      return 'Posicional';
    default:
      return 'Equilibrado';
  }
}

export function botDescriptor(elo: number, style: BotStyle): string {
  return `${levelLabel(elo)} · ${styleLabel(style)}`;
}
