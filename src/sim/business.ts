import { STAGES, addRep, nav, nextStageRequirements, power } from './firm';
import { dailyInvestors } from './investors';
import { addMail, addNews } from './log';
import { dailyMandates } from './mandates';
import { rand } from './rng';
import { stocks } from './market';
import { dailyStaff } from './staff';
import { dailyReputation } from './firm';
import { growthMail } from './tutorial';
import { dailyCrisis } from './crises';
import { dailyIncidents } from './incidents';
import { dailyTrial } from './justice';
import { dailyRivals } from './rivals';
import { dailyVentures } from './turnaround';
import { dailyCareer } from './career';
import { dailyLife } from './life';
import { dailyMedia } from './media';
import { dailyOffshore } from './offshore';
import type { GameState } from './types';

/** Alles, was die Kanzlei am Ende eines Handelstages erledigt. */
export function dailyBusiness(g: GameState): void {
  if (g.day === 4) growthMail(g);
  dailyStaff(g);
  dailyMandates(g);
  dailyInvestors(g);
  dailyReputation(g);
  dailyCrisis(g);
  dailyIncidents(g);
  dailyRivals(g);
  dailyVentures(g);
  dailyTrial(g);
  dailyMedia(g);
  dailyOffshore(g);
  dailyLife(g);
  dailyCareer(g);
  if (g.day % 5 === 0) analystMemo(g);
  if (g.day % 20 === 0) monthlyPerformance(g);
  stageReady(g);
}

/** Analysten schicken einmal pro Woche eine Empfehlung: die größte Lücke zwischen Kurs und fairem Wert. */
function analystMemo(g: GameState): void {
  const p = power(g, 'analyst');
  if (p <= 0) return;
  const noise = 0.15 * (1 - Math.min(1, p));
  const ranked = stocks(g)
    .map((c) => ({ c, gap: (c.fair * (1 + (rand(g) - 0.5) * noise)) / c.price - 1 }))
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  const best = ranked[0];
  if (Math.abs(best.gap) < 0.04) return;
  const analyst = g.staff.filter((e) => e.role === 'analyst').sort((a, b) => b.skill - a.skill)[0];
  const up = best.gap > 0;
  addMail(
    g,
    analyst.name,
    `Wochenempfehlung: ${up ? 'Kaufen' : 'Verkaufen'} ${best.c.ticker}`,
    `Nach meiner Rechnung ist ${best.c.name} ${up ? 'unterbewertet' : 'überbewertet'}, um etwa ${Math.round(Math.abs(best.gap) * 100)} %. ` +
      `Kurs ${best.c.price.toFixed(2)} $, fairer Wert grob ${(best.c.price * (1 + best.gap)).toFixed(2)} $.\n\n` +
      'Das ist saubere Analyse, kein Insiderwissen. Die Aufsicht hat damit kein Problem.',
  );
}

/** Ein starker Monat spricht sich herum, ein schwacher auch. */
function monthlyPerformance(g: GameState): void {
  const n = nav(g);
  const change = n / g.fund.mark - 1;
  g.fund.mark = n;
  if (change > 0.04) {
    addRep(g, Math.min(4, change * 40));
    addNews(g, `Gerüchte über starke Zahlen bei ${g.firm.name}: ${Math.round(change * 100)} % in einem Monat.`, null, 1);
  } else if (change < -0.08) {
    addRep(g, Math.max(-4, change * 30));
    addNews(g, `${g.firm.name} mit schwachem Monat: ${Math.round(change * 100)} %.`, null, -1);
  }
}

function stageReady(g: GameState): void {
  const req = nextStageRequirements(g);
  if (!req || g.firm.notified > g.firm.stage) return;
  if (req.every((r) => r.ok)) {
    g.firm.notified = g.firm.stage + 1;
    const next = STAGES[g.firm.stage + 1];
    addMail(g, 'Maklerbüro Hudson & Lowe', `Bereit für den nächsten Schritt: ${next.name}`, `Wir hätten da etwas für Sie: ${next.office}.\n\nAlle Voraussetzungen sind erfüllt. Den Umzug startest du im Fenster Kanzlei.`);
  }
}
