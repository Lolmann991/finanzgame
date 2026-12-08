import people from '../data/people.json';
import { addRep, ownerCash, ROLE_LABEL, stage } from './firm';
import { addMail } from './log';
import { between, clamp, intBetween, newId, pick, rand } from './rng';
import { addSuspicion } from './suspicion';
import type { Candidate, Employee, GameState, Role, Trait } from './types';

export const TRAITS: Record<Trait, { label: string; text: string }> = {
  ehrgeizig: { label: 'ehrgeizig', text: 'Wird schnell besser, will aber regelmäßig Boni sehen.' },
  loyal: { label: 'loyal', text: 'Bleibt auch in schlechten Zeiten. Loyalität sinkt nur langsam.' },
  gierig: { label: 'gierig', text: 'Will viel Geld. Wer zu wenig zahlt, riskiert, dass Geheimnisse verkauft werden.' },
  gewissenhaft: { label: 'gewissenhaft', text: 'Arbeitet gründlich, hasst aber krumme Geschäfte.' },
  redselig: { label: 'redselig', text: 'Gut im Smalltalk, erzählt aber gern zu viel. Kleine Lecks erhöhen den Verdacht.' },
  abgebrueht: { label: 'abgebrüht', text: 'Stellt keine Fragen und hält dicht.' },
};

const ROLES: Role[] = ['trader', 'analyst', 'networker', 'restructurer', 'lawyer', 'compliance'];
/** Grundgehalt pro Tag je Rolle bei Fähigkeit 50 */
const BASE_SALARY: Record<Role, number> = {
  trader: 700,
  analyst: 550,
  networker: 600,
  restructurer: 900,
  lawyer: 1000,
  compliance: 500,
};
/** Tägliche Loyalitätsabnahme */
const LOYALTY_DECAY = 0.35;
const CANDIDATE_DAYS = 8;

function personName(g: GameState): string {
  return `${pick(g, people.firstNames)} ${pick(g, people.lastNames)}`;
}

/** Neue Bewerber, je größer die Kanzlei, desto bessere Leute bewerben sich. */
export function refreshCandidates(g: GameState): void {
  g.candidates = g.candidates.filter((c) => c.untilDay >= g.day && !c.refused);
  const lvl = g.firm.stage;
  const want = 3 + Math.min(2, lvl);
  const taken = new Set([...g.staff.map((e) => e.name), ...g.candidates.map((c) => c.name)]);
  let guard = 0;
  while (g.candidates.length < want && guard++ < 20) {
    const name = personName(g);
    if (taken.has(name)) continue;
    taken.add(name);
    // Die ersten Bewerber decken die wichtigsten Rollen ab.
    const role = g.day === 0 && g.candidates.length < 3 ? (['analyst', 'trader', 'networker'] as Role[])[g.candidates.length] : pick(g, ROLES);
    const skill = Math.round(clamp(between(g, 25, 60) + lvl * 9 + (rand(g) < 0.15 ? 20 : 0), 15, 98));
    const trait = pick(g, Object.keys(TRAITS) as Trait[]);
    const salary = Math.round((BASE_SALARY[role] * (0.4 + skill / 80)) / 10) * 10;
    const greed = trait === 'gierig' ? 1.3 : trait === 'ehrgeizig' ? 1.15 : 1;
    g.candidates.push({
      id: newId(g, 'c'),
      name,
      role,
      skill,
      salary,
      asks: Math.round((salary * greed) / 10) * 10,
      trait,
      quirk: pick(g, people.quirks),
      untilDay: g.day + CANDIDATE_DAYS + intBetween(g, 0, 3),
      refused: false,
    });
  }
}

export function candidate(g: GameState, id: string): Candidate {
  const c = g.candidates.find((x) => x.id === id);
  if (!c) throw new Error(`Unbekannter Bewerber: ${id}`);
  return c;
}

export function employee(g: GameState, id: string): Employee {
  const e = g.staff.find((x) => x.id === id);
  if (!e) throw new Error(`Unbekannter Mitarbeiter: ${id}`);
  return e;
}

export function canHire(g: GameState): { ok: boolean; msg: string } {
  const cap = stage(g).staffCap;
  if (g.staff.length >= cap) return { ok: false, msg: `Im ${stage(g).office.toLowerCase()} ist nur Platz für ${cap} Leute. Zieh um, um zu wachsen.` };
  return { ok: true, msg: '' };
}

/** Stellt einen Bewerber zum angegebenen Tagesgehalt ein. */
export function hire(g: GameState, candidateId: string, salary?: number, loyaltyBonus = 0): { ok: boolean; msg: string; employee?: Employee } {
  const check = canHire(g);
  if (!check.ok) return check;
  const c = candidate(g, candidateId);
  const pay = Math.round(salary ?? c.asks);
  // Wer weniger bekommt als gefordert, startet weniger loyal.
  const loyalty = clamp(60 + loyaltyBonus + ((pay - c.asks) / c.asks) * 60 + (c.trait === 'loyal' ? 10 : 0), 20, 95);
  const e: Employee = {
    id: c.id,
    name: c.name,
    role: c.role,
    skill: c.skill,
    salary: pay,
    trait: c.trait,
    quirk: c.quirk,
    loyalty,
    hiredDay: g.day,
    lastBonusDay: g.day,
    knowsSecrets: false,
  };
  g.staff.push(e);
  g.candidates = g.candidates.filter((x) => x.id !== c.id);
  return { ok: true, msg: `${c.name} fängt morgen als ${ROLE_LABEL[c.role]} an.`, employee: e };
}

export function fire(g: GameState, id: string): { ok: boolean; msg: string } {
  const e = employee(g, id);
  const severance = e.salary * 20;
  ownerCash(g, -severance);
  g.staff = g.staff.filter((x) => x.id !== id);
  for (const o of g.staff) o.loyalty = clamp(o.loyalty - 4, 0, 100);
  let extra = '';
  // Wer Geheimnisse kennt und im Streit geht, kann reden.
  if (e.knowsSecrets && e.trait !== 'abgebrueht' && rand(g) < (e.trait === 'gierig' || e.trait === 'gewissenhaft' ? 0.6 : 0.3)) {
    addSuspicion(g, 12);
    addRep(g, -4);
    extra = ' Kurz darauf ruft ein Journalist an: Jemand hat geredet.';
  }
  return { ok: true, msg: `${e.name} ist entlassen. Abfindung: ${severance.toLocaleString('de-DE')} $.${extra}` };
}

export const bonusAmount = (e: Employee) => e.salary * 15;

export function payBonus(g: GameState, id: string): { ok: boolean; msg: string } {
  const e = employee(g, id);
  const amount = bonusAmount(e);
  if (g.cash < amount) return { ok: false, msg: 'Dafür fehlt das Geld.' };
  ownerCash(g, -amount);
  const recent = g.day - e.lastBonusDay < 10 && e.lastBonusDay !== e.hiredDay;
  const gain = (e.trait === 'gierig' || e.trait === 'ehrgeizig' ? 22 : 15) * (recent ? 0.4 : 1);
  e.loyalty = clamp(e.loyalty + gain, 0, 100);
  e.lastBonusDay = g.day;
  // Ein gezahlter Bonus löst ein Versprechen aus dem Einstellungsgespräch ein.
  for (const l of g.lies) if (l.targetId === e.id && l.kind === 'versprechen' && !l.exposed) l.resolved = true;
  return { ok: true, msg: recent ? `${e.name} nimmt den Bonus gern, aber er wirkt nicht mehr so stark.` : `${e.name} freut sich über den Bonus. Die Loyalität steigt.` };
}

export function raiseSalary(g: GameState, id: string): { ok: boolean; msg: string } {
  const e = employee(g, id);
  e.salary = Math.round((e.salary * 1.15) / 10) * 10;
  e.loyalty = clamp(e.loyalty + 12, 0, 100);
  return { ok: true, msg: `${e.name} verdient jetzt ${e.salary.toLocaleString('de-DE')} $ pro Tag.` };
}

/** Wenn die Kanzlei krumme Dinger dreht, bekommen die Leute das mit. */
export function staffWitness(g: GameState, severity: number): void {
  for (const e of g.staff) {
    if (rand(g) < 0.5 + severity * 0.1) e.knowsSecrets = true;
    if (e.trait === 'gewissenhaft') e.loyalty = clamp(e.loyalty - 4 * severity, 0, 100);
    if (e.role === 'compliance') e.loyalty = clamp(e.loyalty - 6 * severity, 0, 100);
  }
}

/** Tageslauf: Gehälter, Loyalität, Erfahrung, Kündigungen, Lecks, Bewerber. */
export function dailyStaff(g: GameState): number {
  let payroll = 0;
  const leaving: Employee[] = [];
  for (const e of g.staff) {
    payroll += e.salary;
    const decay = e.trait === 'loyal' ? LOYALTY_DECAY * 0.4 : e.trait === 'gierig' ? LOYALTY_DECAY * 1.5 : LOYALTY_DECAY;
    e.loyalty = clamp(e.loyalty - decay, 0, 100);
    // Ehrgeizige ohne Bonus werden unruhig.
    if (e.trait === 'ehrgeizig' && g.day - e.lastBonusDay > 30) e.loyalty = clamp(e.loyalty - 0.4, 0, 100);
    // Erfahrung
    e.skill = clamp(e.skill + (e.trait === 'ehrgeizig' ? 0.12 : 0.05), 0, 100);
    // Redselige plaudern.
    if (e.trait === 'redselig' && e.knowsSecrets && rand(g) < 0.05) {
      addSuspicion(g, 2);
    }
    if (e.loyalty < 20 && rand(g) < 0.12) leaving.push(e);
  }
  ownerCash(g, -payroll);

  for (const e of leaving) {
    g.staff = g.staff.filter((x) => x.id !== e.id);
    let body = `${e.name} hat gekündigt und räumt heute den Schreibtisch. Zu wenig Wertschätzung, zu wenig Geld.`;
    if (e.knowsSecrets && e.trait !== 'abgebrueht' && rand(g) < (e.trait === 'gierig' ? 0.7 : e.trait === 'gewissenhaft' ? 0.6 : 0.25)) {
      addSuspicion(g, e.trait === 'gewissenhaft' ? 18 : 12);
      addRep(g, -5);
      body += `\n\nSchlimmer: ${e.name.split(' ')[0]} hat offenbar mit der Finanzaufsicht gesprochen.`;
    }
    addMail(g, 'Personalabteilung', `Kündigung: ${e.name}`, body);
  }

  // Versprechen aus Einstellungsgesprächen, die nicht eingelöst wurden
  for (const l of g.lies) {
    if (l.targetKind !== 'staff' || l.kind !== 'versprechen' || l.resolved || l.exposed || g.day < l.dueDay) continue;
    l.exposed = true;
    const e = g.staff.find((x) => x.id === l.targetId);
    if (e) {
      e.loyalty = clamp(e.loyalty - 25, 0, 100);
      addMail(g, e.name, 'Wo ist der versprochene Bonus?', `Beim Gespräch hieß es: „${l.claim}“ Passiert ist nichts. Ich merke mir so etwas.\n\n${e.name.split(' ')[0]}`);
    }
  }

  if (g.day % 5 === 0) refreshCandidates(g);
  else g.candidates = g.candidates.filter((c) => c.untilDay >= g.day);
  return payroll;
}

export const payroll = (g: GameState) => g.staff.reduce((s, e) => s + e.salary, 0);
