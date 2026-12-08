import { power } from './firm';
import { addMail } from './log';
import { company, isStock } from './market';
import { newId } from './rng';
import { TICKS_PER_DAY } from './calendar';
import type { Company, GameState, OptionPos, OptionType } from './types';

// Optionen auf Aktien: Recht, 100 Aktien zum Basispreis zu kaufen (Call) oder zu verkaufen (Put).
// Nur Kauf von Optionen, kein Stillhalten. Bewertung nach Black-Scholes, Abrechnung in bar.
// Mit wenig Geld viel bewegen: genau deshalb schaut die Aufsicht bei Optionen vor Meldungen besonders hin.

export const CONTRACT = 100;
export const RATE = 0.04;
/** Abschlag beim Verkauf vor Fälligkeit */
export const SPREAD = 0.04;
export const EXPIRIES = [10, 30, 60];
export const STRIKE_STEPS = [0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15];
export const MIN_STAGE = 1;

export const optionsUnlocked = (g: GameState) => g.firm.stage >= MIN_STAGE;

/** Standardnormalverteilung, Näherung nach Abramowitz und Stegun */
export function normCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

/** Jahresvola aus der typischen Tagesschwankung */
export const sigma = (c: Company) => Math.max(0.05, c.vol * Math.sqrt(250));

/** Black-Scholes-Preis je Aktie. t in Jahren. */
export function blackScholes(type: OptionType, s: number, k: number, t: number, vol: number, r = RATE): number {
  if (t <= 0) return Math.max(0, type === 'call' ? s - k : k - s);
  const sq = vol * Math.sqrt(t);
  const d1 = (Math.log(s / k) + (r + (vol * vol) / 2) * t) / sq;
  const d2 = d1 - sq;
  if (type === 'call') return s * normCdf(d1) - k * Math.exp(-r * t) * normCdf(d2);
  return k * Math.exp(-r * t) * normCdf(-d2) - s * normCdf(-d1);
}

/** Restlaufzeit in Jahren */
export function yearsLeft(g: GameState, expiry: number): number {
  return Math.max(0, (expiry - g.day + 1 - g.tick / TICKS_PER_DAY) / 250);
}

export function optionPrice(g: GameState, companyId: string, type: OptionType, strike: number, expiry: number): number {
  const c = company(g, companyId);
  return blackScholes(type, c.price, strike, yearsLeft(g, expiry), sigma(c));
}

/** Basispreise rund um den aktuellen Kurs */
export function strikes(c: Company): number[] {
  const step = c.price < 20 ? 1 : c.price < 60 ? 2.5 : c.price < 150 ? 5 : 10;
  return [...new Set(STRIKE_STEPS.map((f) => Math.max(step, Math.round((c.price * f) / step) * step)))];
}

/** Wert aller Optionen zum Verkaufskurs */
export function optionsValue(g: GameState): number {
  return (g.options ?? []).reduce((s, o) => s + optionPrice(g, o.companyId, o.type, o.strike, o.expiry) * o.contracts * CONTRACT, 0);
}

const fee = (g: GameState, contracts: number) => Math.max(10, contracts * 1.5) * (1 - 0.3 * Math.min(1, power(g, 'trader')));

export function buyOption(g: GameState, companyId: string, type: OptionType, strike: number, days: number, contracts: number): { ok: boolean; msg: string } {
  contracts = Math.trunc(contracts);
  if (!optionsUnlocked(g)) return { ok: false, msg: 'Optionen handelt erst eine Kanzlei mit Derivatelizenz.' };
  if (contracts <= 0) return { ok: false, msg: 'Mindestens ein Kontrakt.' };
  const c = company(g, companyId);
  if (!isStock(c)) return { ok: false, msg: 'Optionen gibt es nur auf Aktien.' };
  const expiry = g.day + days - 1;
  const premium = optionPrice(g, companyId, type, strike, expiry) * (1 + SPREAD / 2);
  const cost = premium * contracts * CONTRACT + fee(g, contracts);
  if (premium < 0.01) return { ok: false, msg: 'Diese Option ist praktisch wertlos.' };
  if (cost > g.cash) return { ok: false, msg: `Dafür fehlt das Bargeld: ${Math.round(cost).toLocaleString('de-DE')} $.` };
  g.cash -= cost;
  const same = g.options.find((o) => o.companyId === companyId && o.type === type && o.strike === strike && o.expiry === expiry);
  if (same) {
    same.avg = (same.avg * same.contracts + premium * contracts) / (same.contracts + contracts);
    same.contracts += contracts;
  } else {
    g.options.push({ id: newId(g, 'op'), companyId, type, strike, expiry, contracts, avg: premium });
  }
  // Für die Aufsicht zählt die Aktienmenge dahinter, in Richtung der Wette.
  g.trades.unshift({ day: g.day, tick: g.tick, companyId, qty: (type === 'call' ? 1 : -1) * contracts * CONTRACT, price: c.price, reason: `${type === 'call' ? 'Call' : 'Put'} ${strike}`, option: true });
  return { ok: true, msg: `${contracts} ${type === 'call' ? 'Call' : 'Put'}${contracts > 1 ? 's' : ''} auf ${c.ticker} zu ${strike.toLocaleString('de-DE')} $ für ${Math.round(cost).toLocaleString('de-DE')} $ gekauft.` };
}

export function sellOption(g: GameState, id: string, contracts?: number): { ok: boolean; msg: string } {
  const o = g.options.find((x) => x.id === id);
  if (!o) return { ok: false, msg: 'Die Option gibt es nicht mehr.' };
  const n = Math.min(o.contracts, Math.trunc(contracts ?? o.contracts));
  if (n <= 0) return { ok: false, msg: 'Mindestens ein Kontrakt.' };
  const bid = optionPrice(g, o.companyId, o.type, o.strike, o.expiry) * (1 - SPREAD / 2);
  const proceeds = bid * n * CONTRACT - fee(g, n);
  g.cash += proceeds;
  o.contracts -= n;
  if (o.contracts <= 0) g.options = g.options.filter((x) => x.id !== id);
  return { ok: true, msg: `Verkauft für ${Math.round(proceeds).toLocaleString('de-DE')} $.` };
}

/** Am Tagesende: Fällige Optionen werden in bar abgerechnet. */
export function settleOptions(g: GameState): string[] {
  const msgs: string[] = [];
  for (const o of [...g.options]) {
    if (o.expiry > g.day) continue;
    const c = company(g, o.companyId);
    const intrinsic = Math.max(0, o.type === 'call' ? c.price - o.strike : o.strike - c.price);
    const pay = intrinsic * o.contracts * CONTRACT;
    g.cash += pay;
    g.options = g.options.filter((x) => x.id !== o.id);
    const label = `${o.contracts} ${o.type === 'call' ? 'Call' : 'Put'} ${c.ticker} ${o.strike.toLocaleString('de-DE')} $`;
    const line = pay > 0 ? `${label}: ausgezahlt ${Math.round(pay).toLocaleString('de-DE')} $ (bezahlt ${Math.round(o.avg * o.contracts * CONTRACT).toLocaleString('de-DE')} $).` : `${label}: wertlos verfallen.`;
    msgs.push(line);
  }
  if (msgs.length) addMail(g, 'Clearingstelle', 'Optionen fällig', msgs.join('\n\n'));
  return msgs;
}

export function expiryLabel(g: GameState, o: OptionPos): string {
  const left = o.expiry - g.day + 1;
  return left <= 1 ? 'heute' : `${left} Tage`;
}
