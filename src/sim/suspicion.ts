import { addMail } from './log';
import { clamp } from './rng';
import type { GameState, MarketEvent } from './types';

export const LEVELS = [
  { name: 'Unauffällig', from: 0, text: 'Niemand interessiert sich für die Kanzlei.' },
  { name: 'Beobachtet', from: 25, text: 'Die Finanzaufsicht prüft Handelsdaten, Journalisten stellen Fragen.' },
  { name: 'Vorermittlung', from: 50, text: 'Auskunftsersuchen: Unterlagen müssen vorgelegt werden.' },
  { name: 'Ermittlung', from: 75, text: 'Durchsuchungen und Verhöre drohen. Bei 100 folgt die Anklage.' },
] as const;

/** Abbau pro Tag ohne neue Auffälligkeiten */
const DAILY_DECAY = 0.5;
/** Anwalt: kostet, senkt den Verdacht, braucht dann Pause */
export const LAWYER_COST = 40000;
export const LAWYER_RELIEF = 10;
export const LAWYER_COOLDOWN = 10;

export function levelOf(s: number): number {
  let lvl = 0;
  LEVELS.forEach((l, i) => {
    if (s >= l.from) lvl = i;
  });
  return lvl;
}

export function addSuspicion(g: GameState, amount: number): void {
  g.suspicion = clamp(g.suspicion + amount, 0, 100);
  updateLevel(g);
}

function updateLevel(g: GameState): void {
  const lvl = levelOf(g.suspicion);
  if (lvl > g.suspicionLevel) {
    const L = LEVELS[lvl];
    addMail(
      g,
      lvl >= 2 ? 'Finanzaufsicht, Abteilung Marktüberwachung' : 'Rechtsabteilung (intern)',
      `Verdachtsstufe: ${L.name}`,
      lvl === 1
        ? 'Uns ist aufgefallen, dass sich ein Journalist nach unseren Geschäften erkundigt. Die Finanzaufsicht schaut sich offenbar unsere Handelsdaten an. Vorsicht bei auffälligen Trades kurz vor Nachrichten.'
        : lvl === 2
          ? 'Sehr geehrte Damen und Herren,\n\nim Rahmen einer Marktüberwachung bitten wir um Vorlage sämtlicher Handelsaufzeichnungen der letzten 90 Tage. Wir behalten uns weitere Schritte vor.'
          : 'Gegen Ihre Kanzlei wird förmlich ermittelt. Es besteht der Verdacht des Insiderhandels. Erreicht der Verdacht seinen Höchstwert, wird Anklage erhoben.',
    );
  }
  g.suspicionLevel = lvl;
  if (g.suspicion >= 100 && !g.gameOver) g.gameOver = { reason: 'anklage', day: g.day };
}

/**
 * Wird eine Nachricht veröffentlicht, prüft die Aufsicht, wer vorher passend gehandelt hat.
 * Je größer der Trade und je öfter man richtig lag, desto stärker steigt der Verdacht.
 */
export function checkInsiderTrading(g: GameState, ev: MarketEvent): number {
  if (!ev.companyId) return 0;
  const dir = Math.sign(ev.impact);
  let aligned = 0;
  for (const t of g.trades) {
    if (t.companyId !== ev.companyId) continue;
    if (t.day < ev.createdDay) break; // trades sind neueste zuerst
    if (Math.sign(t.qty) === dir) aligned += Math.abs(t.qty * t.price);
  }
  if (aligned < 10000) return 0;
  const hadTip = g.tips.some((t) => t.eventId === ev.id);
  const recentHits = g.hits.filter((h) => g.day - h.day <= 20).length;
  const base = 3 + 10 * Math.log10(aligned / 10000);
  const amount = Math.min(40, base * (hadTip ? 1.6 : 0.7) + recentHits * 4);
  g.hits.unshift({ day: g.day, companyId: ev.companyId, amount, reason: `Trades vor der Meldung „${ev.headline}“` });
  if (g.hits.length > 50) g.hits.length = 50;
  addSuspicion(g, amount);
  return amount;
}

export function decaySuspicion(g: GameState): void {
  g.suspicion = Math.max(0, g.suspicion - DAILY_DECAY);
  g.suspicionLevel = levelOf(g.suspicion);
}

export function hireLawyer(g: GameState): { ok: boolean; msg: string } {
  if (g.day < g.lawyerReadyDay) return { ok: false, msg: `Die Anwälte sind erst wieder ab Tag ${g.lawyerReadyDay + 1} verfügbar.` };
  if (g.cash < LAWYER_COST) return { ok: false, msg: 'Nicht genug Geld für die Anwälte.' };
  g.cash -= LAWYER_COST;
  g.lawyerReadyDay = g.day + LAWYER_COOLDOWN;
  g.suspicion = Math.max(0, g.suspicion - LAWYER_RELIEF);
  g.suspicionLevel = levelOf(g.suspicion);
  return { ok: true, msg: 'Die Anwälte haben Unterlagen geordnet und Fragen der Aufsicht beantwortet. Der Verdacht sinkt.' };
}
