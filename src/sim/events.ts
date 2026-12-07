import { TICKS_PER_DAY } from './calendar';
import data from '../data/events.json';
import { addMail, addNews, fill } from './log';
import { RATE_SENSITIVITY, applyImpact, company } from './market';
import { between, intBetween, newId, pick, rand, weighted } from './rng';
import { checkInsiderTrading } from './suspicion';
import type { Company, EventKind, GameState, MarketEvent, Sector, Tip } from './types';

interface Template {
  kind: EventKind;
  sectors: Sector[];
  min: number;
  max: number;
  weight: number;
  pos?: string[];
  neg?: string[];
  tipPos?: string;
  tipNeg?: string;
}

const TEMPLATES = data.templates as Template[];

export const KIND_LABEL: Record<EventKind, string> = {
  uebernahme: 'Übernahme',
  gewinnwarnung: 'Gewinnwarnung',
  zahlen: 'Starke Zahlen',
  zulassung: 'Zulassung',
  ablehnung: 'Ablehnung',
  staatsauftrag: 'Staatsauftrag',
  skandal: 'Skandal',
  vorstand: 'Vorstandswechsel',
  zins: 'Zinsentscheidung',
};

/** Plant ein künftiges Ereignis. Es wird erst nach 3 bis 12 Tagen öffentlich. */
export function scheduleEvent(
  g: GameState,
  opts: { companyId?: string; kind?: EventKind; minDays?: number; days?: number; sign?: 1 | -1; scale?: number } = {},
): MarketEvent | null {
  let target: Company | null = opts.companyId ? company(g, opts.companyId) : pick(g, g.companies);
  const fits = TEMPLATES.filter(
    (t) =>
      (!opts.kind || t.kind === opts.kind) &&
      !(opts.companyId && t.kind === 'zins') &&
      (!opts.sign || (opts.sign > 0 ? t.max > 0 : t.min < 0)) &&
      (t.kind === 'zins' || t.sectors.length === 0 || t.sectors.includes(target!.sector)),
  );
  if (fits.length === 0) return null;
  const tpl = weighted(g, fits);
  if (tpl.kind === 'zins') {
    if (g.events.some((e) => e.kind === 'zins' && !e.published)) return null;
    target = null;
  } else if (g.events.some((e) => e.companyId === target!.id && !e.published)) {
    return null; // pro Firma nur ein offenes Ereignis
  }

  let impact = between(g, tpl.min, tpl.max);
  if (opts.sign) impact = opts.sign * Math.abs(impact);
  impact *= opts.scale ?? 1;
  if (Math.abs(impact) < 0.02) impact = impact < 0 ? -0.02 : 0.02;
  const name = target ? target.name : '';
  const headlines = impact >= 0 ? tpl.pos : tpl.neg;
  const tipText = (impact >= 0 ? tpl.tipPos : tpl.tipNeg) ?? '';
  const minDays = opts.minDays ?? 3;
  const ev: MarketEvent = {
    id: newId(g, 'e'),
    kind: tpl.kind,
    companyId: target ? target.id : null,
    impact,
    createdDay: g.day,
    publishDay: opts.days !== undefined ? g.day + opts.days : g.day + intBetween(g, minDays, minDays + 9),
    publishTick: intBetween(g, 2, TICKS_PER_DAY - 5),
    headline: fill(pick(g, headlines ?? ['{name} sorgt für Schlagzeilen']), name),
    tipText: fill(tipText, name),
    published: false,
  };
  g.events.push(ev);
  return ev;
}

/** Veröffentlicht fällige Ereignisse: Kurs springt, Meldung erscheint, Aufsicht prüft. */
export function publishDue(g: GameState): MarketEvent[] {
  const due = g.events.filter((e) => !e.published && e.publishDay === g.day && e.publishTick === g.tick);
  for (const ev of due) {
    ev.published = true;
    const tone = ev.impact >= 0 ? 1 : -1;
    if (ev.companyId) {
      applyImpact(company(g, ev.companyId), ev.impact);
      addNews(g, ev.headline, ev.companyId, tone);
      checkInsiderTrading(g, ev);
    } else {
      for (const c of g.companies) applyImpact(c, ev.impact * RATE_SENSITIVITY[c.sector]);
      g.sentiment = Math.max(-1, Math.min(1, g.sentiment + tone * 0.4));
      addNews(g, ev.headline, null, tone);
    }
  }
  // Veröffentlichte Ereignisse nach 30 Tagen vergessen, damit der Spielstand klein bleibt.
  g.events = g.events.filter((e) => !e.published || g.day - e.publishDay < 30);
  return due;
}

/** Tägliches Rauschen: neue Ereignisse planen, Gerüchte und falsche Tipps streuen. */
export function dailyEvents(g: GameState): void {
  if (rand(g) < 0.6) scheduleEvent(g);
  if (rand(g) < 0.25) scheduleEvent(g);

  if (rand(g) < 0.5) {
    const c = pick(g, g.companies);
    addNews(g, fill(pick(g, data.rumors), c.name), c.id, 0);
  }
  if (rand(g) < 0.35) addNews(g, pick(g, data.flavor), null, 0);

  // Rivalen streuen gelegentlich falsche Tipps, um die Kanzlei in eine Falle zu locken.
  if (g.day > 3 && rand(g) < 0.07) {
    const c = pick(g, g.companies);
    const f = pick(g, data.falseTips);
    const tip: Tip = {
      id: newId(g, 't'),
      contactId: null,
      eventId: null,
      companyId: c.id,
      direction: f.dir as 1 | -1,
      text: fill(f.text, c.name),
      credibility: intBetween(g, 20, 45),
      day: g.day,
      expiresDay: g.day + 10,
      paid: false,
    };
    g.tips.push(tip);
    addMail(g, 'Unbekannter Absender', `Hinweis zu ${c.name}`, `${tip.text}\n\nKein Name, keine Rückfragen.`, tip.id);
  }
}

export function expireTips(g: GameState): void {
  g.tips = g.tips.filter((t) => g.day - t.expiresDay < 20);
}
