/**
 * Glicko-2 rating system (Mark Glickman). This is the app's own internal
 * rating — explicitly NOT a FIDE/Elo rating — used to track the player's
 * progress against the ELO-configured bots over time.
 *
 * Pure and deterministic: no I/O, no Date. The implementation follows the
 * reference paper "Example of the Glicko-2 system" (Glickman, 2013).
 *
 * Conventions: ratings/RD are kept on the familiar Glicko scale (mean 1500);
 * internally they are converted to the Glicko-2 scale (µ, φ) for the update.
 */

export const GLICKO2_SCALE = 173.7178;
export const DEFAULT_RATING = 1500;
export const DEFAULT_RD = 350;
export const DEFAULT_VOLATILITY = 0.06;
/** System constant τ constrains volatility change; 0.3–1.2 is typical. */
export const DEFAULT_TAU = 0.5;

export interface Glicko2State {
  rating: number;
  rd: number;
  volatility: number;
}

/** One game outcome against an opponent of a known rating/RD. */
export interface Glicko2Result {
  opponentRating: number;
  opponentRd: number;
  /** 1 = win, 0.5 = draw, 0 = loss (from the player's perspective). */
  score: number;
}

export function defaultGlicko2(): Glicko2State {
  return { rating: DEFAULT_RATING, rd: DEFAULT_RD, volatility: DEFAULT_VOLATILITY };
}

function g(phi: number): number {
  return 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
}

function expectedScore(mu: number, muJ: number, phiJ: number): number {
  return 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));
}

/**
 * Update a player's Glicko-2 state after a rating period containing zero or
 * more games. With no games, only the RD increases (uncertainty grows).
 */
export function updateGlicko2(
  state: Glicko2State,
  results: Glicko2Result[],
  tau = DEFAULT_TAU,
): Glicko2State {
  // Step 2: to Glicko-2 scale.
  const mu = (state.rating - DEFAULT_RATING) / GLICKO2_SCALE;
  const phi = state.rd / GLICKO2_SCALE;
  const sigma = state.volatility;

  if (results.length === 0) {
    // Step 6 (no games): φ* only.
    const phiStar = Math.sqrt(phi * phi + sigma * sigma);
    return {
      rating: state.rating,
      rd: clampRd(phiStar * GLICKO2_SCALE),
      volatility: sigma,
    };
  }

  // Step 3: variance (v).
  let vInv = 0;
  // Step 4: delta accumulator.
  let deltaSum = 0;
  for (const r of results) {
    const muJ = (r.opponentRating - DEFAULT_RATING) / GLICKO2_SCALE;
    const phiJ = r.opponentRd / GLICKO2_SCALE;
    const gj = g(phiJ);
    const e = expectedScore(mu, muJ, phiJ);
    vInv += gj * gj * e * (1 - e);
    deltaSum += gj * (r.score - e);
  }
  const v = 1 / vInv;
  const delta = v * deltaSum;

  // Step 5: new volatility σ' via iterative solver.
  const a = Math.log(sigma * sigma);
  const f = (x: number): number => {
    const ex = Math.exp(x);
    const num = ex * (delta * delta - phi * phi - v - ex);
    const den = 2 * (phi * phi + v + ex) * (phi * phi + v + ex);
    return num / den - (x - a) / (tau * tau);
  };

  let A = a;
  let B: number;
  const d2 = delta * delta;
  if (d2 > phi * phi + v) {
    B = Math.log(d2 - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * tau) < 0) k += 1;
    B = a - k * tau;
  }
  let fA = f(A);
  let fB = f(B);
  // Illinois algorithm.
  let iter = 0;
  while (Math.abs(B - A) > 1e-6 && iter < 100) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA = fA / 2;
    }
    B = C;
    fB = fC;
    iter += 1;
  }
  const sigmaPrime = Math.exp(A / 2);

  // Step 6: pre-rating-period RD.
  const phiStar = Math.sqrt(phi * phi + sigmaPrime * sigmaPrime);
  // Step 7: new φ', µ'.
  const phiPrime = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muPrime = mu + phiPrime * phiPrime * deltaSum;

  // Step 8: back to Glicko scale.
  return {
    rating: muPrime * GLICKO2_SCALE + DEFAULT_RATING,
    rd: clampRd(phiPrime * GLICKO2_SCALE),
    volatility: sigmaPrime,
  };
}

/** RD is bounded to a sane range (never 0, never larger than the default). */
function clampRd(rd: number): number {
  return Math.max(30, Math.min(DEFAULT_RD, rd));
}

/**
 * A bot of a given target ELO is treated as an opponent at that rating with a
 * low RD (the bot's strength is well-defined by construction), so the player's
 * rating converges toward the ELO of the bots they can beat ~half the time.
 */
export function botAsOpponent(targetElo: number): { opponentRating: number; opponentRd: number } {
  return { opponentRating: targetElo, opponentRd: 50 };
}
