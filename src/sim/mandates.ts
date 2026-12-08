import people from '../data/people.json';
import { scheduleEvent } from './events';
import { addRep, hasRole, ownerCash, power, ROLE_LABEL } from './firm';
import { addMail } from './log';
import { company, stocks } from './market';
import { between, intBetween, newId, pick, rand } from './rng';
import { staffWitness } from './staff';
import { addSuspicion } from './suspicion';
import type { GameState, Mandate, MandateKind, Role } from './types';

export const MANDATE_INFO: Record<MandateKind, { label: string; requires: Role | null; text: string }> = {
  beratung: {
    label: 'Übernahmeberatung',
    requires: null,
    text: 'Eine Firma will eine andere kaufen. Du kennst den Deal vor allen anderen. Wer jetzt Aktien des Ziels kauft, handelt mit Insiderwissen.',
  },
  sanierung: {
    label: 'Sanierung',
    requires: 'restructurer',
    text: 'Eine angeschlagene Firma braucht einen Plan. Gelingt er, steigt der Kurs, und es gibt einen Erfolgsbonus.',
  },
  gutachten: {
    label: 'Bewertungsgutachten',
    requires: 'analyst',
    text: 'Sauberes Geld: eine unabhängige Bewertung. Wenig Honorar, aber gut für den Ruf.',
  },
  schatten: {
    label: 'Diskrete Beratung',
    requires: null,
    text: 'Ein Klient will Geld über Beraterverträge verschieben. Viel Honorar, keine Fragen, aber die Aufsicht sieht hin.',
  },
};

/** Honorar-Grundwerte je Kanzleistufe */
const FEES: Record<MandateKind, number[]> = {
  beratung: [60_000, 150_000, 350_000, 1_200_000, 4_000_000],
  sanierung: [45_000, 110_000, 250_000, 800_000, 2_500_000],
  gutachten: [25_000, 45_000, 80_000, 250_000, 700_000],
  schatten: [90_000, 220_000, 650_000, 2_000_000, 6_000_000],
};

const MAX_OFFERS = 3;
const OFFER_DAYS = 5;

export function mandate(g: GameState, id: string): Mandate {
  const m = g.mandates.find((x) => x.id === id);
  if (!m) throw new Error(`Unbekanntes Mandat: ${id}`);
  return m;
}

function freeCompanies(g: GameState, exclude: (string | null)[] = []) {
  const busy = new Set([
    ...g.events.filter((e) => !e.published && e.companyId).map((e) => e.companyId!),
    ...g.mandates.filter((m) => m.status === 'aktiv' || m.status === 'angebot').flatMap((m) => [m.companyId, m.clientCompanyId]),
  ]);
  return stocks(g).filter((c) => !busy.has(c.id) && !exclude.includes(c.id));
}

const round = (v: number) => Math.round(v / 1000) * 1000;

/** Erzeugt eine Anfrage. Gibt null zurück, wenn gerade nichts passt. */
export function offerMandate(g: GameState, kind?: MandateKind): Mandate | null {
  const k: MandateKind =
    kind ??
    (g.firm.repShadow >= 25 && rand(g) < 0.12 + g.firm.repShadow / 600
      ? 'schatten'
      : // Übernahmen vertraut man erst Kanzleien mit etwas Ruf an.
        pick(g, (g.firm.repPublic >= 20 ? ['beratung', 'beratung', 'sanierung', 'gutachten', 'gutachten'] : ['sanierung', 'gutachten', 'gutachten']) as MandateKind[]));
  const fee = round(FEES[k][g.firm.stage] * between(g, 0.7, 1.3) * (0.8 + g.firm.repPublic / 250));
  const base = { id: newId(g, 'a'), kind: k, fee, offerUntil: g.day + OFFER_DAYS, startDay: -1, dueDay: -1, status: 'angebot' as const, eventId: null, conflicts: [], bluffed: false };

  if (k === 'beratung') {
    const pool = freeCompanies(g);
    if (pool.length < 2) return null;
    const target = pick(g, pool);
    const buyer = pick(g, pool.filter((c) => c.id !== target.id));
    return push(g, {
      ...base,
      client: buyer.name,
      clientCompanyId: buyer.id,
      companyId: target.id,
      days: intBetween(g, 8, 14),
      summary: `${buyer.name} will ${target.name} übernehmen und braucht eine Bewertung und eine Strategie für das Angebot.`,
    });
  }
  if (k === 'sanierung') {
    const pool = freeCompanies(g).sort((a, b) => a.price / a.fair - b.price / b.fair);
    if (!pool.length) return null;
    const c = pick(g, pool.slice(0, 5));
    return push(g, {
      ...base,
      client: c.name,
      clientCompanyId: c.id,
      companyId: c.id,
      days: intBetween(g, 12, 20),
      summary: `${c.name} verliert Kunden und Geld. ${c.ceo} sucht jemanden, der aufräumt, bevor die Banken es tun.`,
    });
  }
  if (k === 'gutachten') {
    const c = pick(g, stocks(g));
    const client = pick(g, people.privateClients.slice(0, 1).concat(['Ein Pensionsfonds aus Ohio', 'Die Hausbank von ' + c.name, 'Ein Konsortium aus Boston']));
    return push(g, {
      ...base,
      client,
      clientCompanyId: null,
      companyId: c.id,
      days: intBetween(g, 4, 7),
      summary: `${client} möchte eine unabhängige Bewertung von ${c.name}.`,
    });
  }
  const client = pick(g, people.privateClients.slice(1));
  return push(g, {
    ...base,
    client,
    clientCompanyId: null,
    companyId: null,
    days: intBetween(g, 3, 5),
    summary: `${client} möchte Gelder über „Beraterverträge“ umschichten. Die Unterlagen sind dünn, das Honorar ist es nicht.`,
  });
}

function push(g: GameState, m: Mandate): Mandate {
  g.mandates.unshift(m);
  addMail(g, m.client, `Anfrage: ${MANDATE_INFO[m.kind].label}`, `${m.summary}\n\nHonorar: ${m.fee.toLocaleString('de-DE')} $. Wir erwarten Ihre Antwort innerhalb von ${OFFER_DAYS} Tagen.\n\nDetails stehen unter Mandate.`);
  // alte, erledigte Mandate abschneiden
  const done = g.mandates.filter((x) => x.status !== 'angebot' && x.status !== 'aktiv');
  if (done.length > 30) {
    const drop = new Set(done.slice(30).map((x) => x.id));
    g.mandates = g.mandates.filter((x) => !drop.has(x.id));
  }
  return m;
}

/** Interessenkonflikte: eigene Positionen oder andere Mandate bei denselben Firmen */
export function conflictsOf(g: GameState, m: Mandate): string[] {
  const out: string[] = [];
  const ids = [m.companyId, m.clientCompanyId].filter((x): x is string => !!x);
  for (const id of ids) {
    const p = g.positions[id];
    if (p && Math.abs(p.qty * company(g, id).price) > 25_000) out.push(`Die Kanzlei hält eine Position in ${company(g, id).name}.`);
    for (const o of g.mandates) {
      if (o.id === m.id || o.status !== 'aktiv') continue;
      if (o.companyId === id || o.clientCompanyId === id) out.push(`Du arbeitest schon für ein anderes Mandat rund um ${company(g, id).name}.`);
    }
  }
  return [...new Set(out)];
}

export function canAccept(g: GameState, m: Mandate): { ok: boolean; msg: string } {
  if (m.status !== 'angebot') return { ok: false, msg: 'Die Anfrage ist nicht mehr offen.' };
  const req = MANDATE_INFO[m.kind].requires;
  if (req && !hasRole(g, req)) return { ok: false, msg: `Dafür brauchst du einen ${ROLE_LABEL[req]} im Team.` };
  const active = g.mandates.filter((x) => x.status === 'aktiv').length;
  const cap = 2 + g.firm.stage;
  if (active >= cap) return { ok: false, msg: `Mehr als ${cap} Mandate gleichzeitig schafft die Kanzlei nicht.` };
  return { ok: true, msg: '' };
}

/** Nimmt ein Mandat an; feeFactor kommt aus der Verhandlung. */
export function acceptMandate(g: GameState, id: string, feeFactor = 1, bluffed = false): { ok: boolean; msg: string } {
  const m = mandate(g, id);
  const check = canAccept(g, m);
  if (!check.ok) return check;
  m.conflicts = conflictsOf(g, m);
  m.fee = round(m.fee * feeFactor);
  m.status = 'aktiv';
  m.startDay = g.day;
  m.dueDay = g.day + m.days;
  m.bluffed = bluffed;

  if (m.kind === 'beratung' && m.companyId) {
    const ev = scheduleEvent(g, { companyId: m.companyId, kind: 'uebernahme', sign: 1, days: m.days });
    m.eventId = ev?.id ?? null;
  } else if (m.kind === 'sanierung' && m.companyId) {
    const chance = successChance(g, m);
    const ok = rand(g) < chance;
    const ev = ok
      ? scheduleEvent(g, { companyId: m.companyId, kind: 'zahlen', sign: 1, days: m.days, scale: 1.4 })
      : scheduleEvent(g, { companyId: m.companyId, kind: 'gewinnwarnung', sign: -1, days: m.days });
    m.eventId = ev?.id ?? null;
  } else if (m.kind === 'schatten') {
    staffWitness(g, 2);
  }
  if (m.conflicts.length) staffWitness(g, 1);
  return { ok: true, msg: `Mandat angenommen: ${MANDATE_INFO[m.kind].label} für ${m.client}.` };
}

export function successChance(g: GameState, m: Mandate): number {
  if (m.kind === 'sanierung') return Math.min(0.92, 0.3 + 0.45 * power(g, 'restructurer'));
  if (m.kind === 'gutachten') return Math.min(0.97, 0.7 + 0.3 * power(g, 'analyst'));
  return 1;
}

export function declineMandate(g: GameState, id: string): void {
  const m = mandate(g, id);
  if (m.status === 'angebot') m.status = 'abgelehnt';
}

/** War der Spieler beim Handel mit dieser Meldung durch ein Mandat eingeweiht? */
export const mandateFor = (g: GameState, eventId: string) => g.mandates.find((m) => m.eventId === eventId && m.status !== 'angebot');

function complete(g: GameState, m: Mandate): void {
  const ev = m.eventId ? g.events.find((e) => e.id === m.eventId) : null;
  let success = true;
  if (m.kind === 'sanierung') success = ev ? ev.impact > 0 : rand(g) < successChance(g, m);
  if (m.kind === 'gutachten') success = rand(g) < successChance(g, m);

  let fee = m.fee;
  const lines: string[] = [];
  if (m.kind === 'sanierung') fee = success ? m.fee * 1.5 : m.fee * 0.5;

  if (m.kind === 'beratung') {
    addRep(g, 1.5);
    lines.push('Der Deal ist verkündet. Der Mandant ist zufrieden.');
  } else if (m.kind === 'sanierung') {
    addRep(g, success ? 3 : -3);
    lines.push(success ? 'Die Sanierung greift. Erfolgsbonus inklusive.' : 'Die Sanierung ist gescheitert. Es gibt nur das halbe Honorar.');
  } else if (m.kind === 'gutachten') {
    addRep(g, success ? 1 : -2);
    lines.push(success ? 'Das Gutachten überzeugt.' : 'Im Gutachten steckt ein peinlicher Rechenfehler. Bezahlt wird trotzdem, aber man redet darüber.');
  } else {
    addRep(g, 0, 6);
    addSuspicion(g, 8);
    lines.push('Das Geld ist geflossen. Niemand hat Fragen gestellt, noch nicht.');
  }

  // Interessenkonflikte können auffliegen.
  const shield = 1 - 0.4 * Math.min(1, power(g, 'lawyer'));
  for (const c of m.conflicts) {
    if (rand(g) < 0.25 * shield) {
      fee *= 0.5;
      addRep(g, -8);
      addSuspicion(g, 5);
      lines.push(`Ein Interessenkonflikt ist aufgeflogen: ${c} Der Mandant kürzt das Honorar um die Hälfte.`);
      break;
    }
  }
  // Geprahlte Erfahrung, die sich als heiße Luft erweist
  if (m.bluffed && (!success || rand(g) < 0.2)) {
    addRep(g, -5);
    for (const l of g.lies) if (l.targetId === m.id) l.exposed = true;
    lines.push('Dazu kommt: Die Referenzen, mit denen du geworben hast, hat jemand nachgeprüft. Sie stimmen nicht.');
  }

  fee = round(fee);
  ownerCash(g, fee);
  m.fee = fee;
  m.status = success ? 'erfolg' : 'gescheitert';
  if (success) g.career.stats.mandates += 1;
  addMail(g, m.client, `Abschluss: ${MANDATE_INFO[m.kind].label}`, `${lines.join('\n\n')}\n\nÜberwiesen: ${fee.toLocaleString('de-DE')} $.`);
}

/** Täglich: Anfragen erzeugen, Fristen prüfen, Zwischenberichte, Abschlüsse. */
export function dailyMandates(g: GameState): void {
  for (const m of g.mandates) {
    if (m.status === 'angebot' && g.day > m.offerUntil) m.status = 'verfallen';
    if (m.status !== 'aktiv') continue;
    // Zwischenbericht bei Sanierungen: ein Hinweis, der meistens stimmt
    if (m.kind === 'sanierung' && g.day === m.startDay + Math.floor(m.days / 2)) {
      const ev = g.events.find((e) => e.id === m.eventId);
      const good = ev ? ev.impact > 0 : true;
      const says = rand(g) < 0.8 ? good : !good;
      addMail(
        g,
        'Team Sanierung',
        `Zwischenstand ${m.client}`,
        says
          ? 'Die Kostensenkungen greifen schneller als gedacht. Die Banken sind an Bord. Das sieht gut aus.'
          : 'Ehrlich gesagt: Es läuft schlecht. Zwei Großkunden springen ab, und der Vorstand blockiert.',
      );
    }
    // einen Tag nach der Meldung abrechnen
    if (g.day > m.dueDay) complete(g, m);
  }
  const open = g.mandates.filter((m) => m.status === 'angebot').length;
  if (open < MAX_OFFERS && rand(g) < 0.12 + g.firm.repPublic / 400) offerMandate(g);
}
