import crises from '../data/crises.json';
import { TICKS_PER_DAY } from './calendar';
import { clamp, gauss } from './rng';
import type { Company, GameState, Sector } from './types';

/** Wie schnell der Kurs zum fairen Wert zurückkehrt, pro Tag */
const REVERSION = 0.15;
/** Anteil einer Nachricht, der sofort im Kurs landet; der Rest kommt über die Rückkehr zum fairen Wert */
const JUMP_SHARE = 0.7;
const MAX_CLOSES = 260;

/** Wie stark eine Branche auf Zinsentscheidungen reagiert */
export const RATE_SENSITIVITY: Record<Sector, number> = {
  tech: 1.5,
  bau: 1.3,
  handel: 1,
  logistik: 0.9,
  energie: 0.6,
  pharma: 0.5,
  anleihen: 0,
  rohstoffe: 0,
  devisen: 0,
  krypto: 0,
};

export const assetOf = (c: Company) => c.asset ?? 'aktie';
export const isStock = (c: Company) => assetOf(c) === 'aktie';
/** Nur Aktien: Ziel von Ereignissen, Tipps, Mandaten */
export const stocks = (g: GameState) => g.companies.filter(isStock);
export const rateBeta = (c: Company) => c.rateBeta ?? RATE_SENSITIVITY[c.sector];

/** Krisen und Booms verschieben Werte je Branche oder Wertpapier. */
export interface Regime {
  drift: Record<string, number>;
  vol: number;
}
const REGIMES = new Map((crises as unknown as (Regime & { id: string })[]).map((c) => [c.id, c]));

/** Nach einer Krise holen die Kurse einen Teil wieder auf, nach einem Boom geben sie etwas ab. */
const RECOVERY_SHARE = 0.6;
const RECOVERIES = new Map(
  [...REGIMES].map(([id, r]) => [id, { vol: 1.1, drift: Object.fromEntries(Object.entries(r.drift).map(([k, v]) => [k, -v * RECOVERY_SHARE])) }]),
);

/** Die gerade wirksame Krise oder Erholung, falls es eine gibt */
export function regime(g: GameState): Regime | null {
  const c = g.crisis;
  if (!c || g.day < c.startDay) return null;
  if (g.day < c.endDay) return REGIMES.get(c.id) ?? null;
  if (g.day < c.recoverUntil) return RECOVERIES.get(c.id) ?? null;
  return null;
}

export function company(g: GameState, id: string): Company {
  const c = g.companies.find((x) => x.id === id);
  if (!c) throw new Error(`Unbekannte Firma: ${id}`);
  return c;
}

export const marketCap = (c: Company) => c.price * c.shares * 1e6;

/** Ein Tick: jeder Kurs bewegt sich aus Rauschen, Marktstimmung und Rückkehr zum fairen Wert. */
export function stepPrices(g: GameState, only: Company[] = g.companies): void {
  const dt = 1 / TICKS_PER_DAY;
  const volMult = regime(g)?.vol ?? 1;
  for (const c of only) {
    const reversion = REVERSION * dt * Math.log(c.fair / c.price);
    const drift = g.sentiment * 0.003 * dt * (c.sentBeta ?? 1);
    const noise = c.vol * volMult * Math.sqrt(dt) * gauss(g);
    c.price = Math.max(c.asset ? 0.01 : 0.5, c.price * Math.exp(reversion + drift + noise));
    c.dayTicks.push(c.price);
  }
}

/** Tagesende: Schlusskurs merken, Gewinne wachsen lassen, Stimmung wandern lassen. */
export function closeDay(g: GameState, only: Company[] | null = null): void {
  const r = only ? null : regime(g);
  for (const c of only ?? g.companies) {
    c.closes.push(c.price);
    if (c.closes.length > MAX_CLOSES) c.closes.splice(0, c.closes.length - MAX_CLOSES);
    c.fair *= 1 + c.growth / 250;
    // Rohstoffe, Anleihen und Devisen haben keinen Gewinn: ihr fairer Wert wandert zufällig.
    // Sie pendeln langfristig um ihren Normalwert.
    if (c.asset === 'krypto') c.fair *= Math.exp(gauss(g) * c.vol * 0.7 + 0.0015 * Math.log((c.eps * c.pe) / c.fair));
    else if (c.asset) c.fair *= Math.exp(gauss(g) * c.vol * 0.4 + 0.004 * Math.log((c.eps * c.pe) / c.fair));
    // Krise oder Boom: tägliche Verschiebung nach Wertpapier oder Branche
    if (r) c.fair *= 1 + (r.drift[c.id] ?? r.drift[c.sector] ?? (isStock(c) ? (r.drift.aktien ?? 0) : 0));
    c.open = c.price;
    c.dayTicks = [c.price];
  }
  if (!only) g.sentiment = clamp(g.sentiment * 0.9 + gauss(g) * 0.15, -1, 1);
}

/** Eine Nachricht verschiebt den fairen Wert und springt zum größten Teil sofort in den Kurs. */
export function applyImpact(c: Company, impact: number): void {
  c.fair *= 1 + impact;
  c.price = Math.max(c.asset ? 0.01 : 0.5, c.price * (1 + impact * JUMP_SHARE));
  c.dayTicks.push(c.price);
}

/** Veränderung seit Tagesbeginn */
export function dayChange(c: Company): number {
  return c.open > 0 ? c.price / c.open - 1 : 0;
}
