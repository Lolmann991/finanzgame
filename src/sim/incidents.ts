import data from '../data/incidents.json';
import { addRep, ownerCash } from './firm';
import { addMail } from './log';
import { scheduleEvent } from './events';
import { clamp, pick, rand, weighted } from './rng';
import { addSuspicion } from './suspicion';
import type { GameState, Mail } from './types';

interface Effects {
  cash?: number;
  repPublic?: number;
  repShadow?: number;
  suspicion?: number;
  loyalty?: number;
  trust?: number;
  contacts?: number;
  rivalHostility?: number;
  tip?: number;
  stress?: number;
  family?: number;
  press?: number;
}

interface Option {
  label: string;
  result: string;
  fx?: Effects;
  risk?: { chance: number; text: string; fx: Effects };
}

interface Cond {
  minStage?: number;
  minShadow?: number;
  minRep?: number;
  minSusLevel?: number;
  maxSusLevel?: number;
  minStaff?: number;
  minHits?: number;
  investors?: boolean;
  /** nur mit Familie */
  family?: boolean;
  minStress?: number;
  minPress?: number;
  /** braucht ein eigenes Medium */
  media?: boolean;
}

export interface Incident {
  id: string;
  from: string;
  subject: string;
  text: string;
  weight: number;
  cond?: Cond;
  options: Option[];
}

export const INCIDENTS = data as unknown as Incident[];
/** Geldbeträge wachsen mit der Kanzlei */
const SCALE = [1, 2.5, 8, 30, 100];
const CHANCE = 0.22;
/** Tage bis zur automatischen Entscheidung */
const DECIDE_DAYS = 4;

export const scale = (g: GameState) => SCALE[g.firm.stage];

function fits(g: GameState, i: Incident): boolean {
  const c = i.cond;
  if (g.seenIncidents.includes(i.id)) return false;
  if (!c) return true;
  if (c.minStage !== undefined && g.firm.stage < c.minStage) return false;
  if (c.minShadow !== undefined && g.firm.repShadow < c.minShadow) return false;
  if (c.minRep !== undefined && g.firm.repPublic < c.minRep) return false;
  if (c.minSusLevel !== undefined && g.suspicionLevel < c.minSusLevel) return false;
  if (c.maxSusLevel !== undefined && g.suspicionLevel > c.maxSusLevel) return false;
  if (c.minStaff !== undefined && g.staff.length < c.minStaff) return false;
  if (c.minHits !== undefined && g.hits.length < c.minHits) return false;
  if (c.investors && !g.investors.some((x) => x.status === 'investiert')) return false;
  if (c.family && g.life.divorced) return false;
  if (c.minStress !== undefined && g.life.stress < c.minStress) return false;
  if (c.minPress !== undefined && g.life.press < c.minPress) return false;
  if (c.media && g.media.length === 0) return false;
  return true;
}

/** Schickt ein Ereignis mit Entscheidung als Mail. */
export function triggerIncident(g: GameState, id?: string): Mail | null {
  const pool = INCIDENTS.filter((i) => (id ? i.id === id : fits(g, i)));
  if (!pool.length) return null;
  const inc = weighted(g, pool);
  g.seenIncidents.push(inc.id);
  // Nach einer Weile darf sich ein Ereignis wiederholen.
  if (g.seenIncidents.length > 30) g.seenIncidents.shift();
  const mail = addMail(g, inc.from, inc.subject, inc.text);
  mail.choice = { incidentId: inc.id, options: inc.options.map((o) => o.label), chosen: null, until: g.day + DECIDE_DAYS };
  return mail;
}

function apply(g: GameState, fx: Effects): string[] {
  const notes: string[] = [];
  if (fx.cash) {
    const v = Math.round(fx.cash * scale(g));
    ownerCash(g, v);
    notes.push(`${v > 0 ? '+' : '−'}${Math.abs(v).toLocaleString('de-DE')} $`);
  }
  if (fx.repPublic || fx.repShadow) addRep(g, fx.repPublic ?? 0, fx.repShadow ?? 0);
  if (fx.repPublic) notes.push(`Ruf ${fx.repPublic > 0 ? '+' : ''}${fx.repPublic}`);
  if (fx.repShadow) notes.push(`Hinterzimmer ${fx.repShadow > 0 ? '+' : ''}${fx.repShadow}`);
  if (fx.suspicion) {
    addSuspicion(g, fx.suspicion);
    notes.push(`Verdacht ${fx.suspicion > 0 ? '+' : ''}${fx.suspicion}`);
  }
  if (fx.loyalty) {
    for (const e of g.staff) e.loyalty = clamp(e.loyalty + fx.loyalty, 0, 100);
    if (g.staff.length) notes.push(`Loyalität ${fx.loyalty > 0 ? '+' : ''}${fx.loyalty}`);
  }
  if (fx.trust) {
    for (const i of g.investors) if (i.status === 'investiert') i.trust = clamp(i.trust + fx.trust, 0, 100);
    notes.push(`Vertrauen der Investoren ${fx.trust > 0 ? '+' : ''}${fx.trust}`);
  }
  if (fx.contacts) {
    for (let k = 0; k < 3; k++) {
      const c = pick(g, g.contacts);
      c.relationship = clamp(c.relationship + fx.contacts, 0, 100);
    }
    notes.push(fx.contacts > 0 ? 'Kontakte gestärkt' : 'Kontakte verärgert');
  }
  if (fx.stress) {
    g.life.stress = clamp(g.life.stress + fx.stress, 0, 100);
    notes.push(`Stress ${fx.stress > 0 ? '+' : ''}${fx.stress}`);
  }
  if (fx.family && !g.life.divorced) {
    g.life.family = clamp(g.life.family + fx.family, 0, 100);
    notes.push(`Familie ${fx.family > 0 ? '+' : ''}${fx.family}`);
  }
  if (fx.press) {
    g.life.press = clamp(g.life.press + fx.press, 0, 100);
    notes.push(`Presse ${fx.press > 0 ? '+' : ''}${fx.press}`);
  }
  if (fx.rivalHostility) for (const r of g.rivals) r.hostility = clamp(r.hostility + fx.rivalHostility, 0, 100);
  if (fx.tip) {
    const ev = scheduleEvent(g, { kind: 'zahlen', minDays: 3 });
    if (ev) {
      const t = {
        id: `t${++g.nextId}`,
        contactId: null,
        eventId: ev.id,
        companyId: ev.companyId,
        direction: (ev.impact >= 0 ? 1 : -1) as 1 | -1,
        text: ev.tipText || `Die Zahlen von ${ev.companyId} werden ${ev.impact >= 0 ? 'stark' : 'schwach'}.`,
        credibility: 85,
        day: g.day,
        expiresDay: ev.publishDay,
        paid: true,
      };
      g.tips.push(t);
      addMail(g, 'Anonym', 'Die Zahlen', `${t.text}\n\nVernichte diese Mail.`, t.id);
    }
  }
  return notes;
}

/** Der Spieler entscheidet sich für eine Option. */
export function decide(g: GameState, mailId: string, option: number): string {
  const mail = g.mails.find((m) => m.id === mailId);
  if (!mail?.choice || mail.choice.chosen !== null) return '';
  const inc = INCIDENTS.find((i) => i.id === mail.choice!.incidentId);
  const opt = inc?.options[option];
  if (!opt) return '';
  mail.choice.chosen = option;
  const lines = [opt.result];
  const notes = apply(g, opt.fx ?? {});
  if (opt.risk && rand(g) < opt.risk.chance) {
    lines.push(opt.risk.text);
    notes.push(...apply(g, opt.risk.fx));
  }
  mail.choice.result = lines.join(' ') + (notes.length ? ` (${notes.join(', ')})` : '');
  return mail.choice.result;
}

export function dailyIncidents(g: GameState): void {
  // Wer nicht entscheidet, für den entscheidet die letzte Option, meist „nichts tun“.
  for (const m of g.mails) {
    if (m.choice && m.choice.chosen === null && g.day > m.choice.until) decide(g, m.id, m.choice.options.length - 1);
  }
  if (g.day >= 3 && rand(g) < CHANCE) triggerIncident(g);
}
