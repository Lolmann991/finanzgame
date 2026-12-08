import data from '../data/ventures.json';
import { addRep, power } from './firm';
import { addMail, addNews } from './log';
import { regime } from './market';
import { between, clamp, intBetween, newId, pick, rand } from './rng';
import { staffWitness } from './staff';
import { addSuspicion } from './suspicion';
import type { GameState, MeasureKind, Problem, Sector, Venture } from './types';

// Turnaround: Firmen in der Krise kaufen, prüfen, sanieren und mit Gewinn wieder verkaufen.
// Der Verkäufer zeigt geschönte Zahlen. Versteckte Probleme findet nur eine Due Diligence,
// und auch die nicht immer. Nach dem Kauf kommt alles ans Licht.

/** Bewertungsmultiplikator auf den operativen Gewinn (EBITDA) je Branche */
const MULT: Record<Sector, number> = { tech: 7, pharma: 6.5, energie: 5, bau: 4.5, logistik: 5, handel: 4.5, anleihen: 5, rohstoffe: 5, devisen: 5, krypto: 5 };
/** Typische Firmengröße je Kanzleistufe */
const BASE = [350_000, 1_500_000, 6_000_000, 25_000_000, 100_000_000];
const INTEREST = 0.08;
const MAX_LISTED = 3;
const LIST_DAYS = 12;

export const MEASURES: Record<MeasureKind, { label: string; text: string; days: number; base: number; illegal?: boolean }> = {
  kosten: { label: 'Kosten senken', text: 'Einkauf, Mieten, Verträge durchgehen. Marge +3,5 Punkte, Stimmung sinkt etwas.', days: 20, base: 0.75 },
  abbau: { label: 'Stellen abbauen', text: 'Hart, aber wirksam. Marge +5 Punkte, Stimmung sinkt stark, schlechte Presse.', days: 30, base: 0.75 },
  vertrieb: { label: 'Vertrieb ausbauen', text: 'Neue Kunden, neue Märkte. Umsatz +15 %, dauert lange.', days: 40, base: 0.6 },
  schulden: { label: 'Mit Banken verhandeln', text: 'Ein Teil der Schulden wird erlassen: Schulden −20 %.', days: 15, base: 0.55 },
  verkauf: { label: 'Immobilien verkaufen', text: 'Bringt sofort Geld in die Kasse, danach fallen Mieten an.', days: 15, base: 0.9 },
  management: { label: 'Neues Management holen', text: 'Bessere Führung: höhere erreichbare Marge, bessere Stimmung, Maßnahmen gelingen öfter.', days: 15, base: 0.8 },
  bilanz: { label: 'Bilanz schönen', text: 'Illegal. Beim Verkauf wirkt die Firma 30 % mehr wert. Fliegt es auf, wird es teuer.', days: 7, base: 1, illegal: true },
};

export function venture(g: GameState, id: string): Venture {
  const v = g.ventures.find((x) => x.id === id);
  if (!v) throw new Error(`Unbekannte Beteiligung: ${id}`);
  return v;
}

/** Firmenwert für Eigentümer: Unternehmenswert minus Schulden, nie unter null */
export function equityValue(revenue: number, margin: number, debt: number, sector: Sector): number {
  const ebitda = revenue * margin;
  // Auch eine Firma mit Verlust hat Anlagen, Marke und Kunden.
  const ev = Math.max(ebitda * MULT[sector], revenue * 0.3 + Math.min(0, ebitda) * 2, revenue * 0.1);
  return Math.max(0, ev - debt);
}

/** Was der Verkäufer zeigt: unentdeckte Probleme fehlen in den Zahlen. */
export function reported(v: Venture) {
  let { revenue, margin, debt } = v;
  for (const p of v.problems) {
    if (p.found || v.status !== 'markt') continue;
    margin -= p.margin;
    revenue /= 1 + p.revenue;
    debt -= p.debt;
  }
  return { revenue, margin, debt, value: equityValue(revenue, margin, debt, v.sector) };
}

export const trueValue = (v: Venture) => equityValue(v.revenue, v.margin, v.debt, v.sector);

/** Jährlicher Mittelzufluss: Gewinn minus Zinsen */
export const cashflow = (v: Venture) => v.revenue * v.margin - v.debt * INTEREST;

export function listVenture(g: GameState): Venture | null {
  const used = new Set(g.ventures.filter((v) => v.status === 'markt' || v.status === 'gekauft').map((v) => v.name));
  const pool = data.firms.filter((f) => !used.has(f.name));
  if (!pool.length) return null;
  const f = pick(g, pool);
  const A = BASE[g.firm.stage] * between(g, 0.6, 1.6);
  const repRevenue = A * between(g, 2.5, 4.5);
  const repMargin = between(g, -0.04, 0.04);
  const repDebt = A * between(g, 0.3, 0.9);
  const roll = rand(g);
  const count = roll < 0.25 ? 0 : roll < 0.65 ? 1 : roll < 0.9 ? 2 : 3;
  const problems: Problem[] = [];
  const texts = [...data.problems];
  for (let i = 0; i < count; i++) {
    const p = texts.splice(Math.floor(rand(g) * texts.length), 1)[0];
    problems.push({ text: p.text, margin: p.margin, revenue: p.revenue, debt: Math.round(p.debt * A), found: false });
  }
  const v: Venture = {
    id: newId(g, 'v'),
    name: f.name,
    sector: f.sector as Sector,
    blurb: f.blurb,
    status: 'markt',
    revenue: repRevenue * (1 + problems.reduce((s, p) => s + p.revenue, 0)),
    margin: repMargin + problems.reduce((s, p) => s + p.margin, 0),
    potential: between(g, 0.07, 0.12),
    debt: repDebt + problems.reduce((s, p) => s + p.debt, 0),
    askPrice: 0,
    problems,
    dd: 'keine',
    ddUntil: -1,
    listedUntil: g.day + LIST_DAYS,
    offerRejectedDay: -1,
    boughtDay: -1,
    paid: 0,
    morale: Math.round(between(g, 25, 50)),
    measure: null,
    newManagement: false,
    cooked: false,
    exitSearchUntil: -1,
    exitOffer: null,
    negDays: 0,
    value: 0,
    values: [],
    soldFor: 0,
  };
  const rep = equityValue(repRevenue, repMargin, repDebt, v.sector);
  v.askPrice = Math.round(Math.max(A * 0.3, rep * between(g, 0.6, 0.9)) / 1000) * 1000;
  v.value = trueValue(v);
  g.ventures.unshift(v);
  addNews(g, `${v.name} steht zum Verkauf. Der Eigentümer sucht dringend einen Käufer.`, null, 0);
  return v;
}

export function ddCost(g: GameState, v: Venture): number {
  return Math.round(Math.max(5000, v.askPrice * 0.04) * (1 - 0.5 * Math.min(1, power(g, 'analyst'))));
}

export function startDueDiligence(g: GameState, id: string): { ok: boolean; msg: string } {
  const v = venture(g, id);
  if (v.status !== 'markt' || v.dd !== 'keine') return { ok: false, msg: 'Eine Prüfung läuft schon oder ist erledigt.' };
  const cost = ddCost(g, v);
  if (g.cash < cost) return { ok: false, msg: 'Dafür fehlt das Geld.' };
  g.cash -= cost;
  v.dd = 'laeuft';
  v.ddUntil = g.day + (power(g, 'analyst') > 0 ? 3 : 5);
  v.listedUntil = Math.max(v.listedUntil, v.ddUntil + 3);
  return { ok: true, msg: `Prüfer schauen sich ${v.name} an. Ergebnis in ${v.ddUntil - g.day} Tagen.` };
}

function finishDueDiligence(g: GameState, v: Venture): void {
  v.dd = 'fertig';
  const chance = 0.6 + 0.35 * Math.min(1, power(g, 'analyst') + power(g, 'restructurer') * 0.5);
  const found: string[] = [];
  for (const p of v.problems) {
    if (rand(g) < chance) {
      p.found = true;
      found.push(p.text);
    }
  }
  addMail(
    g,
    'Prüfungsteam',
    `Due Diligence: ${v.name}`,
    found.length
      ? `Wir haben Folgendes gefunden:\n\n${found.map((t) => `• ${t}`).join('\n')}\n\nDie Zahlen im Fenster Beteiligungen sind angepasst. Der Verkäufer verlangt trotzdem denselben Preis.`
      : 'Wir haben keine versteckten Probleme gefunden. Eine Garantie ist das nicht.',
  );
}

export const maxHoldings = (g: GameState) => 1 + g.firm.stage;

/** Kauf zum verlangten Preis oder mit einem Angebot darunter */
export function buyVenture(g: GameState, id: string, share = 1): { ok: boolean; msg: string } {
  const v = venture(g, id);
  if (v.status !== 'markt') return { ok: false, msg: 'Die Firma steht nicht mehr zum Verkauf.' };
  if (g.ventures.filter((x) => x.status === 'gekauft').length >= maxHoldings(g))
    return { ok: false, msg: `Mehr als ${maxHoldings(g)} Beteiligungen kann die Kanzlei gerade nicht führen.` };
  if (v.offerRejectedDay === g.day) return { ok: false, msg: 'Der Verkäufer will heute nicht mehr verhandeln.' };
  const price = Math.round(v.askPrice * share);
  if (g.cash < price) return { ok: false, msg: 'Dafür fehlt das Bargeld.' };
  if (share < 1) {
    const daysListed = LIST_DAYS - (v.listedUntil - g.day);
    if (rand(g) > 0.4 + daysListed / 30) {
      v.offerRejectedDay = g.day;
      if (rand(g) < 0.15) {
        v.status = 'weg';
        return { ok: false, msg: `Der Eigentümer von ${v.name} fühlt sich beleidigt und verkauft an jemand anderen.` };
      }
      return { ok: false, msg: `Der Eigentümer lehnt ab. Morgen kannst du es noch einmal versuchen.` };
    }
  }
  g.cash -= price;
  v.status = 'gekauft';
  v.paid = price;
  v.boughtDay = g.day;
  const surprises = v.problems.filter((p) => !p.found);
  for (const p of v.problems) p.found = true;
  v.value = trueValue(v);
  v.values = [v.value];
  if (surprises.length) {
    addMail(
      g,
      'Neue Geschäftsführung',
      `Erste Woche bei ${v.name}: Überraschungen`,
      `Nach der Übernahme ist Folgendes aufgetaucht:\n\n${surprises.map((p) => `• ${p.text}`).join('\n')}\n\nDer Firmenwert liegt jetzt bei ${Math.round(v.value).toLocaleString('de-DE')} $.`,
    );
  }
  addNews(g, `${g.firm.name} übernimmt ${v.name}.`, null, 0);
  return { ok: true, msg: `${v.name} gehört jetzt der Kanzlei. Kaufpreis ${price.toLocaleString('de-DE')} $.` };
}

export function measureCost(v: Venture, kind: MeasureKind): number {
  const r = v.revenue;
  const c = { kosten: r * 0.01, abbau: r * 0.02, vertrieb: r * 0.025, schulden: Math.max(5000, v.debt * 0.02), verkauf: 0, management: r * 0.01, bilanz: r * 0.005 }[kind];
  return Math.round(c / 100) * 100;
}

export function measureChance(g: GameState, v: Venture, kind: MeasureKind): number {
  return clamp(MEASURES[kind].base + 0.25 * Math.min(1, power(g, 'restructurer')) + (v.newManagement ? 0.1 : 0) + (v.morale - 50) / 200, 0.1, 0.95);
}

export function startMeasure(g: GameState, id: string, kind: MeasureKind): { ok: boolean; msg: string } {
  const v = venture(g, id);
  if (v.status !== 'gekauft') return { ok: false, msg: 'Die Firma gehört dir nicht.' };
  if (v.measure) return { ok: false, msg: 'Es läuft schon eine Maßnahme.' };
  if (kind === 'management' && v.newManagement) return { ok: false, msg: 'Das neue Management ist schon da.' };
  const cost = measureCost(v, kind);
  if (g.cash < cost) return { ok: false, msg: 'Dafür fehlt das Geld.' };
  g.cash -= cost;
  v.measure = { kind, endDay: g.day + MEASURES[kind].days, success: rand(g) < measureChance(g, v, kind) };
  if (kind === 'bilanz') {
    addRep(g, 0, 3);
    staffWitness(g, 2);
  }
  return { ok: true, msg: `${MEASURES[kind].label} bei ${v.name} läuft. Ergebnis in ${MEASURES[kind].days} Tagen.` };
}

function finishMeasure(g: GameState, v: Venture): void {
  const m = v.measure!;
  v.measure = null;
  const label = MEASURES[m.kind].label;
  if (!m.success) {
    v.morale = clamp(v.morale - 5, 0, 100);
    addMail(g, `Geschäftsführung ${v.name}`, `${label}: gescheitert`, 'Die Maßnahme hat nicht gegriffen. Das Geld ist ausgegeben, die Belegschaft ist frustriert.');
    return;
  }
  switch (m.kind) {
    case 'kosten':
      v.margin = Math.min(v.potential, v.margin + 0.035);
      v.morale = clamp(v.morale - 8, 0, 100);
      break;
    case 'abbau':
      v.margin = Math.min(v.potential, v.margin + 0.05);
      v.morale = clamp(v.morale - 25, 0, 100);
      addRep(g, -2);
      addNews(g, `Kahlschlag bei ${v.name}: Hunderte Stellen fallen weg. Die neuen Eigentümer stehen in der Kritik.`, null, -1);
      break;
    case 'vertrieb':
      v.revenue *= 1.15;
      v.morale = clamp(v.morale + 5, 0, 100);
      break;
    case 'schulden':
      v.debt *= 0.8;
      break;
    case 'verkauf':
      g.cash += v.revenue * 0.12;
      v.revenue *= 0.96;
      v.margin -= 0.01;
      break;
    case 'management':
      v.newManagement = true;
      v.potential += 0.03;
      v.morale = clamp(v.morale + 10, 0, 100);
      break;
    case 'bilanz':
      v.cooked = true;
      break;
  }
  addMail(g, `Geschäftsführung ${v.name}`, `${label}: erledigt`, `Die Maßnahme hat gewirkt. Neuer Firmenwert etwa ${Math.round(trueValue(v)).toLocaleString('de-DE')} $.`);
}

/** Käufer suchen: Nach einigen Tagen kommt ein Angebot. */
export function startExit(g: GameState, id: string): { ok: boolean; msg: string } {
  const v = venture(g, id);
  if (v.status !== 'gekauft') return { ok: false, msg: 'Die Firma gehört dir nicht.' };
  if (v.exitSearchUntil >= g.day || v.exitOffer) return { ok: false, msg: 'Die Käufersuche läuft schon.' };
  v.exitSearchUntil = g.day + intBetween(g, 3, 7);
  return { ok: true, msg: `Eine Investmentbank sucht Käufer für ${v.name}.` };
}

function makeOffer(g: GameState, v: Venture): void {
  const base = trueValue(v) * (v.cooked ? 1.3 : 1);
  const price = Math.round((base * between(g, 0.8, 1.15) * (1 + 0.15 * g.sentiment) * (1 + g.firm.repPublic / 500)) / 1000) * 1000;
  v.exitOffer = { price, until: g.day + 5, buyer: pick(g, data.buyers) };
  addMail(g, 'Investmentbank Halloran', `Angebot für ${v.name}`, `${v.exitOffer.buyer} bietet ${price.toLocaleString('de-DE')} $. Das Angebot gilt fünf Tage.\n\nDu hast ${v.paid.toLocaleString('de-DE')} $ bezahlt.`);
}

export function acceptExit(g: GameState, id: string): { ok: boolean; msg: string } {
  const v = venture(g, id);
  if (!v.exitOffer) return { ok: false, msg: 'Es liegt kein Angebot vor.' };
  let price = v.exitOffer.price;
  g.cash += price;
  v.status = 'verkauft';
  v.soldFor = price;
  v.exitOffer = null;
  v.value = 0;
  let msg = `${v.name} ist verkauft für ${price.toLocaleString('de-DE')} $.`;
  const caught = v.cooked && rand(g) < 0.35;
  if (caught) {
    const claw = Math.round(price * 0.5);
    g.cash -= claw;
    price -= claw;
    v.soldFor = price;
    addSuspicion(g, 20);
    addRep(g, -10);
    addMail(g, 'Anwälte des Käufers', `Bilanzbetrug bei ${v.name}`, `Die Bücher waren geschönt. Wir fordern ${claw.toLocaleString('de-DE')} $ zurück und haben die Staatsanwaltschaft informiert.`);
    msg += ' Doch der Käufer hat die geschönte Bilanz entdeckt.';
  }
  if (price > v.paid) g.career.stats.turnarounds += 1;
  if (price > v.paid * 1.3) g.career.stats.bigTurnarounds += 1;
  if (!caught && price > v.paid * 1.3) {
    addRep(g, 3);
    addNews(g, `Gelungener Turnaround: ${g.firm.name} verkauft ${v.name} mit kräftigem Gewinn.`, null, 1);
  }
  return { ok: true, msg };
}

export function rejectExit(g: GameState, id: string): void {
  const v = venture(g, id);
  v.exitOffer = null;
}

/** Tageslauf aller Beteiligungen und des Krisenmarkts */
export function dailyVentures(g: GameState): void {
  const r = regime(g);
  for (const v of g.ventures) {
    if (v.status === 'markt') {
      if (v.dd === 'laeuft' && g.day >= v.ddUntil) finishDueDiligence(g, v);
      if (g.day > v.listedUntil) v.status = 'weg';
      continue;
    }
    if (v.status !== 'gekauft') continue;

    // Geld fließt jeden Tag in die Kasse oder heraus.
    g.cash += cashflow(v) / 250;
    // Stimmung pendelt zur Mitte, sie treibt den Umsatz.
    v.morale = clamp(v.morale + (50 - v.morale) * 0.02, 0, 100);
    v.revenue *= 1 + ((v.morale - 50) / 50) * 0.0003;
    if (r) v.revenue *= 1 + (r.drift[v.sector] ?? r.drift.aktien ?? 0) * 0.5;
    // Ohne Führung bröckelt eine kranke Firma weiter.
    if (!v.newManagement && v.morale < 40 && v.margin < v.potential * 0.5) v.margin -= 0.0001;

    if (v.measure && g.day >= v.measure.endDay) finishMeasure(g, v);
    if (v.exitSearchUntil === g.day) makeOffer(g, v);
    if (v.exitOffer && g.day > v.exitOffer.until) {
      v.exitOffer = null;
      addMail(g, 'Investmentbank Halloran', `Angebot für ${v.name} verfallen`, 'Der Käufer hat sich zurückgezogen. Wir können neu suchen.');
    }

    v.value = trueValue(v);
    v.values.push(v.value);
    if (v.values.length > 120) v.values.shift();

    // Insolvenz: kein Wert mehr und laufende Verluste
    v.negDays = v.value <= 0 && cashflow(v) < 0 ? v.negDays + 1 : 0;
    if (v.negDays >= 30) {
      v.status = 'pleite';
      v.value = 0;
      addRep(g, -6);
      addNews(g, `${v.name} ist insolvent. Die Übernahme durch ${g.firm.name} gilt als gescheitert.`, null, -1);
      addMail(g, 'Insolvenzgericht', `Insolvenz: ${v.name}`, 'Das Verfahren ist eröffnet. Dein Kaufpreis ist verloren.');
    }
  }
  const listed = g.ventures.filter((v) => v.status === 'markt').length;
  if (listed < MAX_LISTED && rand(g) < 0.12) listVenture(g);
  // alte Einträge vergessen
  const old = g.ventures.filter((v) => v.status === 'weg');
  if (old.length > 10) {
    const drop = new Set(old.slice(10).map((v) => v.id));
    g.ventures = g.ventures.filter((v) => !drop.has(v.id));
  }
}

