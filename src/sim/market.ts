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
};

export function company(g: GameState, id: string): Company {
  const c = g.companies.find((x) => x.id === id);
  if (!c) throw new Error(`Unbekannte Firma: ${id}`);
  return c;
}

export const marketCap = (c: Company) => c.price * c.shares * 1e6;

/** Ein Tick: jeder Kurs bewegt sich aus Rauschen, Marktstimmung und Rückkehr zum fairen Wert. */
export function stepPrices(g: GameState): void {
  const dt = 1 / TICKS_PER_DAY;
  for (const c of g.companies) {
    const reversion = REVERSION * dt * Math.log(c.fair / c.price);
    const drift = g.sentiment * 0.003 * dt;
    const noise = c.vol * Math.sqrt(dt) * gauss(g);
    c.price = Math.max(0.5, c.price * Math.exp(reversion + drift + noise));
    c.dayTicks.push(c.price);
  }
}

/** Tagesende: Schlusskurs merken, Gewinne wachsen lassen, Stimmung wandern lassen. */
export function closeDay(g: GameState): void {
  for (const c of g.companies) {
    c.closes.push(c.price);
    if (c.closes.length > MAX_CLOSES) c.closes.splice(0, c.closes.length - MAX_CLOSES);
    c.fair *= 1 + c.growth / 250;
    c.open = c.price;
    c.dayTicks = [c.price];
  }
  g.sentiment = clamp(g.sentiment * 0.9 + gauss(g) * 0.15, -1, 1);
}

/** Eine Nachricht verschiebt den fairen Wert und springt zum größten Teil sofort in den Kurs. */
export function applyImpact(c: Company, impact: number): void {
  c.fair *= 1 + impact;
  c.price = Math.max(0.5, c.price * (1 + impact * JUMP_SHARE));
  c.dayTicks.push(c.price);
}

/** Veränderung seit Tagesbeginn */
export function dayChange(c: Company): number {
  return c.open > 0 ? c.price / c.open - 1 : 0;
}
