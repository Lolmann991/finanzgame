import { diff } from './difficulty';
import { ownerCash, power, stage } from './firm';
import { mediaCost, mediaValue } from './media';
import { optionsValue } from './options';
import { addMail } from './log';
import { company, marketCap } from './market';
import { newId } from './rng';
import type { GameState, Order, OrderLabel } from './types';

/** Höchster Hebel: Gesamtposition darf das Zweifache des Eigenkapitals erreichen */
export const MAX_LEVERAGE = 2;
/** Fällt das Eigenkapital unter diesen Anteil der Gesamtposition, kommt der Margin Call */
export const MAINTENANCE = 0.3;
/** Gebühr je Order: 0,05 %, mindestens 10 $ */
const FEE_RATE = 0.0005;
const MIN_FEE = 10;
/** Kurswirkung eigener Orders: Anteil am Börsenwert mal diesem Faktor */
const IMPACT_FACTOR = 8;
const MAX_TRADES = 500;

export interface Result {
  ok: boolean;
  msg: string;
}

export function positionValue(g: GameState): number {
  let v = 0;
  for (const [id, p] of Object.entries(g.positions)) v += p.qty * company(g, id).price;
  return v;
}

/** Summe aller Positionen, Leerverkäufe positiv gezählt */
export function grossExposure(g: GameState): number {
  let v = 0;
  for (const [id, p] of Object.entries(g.positions)) v += Math.abs(p.qty * company(g, id).price);
  return v;
}

/** Wert der eigenen Firmenbeteiligungen */
export const holdingsValue = (g: GameState) => g.ventures.reduce((s, v) => (v.status === 'gekauft' ? s + v.value : s), 0) + mediaValue(g);

/** Eigenkapital: Bargeld, Wertpapiere und Beteiligungen */
export const equity = (g: GameState) => g.cash + positionValue(g) + holdingsValue(g) + optionsValue(g);

export function buyingPower(g: GameState): number {
  return Math.max(0, equity(g) * MAX_LEVERAGE - grossExposure(g));
}

/** Gebühr einer Order; ein Trader im Team verhandelt bessere Konditionen. */
export function fee(notional: number, g?: GameState): number {
  const discount = g ? 1 - 0.35 * Math.min(1, power(g, 'trader')) : 1;
  return Math.max(MIN_FEE, Math.abs(notional) * FEE_RATE * discount);
}

/**
 * Führt eine Order sofort zum Marktpreis aus. qty > 0 kauft, qty < 0 verkauft.
 * Verkauf ohne Bestand ist ein Leerverkauf. Große Orders bewegen den Kurs.
 */
export function execute(g: GameState, companyId: string, qty: number, reason = 'Market'): Result {
  qty = Math.trunc(qty);
  if (qty === 0) return { ok: false, msg: 'Die Menge muss größer als null sein.' };
  if (g.gameOver) return { ok: false, msg: 'Das Spiel ist vorbei.' };
  const c = company(g, companyId);
  const pos = g.positions[companyId] ?? { qty: 0, avg: 0 };
  const sign = Math.sign(qty);

  // Ein Trader stückelt große Orders geschickt und bewegt den Kurs weniger.
  const skill = 1 - 0.3 * Math.min(1, power(g, 'trader'));
  const impact = Math.min(0.05, ((Math.abs(qty) * c.price) / marketCap(c)) * IMPACT_FACTOR * skill);
  const execPrice = c.price * (1 + sign * impact);
  const notional = qty * execPrice;

  // Nur der Teil, der die Position vergrößert, braucht Kaufkraft.
  const newQty = pos.qty + qty;
  const growth = Math.max(0, Math.abs(newQty) - Math.abs(pos.qty)) * execPrice;
  if (growth > 0 && growth > buyingPower(g) + 1e-6) {
    return { ok: false, msg: `Nicht genug Kaufkraft. Verfügbar: ${Math.floor(buyingPower(g)).toLocaleString('de-DE')} $.` };
  }

  g.cash -= notional + fee(notional, g);
  if (newQty === 0) {
    delete g.positions[companyId];
  } else if (pos.qty === 0 || Math.sign(newQty) !== Math.sign(pos.qty)) {
    g.positions[companyId] = { qty: newQty, avg: execPrice };
  } else if (Math.abs(newQty) > Math.abs(pos.qty)) {
    g.positions[companyId] = { qty: newQty, avg: (pos.avg * pos.qty + execPrice * qty) / newQty };
  } else {
    g.positions[companyId] = { qty: newQty, avg: pos.avg };
  }

  // Die eigene Order schiebt den Kurs dauerhaft ein Stück in ihre Richtung.
  c.price *= 1 + sign * impact * 0.5;

  g.trades.unshift({ day: g.day, tick: g.tick, companyId, qty, price: execPrice, reason });
  if (g.trades.length > MAX_TRADES) g.trades.length = MAX_TRADES;

  const verb = qty > 0 ? (pos.qty < 0 ? 'Eingedeckt' : 'Gekauft') : pos.qty > 0 ? 'Verkauft' : 'Leerverkauft';
  return { ok: true, msg: `${verb}: ${Math.abs(qty).toLocaleString('de-DE')} ${c.ticker} zu ${execPrice.toFixed(2)} $` };
}

export function placeOrder(
  g: GameState,
  companyId: string,
  side: 'buy' | 'sell',
  qty: number,
  label: OrderLabel,
  price: number,
): Result {
  qty = Math.trunc(qty);
  if (qty <= 0) return { ok: false, msg: 'Die Menge muss größer als null sein.' };
  if (!(price > 0)) return { ok: false, msg: 'Bitte einen gültigen Preis angeben.' };
  const kind: Order['kind'] = label === 'Stop-Loss' ? 'stop' : 'limit';
  g.orders.push({ id: newId(g, 'o'), companyId, side, qty, kind, label, price, createdDay: g.day });
  return { ok: true, msg: `${label}-Order gesetzt: ${side === 'buy' ? 'Kauf' : 'Verkauf'} bei ${price.toFixed(2)} $` };
}

export function cancelOrder(g: GameState, orderId: string): void {
  g.orders = g.orders.filter((o) => o.id !== orderId);
}

function triggered(o: Order, price: number): boolean {
  if (o.kind === 'limit') return o.side === 'buy' ? price <= o.price : price >= o.price;
  return o.side === 'sell' ? price <= o.price : price >= o.price;
}

/** Prüft jeden Tick die offenen Orders. Ausgelöste Orders werden zum Marktpreis ausgeführt. */
export function checkOrders(g: GameState): string[] {
  const messages: string[] = [];
  const remaining: Order[] = [];
  for (const o of g.orders) {
    const c = company(g, o.companyId);
    if (!triggered(o, c.price)) {
      remaining.push(o);
      continue;
    }
    // Stop-Loss und Take-Profit schließen nur die vorhandene Position.
    let qty = o.side === 'buy' ? o.qty : -o.qty;
    if (o.label !== 'Limit') {
      const held = g.positions[o.companyId]?.qty ?? 0;
      if (held === 0 || Math.sign(held) === Math.sign(qty)) continue;
      qty = Math.sign(qty) * Math.min(Math.abs(qty), Math.abs(held));
    }
    const r = execute(g, o.companyId, qty, o.label);
    messages.push(r.ok ? `${o.label} ausgelöst. ${r.msg}` : `${o.label} für ${c.ticker} nicht ausführbar: ${r.msg}`);
  }
  g.orders = remaining;
  return messages;
}

/** Margin Call: Ist zu wenig Eigenkapital da, werden alle Positionen zwangsweise geschlossen. */
export function checkMargin(g: GameState): boolean {
  const gross = grossExposure(g);
  if (gross === 0 || equity(g) >= gross * MAINTENANCE) return false;
  for (const [id, p] of Object.entries(g.positions)) execute(g, id, -p.qty, 'Margin Call');
  g.orders = [];
  addMail(
    g,
    'First Harbor Bank, Kreditabteilung',
    'Margin Call: Positionen geschlossen',
    'Ihr Eigenkapital ist unter die vereinbarte Mindestdeckung gefallen. Wir haben alle offenen Positionen zum Marktpreis geschlossen und offene Orders gestrichen.\n\nBitte prüfen Sie Ihr Risiko, bevor Sie erneut mit Hebel handeln.',
  );
  if (equity(g) <= 0) g.gameOver = { reason: 'bankrott', day: g.day };
  return true;
}

/** Tageskosten: Büromiete je nach Kanzleistufe, Zinsen auf geliehenes Geld, Leihgebühr für Leerverkäufe. */
export function dailyCosts(g: GameState): number {
  // Miete und Medien zahlt der Chef, Zinsen und Leihgebühren der Fonds.
  const business = stage(g).rent * diff(g).rent + mediaCost(g);
  ownerCash(g, -business);
  let cost = 0;
  if (g.cash < 0) cost += -g.cash * 0.0003;
  for (const [id, p] of Object.entries(g.positions)) {
    const c = company(g, id);
    if (p.qty < 0 && !c.coupon) cost += -p.qty * c.price * 0.0002;
    // Anleihen zahlen Kupon; wer sie leerverkauft, muss ihn zahlen.
    if (c.coupon) cost -= (p.qty * c.price * c.coupon) / 250;
  }
  g.cash -= cost;
  return cost + business;
}
