import { diff } from './difficulty';
import { addRep, ownerCash } from './firm';
import { scale } from './incidents';
import { addMail, addNews } from './log';
import { applyImpact, company, stocks } from './market';
import { offerMandate } from './mandates';
import { between, clamp, gauss, newId, pick, rand } from './rng';
import { addSuspicion } from './suspicion';
import { equity } from './trading';
import type { GameState, Rival, RivalStyle } from './types';

// Drei Kanzleien mit einfachen Zielen:
// - der Trader will das meiste Kapital und greift deine Positionen an,
// - der Gentleman will den besten Ruf und schnappt dir Mandate, Investoren und Leute weg,
// - der Hai will um jeden Preis gewinnen, macht krumme Geschäfte und schwärzt dich an.

export const STYLE_INFO: Record<RivalStyle, { label: string; goal: string }> = {
  trader: { label: 'Aggressiver Trader', goal: 'Will das meiste Kapital. Greift große Positionen anderer mit Leerverkäufen an.' },
  gentleman: { label: 'Alte Schule', goal: 'Will den besten Ruf. Wirbt Mandanten, Investoren und Mitarbeiter ab.' },
  hai: { label: 'Hai', goal: 'Will gewinnen, egal wie. Macht krumme Geschäfte und schwärzt Konkurrenten bei der Aufsicht an.' },
};

const START: { name: string; boss: string; style: RivalStyle; capital: number; rep: number }[] = [
  { name: 'Vanterpool & Crane', boss: 'Rex Vanterpool', style: 'trader', capital: 3_000_000, rep: 30 },
  { name: 'Whitlock Partners', boss: 'Eleanor Whitlock', style: 'gentleman', capital: 8_000_000, rep: 55 },
  { name: 'Kestrel Capital', boss: 'Damon Kestrel', style: 'hai', capital: 2_000_000, rep: 20 },
];

const NEWCOMERS: { name: string; boss: string; style: RivalStyle }[] = [
  { name: 'Ironbridge Advisors', boss: 'Silas Morrow', style: 'hai' },
  { name: 'Blue Heron Capital', boss: 'Celia Navarro', style: 'trader' },
  { name: 'Ashworth & Daughters', boss: 'Imogen Ashworth', style: 'gentleman' },
];

export function createRivals(g: GameState): void {
  g.rivals = START.map((r) => ({ ...r, id: newId(g, 'r'), suspicion: 10, hostility: 15, alive: true, cooldown: 0, lastMove: 'Neu im Markt' }));
}

export function rival(g: GameState, id: string): Rival {
  const r = g.rivals.find((x) => x.id === id);
  if (!r) throw new Error(`Unbekannter Rivale: ${id}`);
  return r;
}

/** Durchschnittliche Tagesrendite aller Aktien, als Marktbewegung für die Rivalen */
function marketReturn(g: GameState): number {
  const s = stocks(g);
  return s.reduce((sum, c) => sum + (c.closes.length > 1 ? c.price / c.closes[c.closes.length - 1] - 1 : 0), 0) / s.length;
}

const BETA: Record<RivalStyle, number> = { trader: 1.5, gentleman: 0.8, hai: 1.2 };
const EDGE: Record<RivalStyle, number> = { trader: 0.0004, gentleman: 0.0003, hai: 0.0008 };

/** Rangliste nach verwaltetem Kapital, mit dem Spieler */
export function league(g: GameState) {
  const rows = g.rivals
    .filter((r) => r.alive)
    .map((r) => ({ id: r.id, name: r.name, capital: r.capital, rep: r.rep, me: false }));
  rows.push({ id: 'me', name: g.firm.name, capital: equity(g), rep: g.firm.repPublic, me: true });
  return rows.sort((a, b) => b.capital - a.capital);
}

function move(g: GameState, r: Rival): void {
  if (r.style === 'trader') {
    // Leerverkaufsangriff auf die größte Position des Spielers
    const biggest = Object.entries(g.positions)
      .filter(([id, p]) => p.qty > 0 && company(g, id).asset === undefined)
      .map(([id, p]) => ({ id, value: p.qty * company(g, id).price }))
      .sort((a, b) => b.value - a.value)[0];
    if (biggest && biggest.value > 50_000 * scale(g) && rand(g) < 0.5 + r.hostility / 200) {
      const c = company(g, biggest.id);
      applyImpact(c, -between(g, 0.03, 0.06));
      addNews(g, `${r.name} meldet große Leerverkaufsposition in ${c.name} und veröffentlicht einen vernichtenden Bericht.`, c.id, -1);
      r.lastMove = `Leerverkaufsangriff auf ${c.ticker}`;
      return;
    }
    const c = pick(g, stocks(g));
    const t = {
      id: newId(g, 't'),
      contactId: null,
      eventId: null,
      companyId: c.id,
      direction: (rand(g) < 0.5 ? 1 : -1) as 1 | -1,
      text: '',
      credibility: Math.round(between(g, 35, 60)),
      day: g.day,
      expiresDay: g.day + 8,
      paid: false,
    };
    t.text = t.direction > 0 ? `Bei ${c.name} steht ein Übernahmeangebot bevor. Absolut sicher.` : `${c.name} wird nächste Woche eine Gewinnwarnung veröffentlichen.`;
    g.tips.push(t);
    addMail(g, 'Ein Freund von der Börse', `Unter uns: ${c.name}`, `${t.text}\n\nDu hast das nicht von mir.`, t.id);
    r.lastMove = 'Gerüchte gestreut';
    return;
  }

  if (r.style === 'gentleman') {
    const roll = rand(g);
    const offer = g.mandates.find((m) => m.status === 'angebot');
    if (roll < 0.4 && offer) {
      offer.status = 'verfallen';
      addMail(g, offer.client, 'Unsere Entscheidung', `Wir haben uns für ${r.name} entschieden. ${r.boss} hat uns überzeugt.\n\nVielleicht beim nächsten Mal.`);
      r.lastMove = `Mandat abgeworben (Mandant: ${offer.client})`;
      return;
    }
    const weak = g.staff.filter((e) => e.loyalty < 45).sort((a, b) => a.loyalty - b.loyalty)[0];
    if (roll < 0.7 && weak) {
      g.staff = g.staff.filter((e) => e.id !== weak.id);
      addMail(g, weak.name, 'Ich wechsle', `${r.boss} hat mir ein Angebot gemacht, das ich nicht ablehnen kann. Ich fange nächste Woche bei ${r.name} an.\n\n${weak.name.split(' ')[0]}`);
      r.lastMove = `${weak.name} abgeworben`;
      return;
    }
    const prospect = g.investors.find((i) => i.status === 'interessent');
    if (prospect && rand(g) < 0.5) {
      prospect.status = 'abgesagt';
      addMail(g, prospect.name, 'Ich habe mich anders entschieden', `${r.name} hat mir ein attraktives Angebot gemacht. Ich lege mein Geld dort an.`);
      r.lastMove = `Investor ${prospect.name} abgeworben`;
      return;
    }
    r.rep = clamp(r.rep + 1, 0, 100);
    r.lastMove = 'Wohltätigkeitsgala ausgerichtet';
    return;
  }

  // Hai
  if (r.hostility >= 50 && rand(g) < 0.5) {
    addSuspicion(g, 6);
    addMail(g, 'Rechtsabteilung (intern)', 'Jemand hat uns angeschwärzt', `Die Finanzaufsicht hat einen anonymen Hinweis über unsere Trades bekommen. Alles deutet auf ${r.name} hin.`);
    r.lastMove = 'Dich bei der Aufsicht angeschwärzt';
    return;
  }
  const m = offerMandate(g, 'schatten');
  if (m) {
    m.client = r.name;
    m.summary = `${r.boss} braucht „Hilfe“ beim Verschieben von Geld. Unter Kollegen, versteht sich.`;
    r.lastMove = 'Dir ein schmutziges Geschäft angeboten';
  }
  r.suspicion = clamp(r.suspicion + 3, 0, 100);
}

export function dailyRivals(g: GameState): void {
  const mr = marketReturn(g);
  const myRep = g.firm.repPublic;
  for (const r of g.rivals) {
    if (!r.alive) continue;
    r.capital = Math.max(100_000, r.capital * (1 + mr * BETA[r.style] + EDGE[r.style] + gauss(g) * 0.008));
    r.rep = clamp(r.rep + (r.style === 'gentleman' ? 0.04 : 0.01) - (r.suspicion > 60 ? 0.05 : 0), 0, 100);
    if (r.style === 'hai') r.suspicion = clamp(r.suspicion + between(g, 0, 0.5), 0, 100);
    else r.suspicion = clamp(r.suspicion - 0.1, 0, 100);
    // Wer an ihnen vorbeizieht, macht sich Feinde.
    if (myRep > r.rep || equity(g) > r.capital) r.hostility = clamp(r.hostility + 0.12, 0, 100);
    else r.hostility = clamp(r.hostility - 0.05, 0, 100);

    if (rand(g) < (0.05 + r.hostility / 1000) * diff(g).rivals) move(g, r);

    // Die Aufsicht erwischt auch Rivalen.
    if (r.suspicion >= 100) {
      r.alive = false;
      r.lastMove = 'Von der Aufsicht geschlossen';
      addNews(g, `Razzia bei ${r.name}: ${r.boss} in Handschellen abgeführt. Die Kanzlei wird geschlossen.`, null, -1);
    }
  }
  // Ein geschlossener Rivale wird nach einer Weile ersetzt.
  const dead = g.rivals.filter((r) => !r.alive);
  if (dead.length && rand(g) < 0.02) {
    const used = new Set(g.rivals.map((r) => r.name));
    const n = NEWCOMERS.find((x) => !used.has(x.name));
    if (n) {
      g.rivals = g.rivals.filter((r) => r !== dead[0]);
      g.rivals.push({ ...n, id: newId(g, 'r'), capital: 2_000_000 * scale(g), rep: 25, suspicion: 10, hostility: 20, alive: true, cooldown: 0, lastMove: 'Neu im Markt' });
      addNews(g, `Neue Konkurrenz an der Wall Street: ${n.name} eröffnet ein Büro in Manhattan.`, null, 0);
    }
  }
}

// ---------- Was der Spieler gegen Rivalen tun kann ----------

export const RUMOR_COST = 20_000;
export const PEACE_COST = 10_000;
const COOLDOWN = 10;

export interface RivalResult {
  ok: boolean;
  msg: string;
}

function ready(g: GameState, r: Rival): RivalResult | null {
  if (!r.alive) return { ok: false, msg: `${r.name} gibt es nicht mehr.` };
  if (g.day < r.cooldown) return { ok: false, msg: `Gegen ${r.name} kannst du erst in ${r.cooldown - g.day} Tagen wieder etwas unternehmen.` };
  return null;
}

/** Gerücht über den Rivalen streuen: schadet seinem Ruf, kann auf dich zurückfallen. */
export function spreadRumor(g: GameState, id: string): RivalResult {
  const r = rival(g, id);
  const no = ready(g, r);
  if (no) return no;
  const cost = RUMOR_COST * scale(g);
  if (g.cash < cost) return { ok: false, msg: 'Dafür fehlt das Geld.' };
  ownerCash(g, -cost);
  r.cooldown = g.day + COOLDOWN;
  r.rep = clamp(r.rep - 8, 0, 100);
  r.capital *= 0.97;
  r.hostility = clamp(r.hostility + 20, 0, 100);
  addRep(g, 0, 2);
  addNews(g, `Gerüchte über Unregelmäßigkeiten bei ${r.name} machen die Runde.`, null, -1);
  if (rand(g) < 0.2) {
    addSuspicion(g, 4);
    addRep(g, -3);
    return { ok: true, msg: `Das Gerücht wirkt, aber ein Journalist hat die Spur zu dir zurückverfolgt.` };
  }
  return { ok: true, msg: `Das Gerücht über ${r.name} verbreitet sich. ${r.boss} ist außer sich.` };
}

/** Waffenstillstand bei einem teuren Abendessen */
export function makePeace(g: GameState, id: string): RivalResult {
  const r = rival(g, id);
  const no = ready(g, r);
  if (no) return no;
  const cost = PEACE_COST * scale(g);
  if (g.cash < cost) return { ok: false, msg: 'Dafür fehlt das Geld.' };
  ownerCash(g, -cost);
  r.cooldown = g.day + COOLDOWN;
  r.hostility = clamp(r.hostility - 25, 0, 100);
  addRep(g, 1);
  return { ok: true, msg: `Abendessen mit ${r.boss}. Die Stimmung ist frostig, aber höflich.` };
}

/** Den Rivalen bei der Aufsicht melden: geht nur, wenn er schon verdächtig ist. */
export function reportRival(g: GameState, id: string): RivalResult {
  const r = rival(g, id);
  const no = ready(g, r);
  if (no) return no;
  if (r.suspicion < 40) return { ok: false, msg: `Gegen ${r.name} gibt es noch nichts Handfestes.` };
  r.cooldown = g.day + COOLDOWN;
  r.suspicion = clamp(r.suspicion + 25, 0, 100);
  r.hostility = clamp(r.hostility + 30, 0, 100);
  addRep(g, 0, -5);
  return { ok: true, msg: `Ein anonymer Hinweis zu ${r.name} ist bei der Aufsicht. Im Hinterzimmer mag man keine Petzen.` };
}
