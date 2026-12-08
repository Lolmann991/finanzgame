import { TICKS_PER_DAY } from './calendar';
import { dailyBusiness } from './business';
import { appointmentsPerDay } from './contacts';
import { dailyEvents, expireTips, publishDue } from './events';
import { addNews } from './log';
import { closeDay, stepPrices } from './market';
import { decaySuspicion } from './suspicion';
import { checkSolvency } from './firm';
import { settleOptions } from './options';
import { checkMargin, checkOrders, dailyCosts } from './trading';
import type { GameState } from './types';

export interface TickResult {
  dayEnded: boolean;
  messages: string[];
}

/** Ein Spieltick. Am Ende des Tages laufen Kosten, Verdachtsabbau und neue Ereignisse. */
export function advance(g: GameState): TickResult {
  const result: TickResult = { dayEnded: false, messages: [] };
  if (g.gameOver) return result;

  stepPrices(g);
  publishDue(g);
  result.messages.push(...checkOrders(g));
  if (checkMargin(g)) result.messages.push('Margin Call: Alle Positionen wurden geschlossen.');

  g.tick += 1;
  if (g.tick >= TICKS_PER_DAY) {
    closeDay(g);
    dailyCosts(g);
    settleOptions(g);
    dailyBusiness(g);
    checkSolvency(g);
    decaySuspicion(g);
    g.day += 1;
    g.tick = 0;
    g.appointmentsLeft = appointmentsPerDay(g);
    dailyEvents(g);
    expireTips(g);
    if (g.day % 5 === 0) addNews(g, 'Neue Handelswoche an der Wall Street.', null, 0);
    result.dayEnded = true;
  }
  return result;
}

/** Spult ganze Tage vor, ohne Oberfläche. Für Tests und Balancing-Läufe. */
export function runDays(g: GameState, days: number): void {
  const end = g.day + days;
  while (g.day < end && !g.gameOver) advance(g);
}
