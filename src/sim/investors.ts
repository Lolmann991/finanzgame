import people from '../data/people.json';
import { addRep, annualized, nav } from './firm';
import { addMail } from './log';
import { between, clamp, newId, rand } from './rng';
import type { Answer, GameState, Investor, InvestorProfile } from './types';

export const PROFILES: Record<
  InvestorProfile,
  { label: string; minReturn: number; wealth: [number, number]; patience: number; likes: Answer[]; dislikes: Answer[]; skepticism: number; hint: string }
> = {
  familie: {
    label: 'Vorsichtiger Familienunternehmer',
    minReturn: 0.06,
    wealth: [500_000, 3_000_000],
    patience: 4,
    likes: ['fakten'],
    dislikes: ['druck', 'bluff'],
    skepticism: 0.7,
    hint: 'Will Zahlen und Ehrlichkeit. Druck und große Sprüche schrecken ab.',
  },
  immobilien: {
    label: 'Immobilienmogul',
    minReturn: 0.12,
    wealth: [2_000_000, 20_000_000],
    patience: 3,
    likes: ['druck', 'charme'],
    dislikes: ['angebot'],
    skepticism: 0.4,
    hint: 'Respektiert Härte. Wer zu schnell nachgibt, verliert.',
  },
  tech: {
    label: 'Tech-Millionär',
    minReturn: 0.25,
    wealth: [1_000_000, 12_000_000],
    patience: 2,
    likes: ['bluff', 'charme'],
    dislikes: ['fakten'],
    skepticism: 0.25,
    hint: 'Kauft Visionen, langweilt sich bei Tabellen. Erwartet aber schnelle, große Gewinne.',
  },
  oel: {
    label: 'Ölbaron',
    minReturn: 0.15,
    wealth: [3_000_000, 25_000_000],
    patience: 3,
    likes: ['fakten', 'druck'],
    dislikes: ['charme'],
    skepticism: 0.5,
    hint: 'Offen und direkt. Schmeicheleien hält er für Schwäche.',
  },
};

/** Erfolgsprovision auf Gewinne über dem Höchststand */
export const PERFORMANCE_FEE = 0.2;
/** Verwaltungsgebühr im Jahr auf das Kapital der Investoren, täglich abgerechnet */
export const MANAGEMENT_FEE = 0.02;
/** Größere Häuser ziehen größeres Geld an: Vermögen neuer Interessenten und Obergrenze je Investor */
export const STAGE_WEALTH = [1, 2, 4, 8, 15];
export const STAGE_CAP = [1, 1.5, 3, 6, 10];
/** Nach einem Abzug kommt ein Investor frühestens nach so vielen Tagen wieder ins Gespräch */
const COMEBACK_DAYS = 250;
/** Abstand der Monatsberichte in Handelstagen */
export const REPORT_DAYS = 20;
const MAX_PROSPECTS = 3;

/** Wie viel ein einzelner Investor höchstens anvertraut: 50.000 $ ohne Ruf, 20 Mio. $ bei vollem Ruf, mal Größe der Kanzlei. */
export function repCap(g: GameState): number {
  return 50_000 * Math.pow(400, g.firm.repPublic / 100) * (STAGE_CAP[g.firm.stage] ?? 1);
}

export function maxInvestment(g: GameState, inv: Investor): number {
  return Math.max(0, Math.min(inv.wealth, repCap(g)) - inv.deposited);
}

export function investor(g: GameState, id: string): Investor {
  const i = g.investors.find((x) => x.id === id);
  if (!i) throw new Error(`Unbekannter Investor: ${id}`);
  return i;
}

export const investorValue = (g: GameState, inv: Investor) => inv.units * nav(g);

/** Neuer Interessent aus der Liste, falls noch jemand übrig ist. */
export function addProspect(g: GameState, profile?: InvestorProfile): Investor | null {
  const used = new Set(g.investors.map((i) => i.name));
  const pool = people.investors.filter((p) => !used.has(p.name) && (!profile || p.profile === profile));
  if (!pool.length) return comeback(g);
  const p = pool[Math.floor(rand(g) * pool.length)];
  const prof = PROFILES[p.profile as InvestorProfile];
  const inv: Investor = {
    id: newId(g, 'i'),
    name: p.name,
    profile: p.profile as InvestorProfile,
    bio: p.bio,
    minReturn: prof.minReturn,
    promised: prof.minReturn,
    wealth: Math.round((between(g, prof.wealth[0], prof.wealth[1]) * (STAGE_WEALTH[g.firm.stage] ?? 1)) / 50_000) * 50_000,
    status: 'interessent',
    units: 0,
    deposited: 0,
    hwm: 0,
    joinedDay: -1,
    lastReportDay: -1,
    trust: 50,
    patience: prof.patience,
    retryDay: 0,
  };
  g.investors.push(inv);
  return inv;
}

/** Wenn alle Namen vergeben sind: Ein früherer Investor gibt der Kanzlei eine neue Chance, mit dem Geld von heute. */
function comeback(g: GameState): Investor | null {
  const pool = g.investors.filter((i) => (i.status === 'abgezogen' || i.status === 'abgesagt') && g.day >= i.retryDay + COMEBACK_DAYS);
  if (!pool.length) return null;
  const inv = pool[Math.floor(rand(g) * pool.length)];
  const prof = PROFILES[inv.profile];
  inv.status = 'interessent';
  inv.units = 0;
  inv.deposited = 0;
  inv.hwm = 0;
  inv.trust = 45;
  inv.patience = prof.patience;
  inv.promised = prof.minReturn;
  inv.wealth = Math.max(inv.wealth, Math.round((between(g, prof.wealth[0], prof.wealth[1]) * (STAGE_WEALTH[g.firm.stage] ?? 1)) / 50_000) * 50_000);
  inv.retryDay = g.day;
  return inv;
}

/** Zahlt Kapital in den Fonds ein. */
export function invest(g: GameState, id: string, amount: number, promised: number): { ok: boolean; msg: string } {
  const inv = investor(g, id);
  amount = Math.round(Math.min(amount, maxInvestment(g, inv)) / 1000) * 1000;
  if (amount <= 0) return { ok: false, msg: `${inv.name} kann oder will gerade nichts anlegen.` };
  const units = amount / nav(g);
  g.cash += amount;
  g.fund.units += units;
  inv.units += units;
  inv.deposited += amount;
  inv.hwm += amount;
  inv.promised = promised;
  if (inv.status !== 'investiert') {
    inv.status = 'investiert';
    inv.joinedDay = g.day;
    inv.lastReportDay = g.day;
  }
  return { ok: true, msg: `${inv.name} legt ${amount.toLocaleString('de-DE')} $ bei dir an. Versprochen: ${Math.round(promised * 100)} % im Jahr.` };
}

/** Investor zieht sein Geld ab. Positionen bleiben, das Geld kommt aus der Kasse. */
export function withdraw(g: GameState, inv: Investor, reason: string): number {
  const amount = investorValue(g, inv);
  g.cash -= amount;
  g.fund.units -= inv.units;
  inv.units = 0;
  inv.status = 'abgezogen';
  inv.retryDay = g.day;
  addMail(g, inv.name, 'Ich ziehe mein Kapital ab', `${reason}\n\nBitte überweisen Sie ${Math.round(amount).toLocaleString('de-DE')} $ umgehend zurück.\n\n${inv.name}`);
  return amount;
}

/** Monatsbericht: Erfolgsprovision, Zufriedenheit, Lügen, Nachschuss oder Abzug. */
export function report(g: GameState, inv: Investor): void {
  const n = nav(g);
  let value = inv.units * n;
  let feeText = '';
  if (value > inv.hwm) {
    const fee = (value - inv.hwm) * PERFORMANCE_FEE;
    const feeUnits = fee / n;
    inv.units -= feeUnits;
    g.fund.playerUnits += feeUnits;
    g.fund.feesEarned += fee;
    value -= fee;
    inv.hwm = value;
    feeText = `Ihre Erfolgsprovision von 20 %: ${Math.round(fee).toLocaleString('de-DE')} $.`;
  }
  inv.lastReportDay = g.day;
  const days = g.day - inv.joinedDay;
  const ret = value / inv.deposited - 1;
  const expected = Math.pow(1 + inv.promised, days / 250) - 1;
  // Kurzfristige Schwankung verzeiht man, auf Dauer zählt das Ergebnis.
  const tolerance = 0.02 + 0.07 * Math.sqrt(Math.max(days, 1) / 250);
  const good = ret >= expected - tolerance;
  const prof = PROFILES[inv.profile];
  const lines = [`Wert der Anlage: ${Math.round(value).toLocaleString('de-DE')} $ (${(ret * 100).toFixed(1)} % seit Einstieg, Ziel bis heute ${(expected * 100).toFixed(1)} %).`];
  if (feeText) lines.push(feeText);

  if (good) {
    inv.trust = clamp(inv.trust + 6, 0, 100);
    inv.patience = prof.patience;
    addRep(g, 0.3);
    lines.push('Der Investor ist zufrieden.');
  } else {
    inv.trust = clamp(inv.trust - 8, 0, 100);
    inv.patience -= 1;
    lines.push(inv.patience > 0 ? 'Der Investor ist unzufrieden und wird ungeduldig.' : 'Der Investor hat genug.');
  }
  // Ermittlungen machen nervös, besonders vorsichtiges Geld.
  if (g.suspicionLevel >= 2) inv.trust = clamp(inv.trust - (inv.profile === 'familie' ? 10 : 4), 0, 100);

  // Gelogene Erfolgszahlen fallen auf, wenn die echten Zahlen schwach sind.
  const actualAnnual = annualized(ret, days);
  for (const l of g.lies) {
    if (l.targetId !== inv.id || l.kind !== 'rendite' || l.exposed) continue;
    if (actualAnnual < l.value - 0.05 && rand(g) < 0.35) {
      l.exposed = true;
      inv.trust = clamp(inv.trust - 35, 0, 100);
      addRep(g, -6);
      lines.push(`Und noch etwas: Sie haben im Gespräch behauptet: „${l.claim}“ Ich habe das prüfen lassen. Es war gelogen.`);
    }
  }

  addMail(g, inv.name, `Monatsbericht: ${inv.name}`, lines.join('\n\n'));

  if (inv.patience <= 0 || inv.trust < 20) {
    withdraw(g, inv, inv.trust < 20 ? 'Ich vertraue Ihnen nicht mehr.' : 'Die Rendite bleibt weit hinter dem zurück, was Sie versprochen haben.');
    addRep(g, inv.trust < 20 ? -3 : -1);
    return;
  }
  // Zufriedene legen nach.
  const room = maxInvestment(g, inv);
  if (good && inv.trust >= 75 && room > 25_000 && rand(g) < 0.3) {
    const more = Math.min(room, inv.deposited * 0.5);
    const r = invest(g, inv.id, more, inv.promised);
    if (r.ok) addMail(g, inv.name, 'Ich lege nach', `Die Zahlen gefallen mir. ${r.msg}`);
  }
}

export function dailyInvestors(g: GameState): void {
  // Verwaltungsgebühr: Anteile wandern vom Investor zum Chef
  const n = nav(g);
  for (const inv of g.investors) {
    if (inv.status !== 'investiert' || inv.units <= 0 || n <= 0) continue;
    const feeUnits = inv.units * (MANAGEMENT_FEE / 250);
    inv.units -= feeUnits;
    g.fund.playerUnits += feeUnits;
    g.fund.feesEarned += feeUnits * n;
  }
  for (const inv of g.investors) {
    if (inv.status === 'investiert' && g.day - inv.lastReportDay >= REPORT_DAYS) report(g, inv);
  }
  const prospects = g.investors.filter((i) => i.status === 'interessent').length;
  if (prospects < MAX_PROSPECTS && rand(g) < 0.1 + g.firm.repPublic / 500) {
    const inv = addProspect(g);
    if (inv) addMail(g, inv.name, 'Gesprächswunsch', `${inv.bio}\n\nIch habe von Ihrer Kanzlei gehört und würde gern über eine Anlage sprechen. Mein Assistent wartet auf einen Termin.\n\n(Unter Investoren kannst du einen Pitch vereinbaren.)`);
  }
}
