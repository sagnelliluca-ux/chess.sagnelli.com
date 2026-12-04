/**
 * Opening recognition. This starter table covers common lines; milestone 6
 * embeds the full CC0 `lichess-org/chess-openings` ECO dataset and this lookup
 * switches to it. A move sequence is matched by its SAN prefix; the longest
 * matching entry wins, so more specific names take precedence.
 */
export interface Opening {
  eco: string;
  name: string;
  /** Leading SAN moves that define the line. */
  moves: string[];
}

const OPENINGS: Opening[] = [
  { eco: 'A00', name: 'Apertura de peón de dama', moves: ['d4'] },
  { eco: 'A40', name: 'Defensa moderna', moves: ['d4', 'g6'] },
  { eco: 'A45', name: 'Juego de peón de dama', moves: ['d4', 'Nf6'] },
  { eco: 'D06', name: 'Gambito de dama', moves: ['d4', 'd5', 'c4'] },
  { eco: 'D20', name: 'Gambito de dama aceptado', moves: ['d4', 'd5', 'c4', 'dxc4'] },
  { eco: 'D30', name: 'Gambito de dama declinado', moves: ['d4', 'd5', 'c4', 'e6'] },
  { eco: 'D10', name: 'Defensa eslava', moves: ['d4', 'd5', 'c4', 'c6'] },
  { eco: 'E60', name: 'India de rey', moves: ['d4', 'Nf6', 'c4', 'g6'] },
  { eco: 'E20', name: 'Nimzo-India', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'] },
  { eco: 'A80', name: 'Defensa holandesa', moves: ['d4', 'f5'] },
  { eco: 'B00', name: 'Apertura de peón de rey', moves: ['e4'] },
  { eco: 'B20', name: 'Defensa siciliana', moves: ['e4', 'c5'] },
  { eco: 'B21', name: 'Siciliana, gambito Smith-Morra', moves: ['e4', 'c5', 'd4'] },
  { eco: 'B27', name: 'Siciliana', moves: ['e4', 'c5', 'Nf3'] },
  { eco: 'B90', name: 'Siciliana Najdorf', moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'] },
  { eco: 'C00', name: 'Defensa francesa', moves: ['e4', 'e6'] },
  { eco: 'B10', name: 'Defensa Caro-Kann', moves: ['e4', 'c6'] },
  { eco: 'B01', name: 'Defensa escandinava', moves: ['e4', 'd5'] },
  { eco: 'B07', name: 'Defensa Pirc', moves: ['e4', 'd6'] },
  { eco: 'B02', name: 'Defensa Alekhine', moves: ['e4', 'Nf6'] },
  { eco: 'C20', name: 'Apertura del peón de rey', moves: ['e4', 'e5'] },
  { eco: 'C40', name: 'Defensa Petrov / Ruso', moves: ['e4', 'e5', 'Nf3', 'Nf6'] },
  { eco: 'C44', name: 'Apertura española (preparación)', moves: ['e4', 'e5', 'Nf3', 'Nc6'] },
  { eco: 'C60', name: 'Apertura española (Ruy López)', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { eco: 'C65', name: 'Española, defensa Berlín', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'] },
  { eco: 'C50', name: 'Giuoco Piano (italiana)', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { eco: 'C50', name: 'Apertura italiana, defensa de los dos caballos', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'] },
  { eco: 'C46', name: 'Apertura de los tres caballos', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3'] },
  { eco: 'C37', name: 'Gambito de rey', moves: ['e4', 'e5', 'f4'] },
  { eco: 'C23', name: 'Apertura del alfil', moves: ['e4', 'e5', 'Bc4'] },
  { eco: 'A04', name: 'Apertura Réti', moves: ['Nf3'] },
  { eco: 'A10', name: 'Apertura inglesa', moves: ['c4'] },
  { eco: 'A02', name: 'Apertura Bird', moves: ['f4'] },
];

// Index sorted by descending specificity for longest-prefix matching.
const SORTED = [...OPENINGS].sort((a, b) => b.moves.length - a.moves.length);

/**
 * Detect the opening from the SAN move list (position part of `fen` reserved
 * for the future exact-FEN dataset lookup). Returns the most specific match
 * within the first 14 plies, or null.
 */
export function detectOpening(_fen: string, sans: string[]): { eco: string; name: string } | null {
  if (sans.length === 0) return null;
  const head = sans.slice(0, 14);
  for (const o of SORTED) {
    if (o.moves.length > head.length) continue;
    if (o.moves.every((m, i) => head[i] === m)) {
      return { eco: o.eco, name: o.name };
    }
  }
  return null;
}
