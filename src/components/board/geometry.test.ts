import { describe, it, expect } from 'vitest';
import { squareToPercent, isLightSquare, parseFenBoard } from './geometry';
import { STARTING_FEN } from '@/domain/chess/types';

describe('board geometry', () => {
  it('maps a1 to bottom-left when white is at the bottom', () => {
    expect(squareToPercent('a1', 'white')).toEqual({ x: 0, y: 87.5 });
    expect(squareToPercent('h8', 'white')).toEqual({ x: 87.5, y: 0 });
  });

  it('flips coordinates for black orientation', () => {
    expect(squareToPercent('a1', 'black')).toEqual({ x: 87.5, y: 0 });
    expect(squareToPercent('h8', 'black')).toEqual({ x: 0, y: 87.5 });
  });

  it('knows a1 is dark and h1 is light', () => {
    expect(isLightSquare('a1')).toBe(false);
    expect(isLightSquare('h1')).toBe(true);
    expect(isLightSquare('e4')).toBe(true);
  });

  it('parses the starting FEN into 32 pieces', () => {
    const map = parseFenBoard(STARTING_FEN);
    expect(map.size).toBe(32);
    expect(map.get('e1')).toEqual({ type: 'k', color: 'w' });
    expect(map.get('d8')).toEqual({ type: 'q', color: 'b' });
    expect(map.get('a2')).toEqual({ type: 'p', color: 'w' });
  });
});
