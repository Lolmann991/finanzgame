import { diff } from './difficulty';
import { addRep, ownerCash, power } from './firm';
import { startTrial } from './justice';
import { addMail } from './log';
import { mandateFor } from './mandates';
import { staffWitness } from './staff';
import { clamp } from './rng';
import { equity } from './trading';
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

/** Erhöht oder senkt den Verdacht. Ein Anwalt im Team dämpft jeden Anstieg. */
export function addSuspicion(g: GameState, amount: number): void {
  if (amount > 0) amount *= (1 - 0.3 * Math.min(1, power(g, 'lawyer'))) * diff(g).suspicion;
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
  // Bei 100 wird Anklage erhoben; der Prozess entscheidet über das Ende.
  if (g.suspicion >= 100 && !g.gameOver && !g.trial) startTrial(g);
}

/**
 * Wird eine Nachricht veröffentlicht, prüft die Aufsicht, wer vorher passend gehandelt hat.
 * Je größer der Trade und je öfter man richtig lag, desto stärker steigt der Verdacht.
 */
/** Ohne Tipp oder Mandat zählt ein Trade erst ab dieser Größe … */
export const UNINFORMED_MIN = 50_000;
/** … und ab diesem Anteil am verwalteten Kapital. */
export const UNINFORMED_SHARE = 0.12;

export function checkInsiderTrading(g: GameState, ev: MarketEvent): number {
  if (!ev.companyId) return 0;
  const dir = Math.sign(ev.impact);
  // Wer über ein Mandat eingeweiht war, steht ganz oben auf der Liste.
  const viaMandate = !!mandateFor(g, ev.id);
  let aligned = 0;
  for (const t of g.trades) {
    if (t.companyId !== ev.companyId) continue;
    if (t.day < ev.createdDay) break; // trades sind neueste zuerst
    // Wer am Tag der Mandatsannahme eine Position auflöst, vermeidet einen Konflikt und handelt nicht mit Wissen.
    if (viaMandate && t.day === ev.createdDay) continue;
    if (Math.sign(t.qty) === dir) aligned += Math.abs(t.qty * t.price) * (t.option ? 1.5 : 1);
  }
  if (aligned < 10000) return 0;
  const hadTip = g.tips.some((t) => t.eventId === ev.id);
  // Ohne erkennbare Quelle fallen nur große, gezielte Wetten auf, keine breit gestreuten Käufe.
  if (!hadTip && !viaMandate && aligned < Math.max(UNINFORMED_MIN, equity(g) * UNINFORMED_SHARE)) return 0;
  const recentHits = g.hits.filter((h) => g.day - h.day <= 20).length;
  const base = 3 + 10 * Math.log10(aligned / 10000);
  const amount = Math.min(45, base * (viaMandate ? 2.2 : hadTip ? 1.6 : 0.5) + recentHits * 4);
  const reason = viaMandate ? `Handel trotz eigenem Mandat vor „${ev.headline}“` : `Trades vor der Meldung „${ev.headline}“`;
  g.hits.unshift({ day: g.day, companyId: ev.companyId, amount, reason });
  if (hadTip || viaMandate) {
    staffWitness(g, viaMandate ? 2 : 1);
    addRep(g, 0, 2);
  }
  if (g.hits.length > 50) g.hits.length = 50;
  addSuspicion(g, amount);
  return amount;
}

export function decaySuspicion(g: GameState): void {
  if (g.trial) return;
  // Eine eigene Compliance-Abteilung räumt schneller auf.
  g.suspicion = Math.max(0, g.suspicion - (DAILY_DECAY + 0.6 * Math.min(1, power(g, 'compliance'))) * diff(g).decay);
  g.suspicionLevel = levelOf(g.suspicion);
}

/** Externe Anwälte werden günstiger, wenn ein eigener Anwalt vorarbeitet. */
export const lawyerCost = (g: GameState) => Math.round(LAWYER_COST * (1 - 0.4 * Math.min(1, power(g, 'lawyer'))));

export function hireLawyer(g: GameState): { ok: boolean; msg: string } {
  if (g.day < g.lawyerReadyDay) return { ok: false, msg: `Die Anwälte sind erst wieder ab Tag ${g.lawyerReadyDay + 1} verfügbar.` };
  const cost = lawyerCost(g);
  if (g.cash < cost) return { ok: false, msg: 'Nicht genug Geld für die Anwälte.' };
  ownerCash(g, -cost);
  g.lawyerReadyDay = g.day + LAWYER_COOLDOWN;
  g.suspicion = Math.max(0, g.suspicion - LAWYER_RELIEF);
  g.suspicionLevel = levelOf(g.suspicion);
  return { ok: true, msg: 'Die Anwälte haben Unterlagen geordnet und Fragen der Aufsicht beantwortet. Der Verdacht sinkt.' };
}
