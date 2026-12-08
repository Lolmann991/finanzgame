import { addMail, addNews } from './log';
import { clamp } from './rng';
import { equity } from './trading';
import type { GameState, Role } from './types';

/** Die Stufen der Kanzlei. Aufsteigen kostet einen Umzug und braucht Kapital, Ruf und Personal. */
export const STAGES = [
  { name: 'Boutique', office: 'Zwei Räume in der Pearl Street', rent: 500, staffCap: 2, equity: 0, rep: 0, staff: 0, move: 0 },
  { name: 'Kanzlei', office: 'Eine Etage in der Water Street', rent: 2000, staffCap: 4, equity: 1_500_000, rep: 25, staff: 2, move: 50_000 },
  { name: 'Investmenthaus', office: 'Drei Etagen am Broadway', rent: 10_000, staffCap: 7, equity: 8_000_000, rep: 45, staff: 4, move: 250_000 },
  { name: 'Konzern', office: 'Ein Turm in Midtown', rent: 35_000, staffCap: 11, equity: 40_000_000, rep: 65, staff: 7, move: 1_000_000 },
  { name: 'Imperium', office: 'Ein eigener Wolkenkratzer an der Park Avenue', rent: 100_000, staffCap: 16, equity: 200_000_000, rep: 80, staff: 10, move: 5_000_000 },
] as const;

export const ROLE_LABEL: Record<Role, string> = {
  trader: 'Trader',
  analyst: 'Analyst',
  networker: 'Netzwerker',
  restructurer: 'Sanierer',
  lawyer: 'Anwalt',
  compliance: 'Compliance',
};

export const ROLE_EFFECT: Record<Role, string> = {
  trader: 'Senkt Gebühren und Kurswirkung deiner Orders.',
  analyst: 'Bilanzanalysen werden günstiger und genauer, dazu wöchentliche Empfehlungen. Nötig für Gutachten.',
  networker: 'Mehr Termine pro Tag, Treffen wirken stärker.',
  restructurer: 'Nötig für Sanierungsmandate und entscheidet über deren Erfolg.',
  lawyer: 'Dämpft jeden Anstieg des Verdachts und macht externe Anwälte günstiger.',
  compliance: 'Baut Verdacht schneller ab und stärkt den Ruf, mag aber keine krummen Geschäfte.',
};

/**
 * Wie stark eine Rolle besetzt ist: Summe der Fähigkeiten, mit abnehmendem Nutzen.
 * Ein guter Mitarbeiter bringt etwa 0,7, zwei gute etwa 1,1; nie mehr als 1,5.
 */
export function power(g: GameState, role: Role): number {
  const skills = g.staff
    .filter((e) => e.role === role)
    .map((e) => (e.skill / 100) * (0.6 + 0.4 * (e.loyalty / 100)))
    .sort((a, b) => b - a);
  let p = 0;
  skills.forEach((s, i) => (p += s * Math.pow(0.6, i)));
  return Math.min(1.5, p);
}

export const hasRole = (g: GameState, role: Role) => g.staff.some((e) => e.role === role);

export function stage(g: GameState) {
  return STAGES[g.firm.stage];
}

// ---------- Fonds: Anteile von Spieler und Investoren ----------

/** Wert eines Fondsanteils. Beim Start ist ein Anteil 1 $ wert. */
export function nav(g: GameState): number {
  return g.fund.units > 0 ? equity(g) / g.fund.units : 1;
}

/**
 * Geschäftskosten und Honorare der Kanzlei gehen auf den Anteil des Chefs, nicht auf die Investoren.
 * Der Anteilswert bleibt dabei gleich: Investoren tragen nur das Anlageergebnis.
 */
export function ownerCash(g: GameState, delta: number): void {
  const n = nav(g);
  g.cash += delta;
  if (n > 0 && g.fund.units > 0) {
    const u = delta / n;
    g.fund.units += u;
    g.fund.playerUnits += u;
  }
}

/** Tage, die bleiben, wenn das eigene Kapital aufgebraucht ist */
export const GRACE_DAYS = 10;

/** Täglich: Ist das eigene Kapital weg, bleiben zehn Handelstage, sonst ist die Kanzlei pleite. */
export function checkSolvency(g: GameState): void {
  if (g.gameOver) return;
  const broke = equity(g) <= 0 || playerWealth(g) <= 0;
  if (!broke) {
    g.firm.brokeSince = undefined;
    return;
  }
  if (g.firm.brokeSince === undefined) {
    g.firm.brokeSince = g.day;
    addMail(
      g,
      'Buchhaltung',
      'Dein eigenes Kapital ist aufgebraucht',
      `Miete, Gehälter und Kosten haben deinen Anteil am Fonds aufgezehrt. Das Geld der Investoren darf dafür nicht herhalten.

Du hast ${GRACE_DAYS} Handelstage, um wieder ins Plus zu kommen: mit Gewinnen, Honoraren oder weniger Kosten. Sonst ist die Kanzlei pleite.`,
    );
    return;
  }
  if (g.day - g.firm.brokeSince >= GRACE_DAYS) g.gameOver = { reason: 'bankrott', day: g.day };
}

/** Was dem Spieler selbst gehört */
export const playerWealth = (g: GameState) => g.fund.playerUnits * nav(g);

/** Kapital der Investoren */
export const investorCapital = (g: GameState) => (g.fund.units - g.fund.playerUnits) * nav(g);

/** Wertentwicklung des Fonds seit Spielbeginn */
export const fundReturn = (g: GameState) => nav(g) - 1;

/** Annualisiert; 250 Handelstage pro Jahr. In den ersten Wochen gedämpft, damit kurze Glückssträhnen nicht explodieren. */
export function annualized(ret: number, days: number): number {
  const d = Math.max(days, 20);
  return Math.pow(Math.max(1e-6, 1 + ret), 250 / d) - 1;
}

// ---------- Ruf ----------

export function addRep(g: GameState, pub: number, shadow = 0): void {
  // Je bekannter die Kanzlei, desto weniger bringt jede gute Nachricht.
  if (pub > 0) pub *= Math.max(0.25, 1 - g.firm.repPublic / 120);
  g.firm.repPublic = clamp(g.firm.repPublic + pub, 0, 100);
  g.firm.repShadow = clamp(g.firm.repShadow + shadow, 0, 100);
}

export function repLabel(v: number): string {
  if (v >= 80) return 'legendär';
  if (v >= 60) return 'angesehen';
  if (v >= 40) return 'bekannt';
  if (v >= 20) return 'aufstrebend';
  return 'unbekannt';
}

// ---------- Aufstieg ----------

export interface Requirement {
  label: string;
  have: number;
  need: number;
  ok: boolean;
  money?: boolean;
}

export function nextStageRequirements(g: GameState): Requirement[] | null {
  const next = STAGES[g.firm.stage + 1];
  if (!next) return null;
  const eq = equity(g);
  return [
    { label: 'Verwaltetes Kapital', have: eq, need: next.equity, ok: eq >= next.equity, money: true },
    { label: 'Öffentlicher Ruf', have: g.firm.repPublic, need: next.rep, ok: g.firm.repPublic >= next.rep },
    { label: 'Mitarbeiter', have: g.staff.length, need: next.staff, ok: g.staff.length >= next.staff },
    { label: 'Kosten des Umzugs', have: g.cash, need: next.move, ok: g.cash >= next.move, money: true },
  ];
}

export function upgrade(g: GameState): { ok: boolean; msg: string } {
  const req = nextStageRequirements(g);
  if (!req) return { ok: false, msg: 'Größer geht es nicht.' };
  const missing = req.filter((r) => !r.ok);
  if (missing.length) return { ok: false, msg: `Noch nicht so weit: ${missing.map((r) => r.label).join(', ')}.` };
  const next = STAGES[g.firm.stage + 1];
  ownerCash(g, -next.move);
  g.firm.stage += 1;
  addRep(g, 3);
  addNews(g, `${g.firm.name} zieht um: ${next.office}. Die Wall Street nimmt Notiz.`, null, 1);
  addMail(
    g,
    'Hausverwaltung',
    `Willkommen: ${next.office}`,
    `Die Schlüssel liegen am Empfang. Die neue Miete beträgt ${next.rent.toLocaleString('de-DE')} $ pro Tag.\n\nMit der neuen Größe sind bis zu ${next.staffCap} Mitarbeiter möglich, und größere Mandanten und Investoren nehmen euch ernst.`,
  );
  return { ok: true, msg: `Aufgestiegen: Die ${g.firm.name} ist jetzt ein ${next.name}.` };
}

/** Täglich: Ruf gleitet langsam, eine laufende Ermittlung schadet öffentlich. */
export function dailyReputation(g: GameState): void {
  if (g.suspicionLevel >= 3) addRep(g, -0.4);
  else if (g.suspicionLevel >= 2) addRep(g, -0.15);
  // Compliance poliert das Bild nach außen.
  addRep(g, 0.05 * power(g, 'compliance'));
  // Ruhm verblasst, wenn nichts Neues kommt.
  if (g.firm.repPublic > 20) addRep(g, -(0.02 + g.firm.repPublic * 0.0006));
  // Das Hinterzimmer vergisst schnell, wer nicht mehr mitspielt.
  if (g.firm.repShadow > 10) addRep(g, 0, -0.05);
}
