import { diff } from './difficulty';
import data from '../data/crises.json';
import { addMail, addNews } from './log';
import { clamp, intBetween, pick, rand, weighted } from './rng';
import type { GameState } from './types';

interface CrisisDef {
  id: string;
  name: string;
  weight: number;
  days: number[];
  vol: number;
  sentiment: number;
  drift: Record<string, number>;
  warn: string[];
  start: string;
  end: string;
}

export const CRISES = data as unknown as CrisisDef[];
export const crisisDef = (id: string) => CRISES.find((c) => c.id === id)!;

/** Chance pro Tag, dass sich eine neue Krise oder ein Boom anbahnt */
const CHANCE = 0.012;
const FIRST_DAY = 30;

/** Plant eine Krise. Sie beginnt erst nach einigen Tagen; vorher gibt es Gerüchte. */
export function startCrisis(g: GameState, id?: string): void {
  const def = id ? crisisDef(id) : weighted(g, CRISES);
  const startDay = g.day + intBetween(g, 3, 6);
  const length = intBetween(g, def.days[0], def.days[1]);
  g.crisis = { id: def.id, name: def.name, startDay, endDay: startDay + length, recoverUntil: startDay + 2 * length, announced: false };
  addNews(g, pick(g, def.warn), null, 0);
  // Gute Kontakte warnen vor.
  const friend = g.contacts.filter((c) => c.relationship >= 50).sort((a, b) => b.relationship - a.relationship)[0];
  if (friend && rand(g) < 0.6) {
    addMail(
      g,
      friend.name,
      'Nur so ein Gefühl',
      `${pick(g, def.warn)}\n\nIch glaube, da braut sich etwas zusammen: ${def.name}. Halt die Augen offen.\n\n${friend.name.split(' ')[0]}`,
    );
  }
}

export function dailyCrisis(g: GameState): void {
  const c = g.crisis;
  if (!c) {
    if (g.day >= FIRST_DAY && rand(g) < CHANCE * diff(g).crisis) startCrisis(g);
    return;
  }
  const def = crisisDef(c.id);
  if (g.day < c.startDay) {
    if (rand(g) < 0.5) addNews(g, pick(g, def.warn), null, 0);
    return;
  }
  if (!c.announced) {
    c.announced = true;
    addNews(g, def.start, null, def.sentiment >= 0 ? 1 : -1);
  }
  if (g.day < c.endDay) {
    g.sentiment = clamp(g.sentiment + def.sentiment * 0.5, -1, 1);
    return;
  }
  if (g.day === c.endDay) addNews(g, def.end, null, def.sentiment >= 0 ? 0 : 1);
  if (g.day >= c.recoverUntil) g.crisis = null;
}
