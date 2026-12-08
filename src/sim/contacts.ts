import { addRep, ownerCash, power } from './firm';
import { addMail } from './log';
import { company, stocks } from './market';
import { clamp, intBetween, newId, pick, rand } from './rng';
import { addSuspicion } from './suspicion';
import type { Activity, Contact, GameState, MarketEvent, Tip } from './types';

export const ACTIVITIES: Record<Activity, { label: string; cost: number; line: string }> = {
  golf: { label: 'Golfrunde', cost: 2500, line: '18 Loch im Westchester Country Club' },
  oper: { label: 'Opernabend', cost: 1800, line: 'Logenplätze in der Metropolitan Opera' },
  wein: { label: 'Weinprobe', cost: 3000, line: 'Seltene Jahrgänge in einem Club in Tribeca' },
  dinner: { label: 'Geschäftsessen', cost: 900, line: 'Steakhouse in Midtown' },
  kunst: { label: 'Kunstauktion', cost: 4000, line: 'Vorbesichtigung bei einer Auktion in der Upper East Side' },
};

/** Termine pro Tag */
export const APPOINTMENTS_PER_DAY = 2;
/** Netzwerker im Team schaffen zusätzliche Termine. */
export function appointmentsPerDay(g: GameState): number {
  if (g.life && g.day < g.life.awayUntil) return 0;
  const n = APPOINTMENTS_PER_DAY + Math.floor(Math.min(1.5, power(g, 'networker')) * 1.4);
  // Wer ausgebrannt ist, schafft weniger.
  return g.life && g.life.stress >= 75 ? Math.max(1, n - 1) : n;
}

/** Mindestbeziehung, um um einen Tipp zu bitten */
export const TIP_MIN_RELATIONSHIP = 35;
/** Mindestbeziehung, um Informationen zu kaufen */
export const BUY_MIN_RELATIONSHIP = 15;
/** Tage zwischen zwei Bitten an denselben Kontakt */
export const ASK_COOLDOWN = 3;

export interface ContactResult {
  ok: boolean;
  msg: string;
  tip?: Tip;
}

export function contact(g: GameState, id: string): Contact {
  const c = g.contacts.find((x) => x.id === id);
  if (!c) throw new Error(`Unbekannter Kontakt: ${id}`);
  return c;
}

export function relationshipLabel(r: number): string {
  if (r >= 80) return 'enger Vertrauter';
  if (r >= 60) return 'guter Freund';
  if (r >= 35) return 'vertraut';
  if (r >= 15) return 'bekannt';
  return 'kennt dich kaum';
}

/** Ein Treffen stärkt die Beziehung, mehr noch, wenn die Aktivität dem Kontakt gefällt. */
/** Wer auf die Yacht einlädt oder Kunst zeigen kann, beeindruckt mehr. */
function luxuryBonus(g: GameState): number {
  const own = new Set((g.life?.properties ?? []).map((p) => p.id));
  return (own.has('yacht') ? 0.3 : 0) + (own.has('kunst') ? 0.1 : 0) + (own.has('villa') ? 0.1 : 0);
}

export function meet(g: GameState, id: string, activity: Activity): ContactResult {
  const c = contact(g, id);
  const a = ACTIVITIES[activity];
  if (g.appointmentsLeft <= 0) return { ok: false, msg: 'Heute sind keine Termine mehr frei.' };
  if (c.lastMet === g.day) return { ok: false, msg: `Du hast ${c.name} heute schon getroffen.` };
  if (g.cash < a.cost) return { ok: false, msg: 'Dafür fehlt das Geld.' };
  ownerCash(g, -a.cost);
  g.appointmentsLeft -= 1;
  c.lastMet = g.day;
  const liked = c.likes === activity;
  const gain = (4 + (liked ? 10 : 0) + rand(g) * 3) * (1 - c.relationship / 150) * (1 + 0.4 * Math.min(1, power(g, 'networker'))) * (1 + luxuryBonus(g));
  c.relationship = clamp(c.relationship + gain, 0, 100);
  const firstTime = !c.likesKnown;
  c.likesKnown = true;
  const pref = firstTime && !liked ? ` Nebenbei erfährst du: ${c.name.split(' ')[0]} mag am liebsten ${ACTIVITIES[c.likes].label}.` : '';
  return {
    ok: true,
    msg: liked
      ? `${a.label} mit ${c.name}: ein voller Erfolg. Die Beziehung wächst deutlich.${pref}`
      : `${a.label} mit ${c.name}: ein angenehmer Abend.${pref}`,
  };
}

function knownEvents(g: GameState, c: Contact): MarketEvent[] {
  return g.events.filter((e) => {
    if (e.published) return false;
    if (c.kinds.length > 0 && !c.kinds.includes(e.kind)) return false;
    if (e.kind === 'zins') return c.kinds.includes('zins');
    return e.companyId !== null && c.sectors.includes(company(g, e.companyId).sector);
  });
}

function makeTip(g: GameState, c: Contact, ev: MarketEvent | null, paid: boolean): Tip {
  let tip: Tip;
  if (ev) {
    tip = {
      id: newId(g, 't'),
      contactId: c.id,
      eventId: ev.id,
      companyId: ev.companyId,
      direction: ev.impact >= 0 ? 1 : -1,
      text: ev.tipText,
      credibility: Math.round(clamp(45 + c.relationship * 0.35 + c.reliability * 15 + (paid ? 5 : 0), 10, 95)),
      day: g.day,
      expiresDay: ev.publishDay,
      paid,
    };
  } else {
    // Ein unzuverlässiger Kontakt erfindet etwas.
    const pool = stocks(g).filter((x) => c.sectors.includes(x.sector));
    const target = pick(g, pool.length ? pool : stocks(g));
    const dir: 1 | -1 = rand(g) < 0.5 ? 1 : -1;
    tip = {
      id: newId(g, 't'),
      contactId: c.id,
      eventId: null,
      companyId: target.id,
      direction: dir,
      text: dir > 0 ? `Bei ${target.name} kommt bald eine richtig gute Nachricht.` : `${target.name} steht vor schlechten Nachrichten.`,
      credibility: Math.round(clamp(30 + c.relationship * 0.3, 10, 70)),
      day: g.day,
      expiresDay: g.day + intBetween(g, 5, 10),
      paid,
    };
  }
  g.tips.push(tip);
  addMail(g, c.name, `Unter uns: ${tip.companyId ? company(g, tip.companyId).name : 'die Zinsen'}`, `${tip.text}\n\nDas hast du nicht von mir.`, tip.id);
  return tip;
}

/** Um einen Tipp bitten: kostet nichts außer einem Gefallen, den du schuldest. */
export function askTip(g: GameState, id: string): ContactResult {
  const c = contact(g, id);
  if (c.relationship < TIP_MIN_RELATIONSHIP)
    return { ok: false, msg: `${c.name} kennt dich noch nicht gut genug (Beziehung ab ${TIP_MIN_RELATIONSHIP}).` };
  if (g.day - c.lastAsked < ASK_COOLDOWN) return { ok: false, msg: `Du hast ${c.name} gerade erst gefragt. Lass etwas Zeit vergehen.` };
  c.lastAsked = g.day;
  // Der allererste Tipp klappt immer, damit die Einführung funktioniert.
  const firstEver = g.tips.every((t) => t.contactId === null);

  // Wer im Hinterzimmer einen Namen hat, bekommt eher eine Antwort.
  if (!firstEver && rand(g) > c.relationship / 100 + 0.4 + g.firm.repShadow / 250) {
    c.relationship = clamp(c.relationship - 4, 0, 100);
    return { ok: false, msg: `${c.name} weicht aus: „Darüber kann ich nicht reden.“ Die Beziehung leidet etwas.` };
  }
  const events = knownEvents(g, c);
  const truthful = firstEver || rand(g) < c.reliability;
  if (events.length === 0 || !truthful) {
    if (!truthful || rand(g) < 0.25) {
      c.favors -= 1;
      const tip = makeTip(g, c, null, false);
      return { ok: true, msg: `${c.name} erzählt dir etwas. Prüfe, wie glaubwürdig es ist.`, tip };
    }
    return { ok: false, msg: `${c.name} weiß gerade nichts Konkretes.` };
  }
  c.favors -= 1;
  c.relationship = clamp(c.relationship - 2, 0, 100);
  const tip = makeTip(g, c, pick(g, events), false);
  addRep(g, 0, 0.5);
  return { ok: true, msg: `${c.name} hat dir etwas verraten. Du schuldest jetzt einen Gefallen.`, tip };
}

/** Informationen kaufen: zuverlässiger, aber Zahlungen hinterlassen Spuren. */
export function buyInfo(g: GameState, id: string): ContactResult {
  const c = contact(g, id);
  if (c.price <= 0) return { ok: false, msg: `${c.name} verkauft keine Informationen.` };
  if (c.relationship < BUY_MIN_RELATIONSHIP)
    return { ok: false, msg: `${c.name} vertraut dir noch nicht (Beziehung ab ${BUY_MIN_RELATIONSHIP}).` };
  if (g.day - c.lastAsked < ASK_COOLDOWN) return { ok: false, msg: `Du hast ${c.name} gerade erst gefragt.` };
  if (g.cash < c.price) return { ok: false, msg: 'Dafür fehlt das Geld.' };
  c.lastAsked = g.day;
  ownerCash(g, -c.price);
  addSuspicion(g, 4 * (1.5 - c.discretion));
  addRep(g, 0, 1.5);
  const events = knownEvents(g, c);
  if (events.length === 0 || rand(g) > c.reliability) {
    if (events.length === 0 && rand(g) < 0.6) {
      ownerCash(g, c.price * 0.5);
      return { ok: false, msg: `${c.name} hat gerade nichts und gibt dir die Hälfte zurück. Die Zahlung bleibt trotzdem in den Büchern.` };
    }
    const tip = makeTip(g, c, null, true);
    return { ok: true, msg: `Gekauft. ${c.name} liefert eine Information.`, tip };
  }
  const tip = makeTip(g, c, pick(g, events), true);
  return { ok: true, msg: `Gekauft. ${c.name} liefert eine Information.`, tip };
}

/** Legal: eigene Bilanzanalyse schätzt den fairen Wert, mit etwas Unschärfe. */
export const ANALYSIS_COST = 5000;

/** Eigene Analysten machen die Analyse günstiger und genauer. */
export const analysisCost = (g: GameState) => Math.round(ANALYSIS_COST * (1 - 0.6 * Math.min(1, power(g, 'analyst'))));

export function analyse(g: GameState, companyId: string): ContactResult {
  const cost = analysisCost(g);
  if (g.cash < cost) return { ok: false, msg: 'Dafür fehlt das Geld.' };
  ownerCash(g, -cost);
  const c = company(g, companyId);
  const noise = 1 + (rand(g) - 0.5) * 0.16 * (1 - 0.6 * Math.min(1, power(g, 'analyst')));
  c.analysis = { day: g.day, value: c.fair * noise };
  return { ok: true, msg: `Bilanzanalyse für ${c.name} fertig: fairer Wert etwa ${c.analysis.value.toFixed(2)} $.` };
}
