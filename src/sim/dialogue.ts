import lines from '../data/dialogue.json';
import { ROLE_LABEL, addRep, annualized, fundReturn, stage } from './firm';
import { money, pct } from './format';
import { PROFILES, invest, investor, maxInvestment } from './investors';
import { MANDATE_INFO, acceptMandate, canAccept, mandate } from './mandates';
import { between, clamp, newId, pick, rand } from './rng';
import { TRAITS, canHire, candidate, hire } from './staff';
import type { Answer, Dialogue, DialogueKind, GameState, Lie, MandateKind, Trait } from './types';

// Gespräche als kleine Verhandlung: drei Runden, fünf Arten zu antworten.
// Jede Antwort schiebt den Verhandlungsbalken; liegt er am Ende über der Schwelle, gibt es eine Zusage.
// Übertreibungen bringen viel, werden aber als Lüge gespeichert und können später auffliegen.

export const ANSWER_LABEL: Record<Answer, string> = {
  fakten: 'Fakten',
  charme: 'Charme',
  bluff: 'Übertreiben',
  druck: 'Druck machen',
  angebot: 'Entgegenkommen',
};

export const ANSWER_HINT: Record<Answer, string> = {
  fakten: 'Wirkt so gut wie deine echten Zahlen.',
  charme: 'Sicher, aber nicht stark.',
  bluff: 'Stark, wird aber als Lüge gespeichert und kann sofort oder später auffliegen.',
  druck: 'Stark bei harten Typen, gefährlich bei vorsichtigen. Stärkt den Ruf im Hinterzimmer.',
  angebot: 'Wirkt fast immer, kostet dich aber: mehr Rendite, mehr Gehalt oder weniger Honorar.',
};

const ANSWERS: Answer[] = ['fakten', 'charme', 'bluff', 'druck', 'angebot'];
const BASE: Record<Answer, number> = { fakten: 8, charme: 9, bluff: 18, druck: 15, angebot: 14 };
const ROUNDS = 3;

interface Persona {
  likes: Answer[];
  dislikes: Answer[];
  skepticism: number;
  hint: string;
}

const HIRE_PERSONA: Record<Trait, Omit<Persona, 'hint'>> = {
  ehrgeizig: { likes: ['angebot', 'fakten'], dislikes: ['druck'], skepticism: 0.5 },
  loyal: { likes: ['charme', 'fakten'], dislikes: ['druck'], skepticism: 0.4 },
  gierig: { likes: ['angebot', 'bluff'], dislikes: ['charme'], skepticism: 0.3 },
  gewissenhaft: { likes: ['fakten'], dislikes: ['bluff', 'druck'], skepticism: 0.7 },
  redselig: { likes: ['charme'], dislikes: ['fakten'], skepticism: 0.3 },
  abgebrueht: { likes: ['druck', 'fakten'], dislikes: ['charme'], skepticism: 0.5 },
};

const MANDATE_PERSONA: Record<MandateKind, Persona> = {
  beratung: { likes: ['fakten', 'charme'], dislikes: ['druck'], skepticism: 0.6, hint: 'Ein Vorstand will Kompetenz sehen. Druck kommt schlecht an.' },
  sanierung: { likes: ['fakten', 'druck'], dislikes: ['charme'], skepticism: 0.5, hint: 'Die Lage ist ernst. Klare Worte zählen, Schmeichelei nicht.' },
  gutachten: { likes: ['fakten'], dislikes: ['bluff'], skepticism: 0.7, hint: 'Prüfer lieben Zahlen und hassen Übertreibungen.' },
  schatten: { likes: ['druck', 'charme'], dislikes: ['fakten'], skepticism: 0.2, hint: 'Hier will niemand Details hören. Selbstbewusstsein zählt.' },
};

export function persona(g: GameState, d: Pick<Dialogue, 'kind' | 'targetId'>): Persona {
  if (d.kind === 'pitch') {
    const p = PROFILES[investor(g, d.targetId).profile];
    return { likes: p.likes, dislikes: p.dislikes, skepticism: p.skepticism, hint: p.hint };
  }
  if (d.kind === 'hire') {
    const c = g.candidates.find((x) => x.id === d.targetId) ?? g.staff.find((x) => x.id === d.targetId);
    const t = c?.trait ?? 'loyal';
    return { ...HIRE_PERSONA[t], hint: TRAITS[t].text };
  }
  return MANDATE_PERSONA[mandate(g, d.targetId).kind];
}

const first = (name: string) => name.replace(/^(Sheikh|Dr\.) /, '').split(' ')[0];

function fill(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? `{${k}}`);
}

/** Wie gut die eigenen Zahlen sind, von −1 (peinlich) bis 1 (glänzend) */
function quality(g: GameState, d: Dialogue): number {
  if (d.kind === 'pitch') {
    const inv = investor(g, d.targetId);
    if (g.day < 20) return clamp((g.firm.repPublic - 20) / 40, -1, 1);
    return clamp((annualized(fundReturn(g), g.day) - inv.minReturn) / 0.15, -1, 1);
  }
  if (d.kind === 'hire') return clamp((g.firm.stage * 20 + g.firm.repPublic - 10) / 60, -1, 1);
  const m = mandate(g, d.targetId);
  return clamp((g.firm.repPublic - 25) / 40 + (MANDATE_INFO[m.kind].requires ? 0.3 : 0), -1, 1);
}

function vars(g: GameState, d: Dialogue): Record<string, string> {
  return { first: first(d.name), name: d.name, firm: g.firm.name, ret: pct(fundReturn(g)) };
}

function prepareOptions(g: GameState, d: Dialogue): void {
  const v = vars(g, d);
  const pool = lines.me[d.kind];
  d.options = ANSWERS.map((a) => {
    // Schon gesagte Sätze nicht wiederholen
    const fresh = pool[a].filter((t) => !d.log.some((l) => l.who === 'me' && l.text.startsWith(t.slice(0, 18))));
    const text = pick(g, fresh.length ? fresh : pool[a]);
    const extra: Record<string, string> = {};
    let value: number | undefined;
    if (d.kind === 'pitch') {
      extra.promise = `${Math.round((d.terms + 0.03) * 100)} %`;
      if (a === 'bluff') {
        const actual = g.day >= 20 ? annualized(fundReturn(g), g.day) : 0;
        value = Math.round((Math.max(actual, investor(g, d.targetId).minReturn) + between(g, 0.08, 0.16)) * 100) / 100;
        extra.claim = `${Math.round(value * 100)} %`;
      }
    } else if (d.kind === 'hire') {
      const c = candidate(g, d.targetId);
      extra.salary = money(a === 'angebot' ? d.terms + c.asks * 0.1 : d.terms);
    } else {
      const m = mandate(g, d.targetId);
      extra.fee = money(m.fee * Math.max(0.6, d.terms - 0.1));
    }
    return { answer: a, text: fill(text, { ...v, ...extra }), value };
  });
}

function priorLies(g: GameState, targetId: string): Lie[] {
  return g.lies.filter((l) => l.targetId === targetId);
}

/** Beginnt ein Gespräch. Kostet einen Termin. */
export function startDialogue(g: GameState, kind: DialogueKind, targetId: string): { ok: boolean; msg: string } {
  if (g.dialogue) return { ok: false, msg: 'Es läuft schon ein Gespräch.' };
  if (g.appointmentsLeft <= 0) return { ok: false, msg: 'Heute sind keine Termine mehr frei.' };
  let name = '';
  let subtitle = '';
  let bar = 0;
  let threshold = 60;
  let terms = 0;
  let open = '';
  if (kind === 'pitch') {
    const inv = investor(g, targetId);
    if (inv.status !== 'interessent' && inv.status !== 'investiert') return { ok: false, msg: `${inv.name} möchte nicht mehr mit dir reden.` };
    if (g.day < inv.retryDay) return { ok: false, msg: `${inv.name} hat erst wieder ab ${inv.retryDay - g.day} Tagen Zeit.` };
    if (maxInvestment(g, inv) < 10_000) return { ok: false, msg: `Bei deinem Ruf vertraut dir ${inv.name} kein weiteres Geld an.` };
    name = inv.name;
    subtitle = PROFILES[inv.profile].label;
    bar = 34 + g.firm.repPublic * 0.25 + (inv.status === 'investiert' ? inv.trust * 0.15 : 0);
    threshold = 62;
    terms = Math.max(inv.minReturn, inv.promised);
    open = lines.open[inv.profile];
  } else if (kind === 'hire') {
    const check = canHire(g);
    if (!check.ok) return check;
    const c = candidate(g, targetId);
    name = c.name;
    subtitle = `Bewerbung als ${ROLE_LABEL[c.role]} · ${TRAITS[c.trait].label}`;
    bar = 38 + g.firm.stage * 4 + g.firm.repPublic * 0.15;
    terms = Math.round((c.asks * 0.85) / 10) * 10;
    open = lines.open.hire;
  } else {
    const m = mandate(g, targetId);
    const check = canAccept(g, m);
    if (!check.ok) return check;
    name = m.client;
    subtitle = MANDATE_INFO[m.kind].label;
    bar = 40 + g.firm.repPublic * 0.3;
    terms = 1.2;
    open = lines.open.mandat;
  }
  g.appointmentsLeft -= 1;
  const d: Dialogue = { kind, targetId, name, subtitle, round: 0, maxRounds: ROUNDS, bar, threshold, log: [], last: null, terms, lies: 0, options: [], result: 'offen' };
  const v = vars(g, d);
  d.log.push({ who: 'them', text: fill(open, v) });

  // Wer schon einmal belogen wurde, vergisst das nicht.
  const lies = priorLies(g, targetId);
  const exposed = lies.filter((l) => l.exposed);
  if (exposed.length) {
    d.bar -= 15 * exposed.length;
    d.log.push({ who: 'them', text: fill(lines.remember, { ...v, claim: exposed[0].claim }) });
  } else if (lies.length) {
    d.log.push({ who: 'note', text: fill(lines.rememberQuiet, v) });
  }
  if (kind !== 'hire' && g.suspicionLevel >= 2) {
    d.bar -= 8;
    d.log.push({ who: 'them', text: lines.rumor });
  }
  d.bar = clamp(d.bar, 0, 100);
  prepareOptions(g, d);
  g.dialogue = d;
  return { ok: true, msg: '' };
}

function recordLie(g: GameState, d: Dialogue, claim: string, value: number, exposed: boolean): void {
  const kind = d.kind === 'pitch' ? 'rendite' : d.kind === 'hire' ? 'versprechen' : 'referenz';
  g.lies.unshift({
    id: newId(g, 'l'),
    day: g.day,
    targetKind: d.kind === 'pitch' ? 'investor' : d.kind === 'hire' ? 'staff' : 'client',
    targetId: d.targetId,
    targetName: d.name,
    kind,
    claim,
    value,
    dueDay: g.day + 30,
    exposed,
    resolved: false,
  });
  if (g.lies.length > 60) g.lies.length = 60;
}

/** Eine Antwort in der laufenden Runde */
export function answer(g: GameState, a: Answer): void {
  const d = g.dialogue;
  if (!d || d.result !== 'offen') return;
  const opt = d.options.find((o) => o.answer === a);
  if (!opt) return;
  const p = persona(g, d);
  const v = vars(g, d);
  d.log.push({ who: 'me', text: opt.text });

  let eff = a === 'fakten' ? 8 + 12 * quality(g, d) : BASE[a];
  let caught = false;
  if (a === 'bluff') {
    const chance = p.skepticism * 0.45 + 0.2 * priorLies(g, d.targetId).filter((l) => !l.resolved).length + d.lies * 0.15;
    caught = rand(g) < chance;
    d.lies += 1;
    recordLie(g, d, opt.text, opt.value ?? 0, caught);
  }
  if (caught) {
    eff = -20;
    if (d.kind !== 'hire') addRep(g, -2);
  } else {
    if (p.likes.includes(a)) eff *= 1.45;
    else if (p.dislikes.includes(a)) eff = -Math.abs(eff) * 0.6;
    if (a === d.last) eff *= 0.5;
    eff *= between(g, 0.8, 1.2);
  }
  if (a === 'druck') addRep(g, 0, 0.5);
  if (a === 'angebot') {
    if (d.kind === 'pitch') d.terms += 0.03;
    else if (d.kind === 'hire') d.terms = Math.round((d.terms + candidate(g, d.targetId).asks * 0.1) / 10) * 10;
    else d.terms = Math.max(0.6, d.terms - 0.1);
  }
  d.bar = clamp(d.bar + eff, 0, 100);
  d.last = a;
  const pool = caught ? lines.react.caught : eff >= 14 ? lines.react.great : eff >= 5 ? lines.react.good : eff >= 0 ? lines.react.flat : lines.react.bad;
  d.log.push({ who: 'them', text: fill(pick(g, pool), v) });
  d.round += 1;
  if (d.round >= d.maxRounds) concludeDialogue(g);
  else prepareOptions(g, d);
}

/** Das Gegenüber entscheidet jetzt. */
export function concludeDialogue(g: GameState): string {
  const d = g.dialogue;
  if (!d || d.result !== 'offen') return '';
  const yes = d.bar >= d.threshold;
  d.result = yes ? 'zusage' : 'absage';
  d.options = [];
  d.log.push({ who: 'them', text: lines.close[d.result][d.kind] });
  let msg = '';
  if (d.kind === 'pitch') {
    const inv = investor(g, d.targetId);
    if (yes) {
      const share = clamp(0.4 + (d.bar - d.threshold) / 50, 0.4, 1);
      msg = invest(g, inv.id, maxInvestment(g, inv) * share, d.terms).msg;
      inv.trust = clamp(inv.trust + (d.bar - d.threshold) / 2, 0, 100);
      // Nachlegen frühestens nach einem Monat
      inv.retryDay = g.day + 20;
    } else {
      inv.retryDay = g.day + 10;
      inv.trust = clamp(inv.trust - 5, 0, 100);
      msg = `${inv.name} sagt ab. Ein neuer Versuch ist frühestens in 10 Tagen möglich.`;
    }
  } else if (d.kind === 'hire') {
    const c = candidate(g, d.targetId);
    if (yes) {
      msg = hire(g, c.id, d.terms, (d.bar - d.threshold) / 3).msg;
    } else {
      c.refused = true;
      for (const l of g.lies) if (l.targetId === c.id) l.resolved = true;
      msg = `${c.name} nimmt ein anderes Angebot an.`;
    }
  } else {
    const m = mandate(g, d.targetId);
    if (yes) {
      msg = acceptMandate(g, m.id, d.terms, d.lies > 0).msg;
    } else {
      m.status = 'abgelehnt';
      msg = `${m.client} vergibt das Mandat an jemand anderen.`;
    }
  }
  d.log.push({ who: 'note', text: msg });
  return msg;
}

/** Gespräch vorzeitig verlassen: keine Zusage, aber auch kein Abbruch der Beziehung */
export function leaveDialogue(g: GameState): void {
  const d = g.dialogue;
  if (!d) return;
  if (d.result === 'offen' && d.kind === 'pitch') investor(g, d.targetId).retryDay = g.day + 3;
  if (d.result === 'offen' && d.kind === 'hire') for (const l of g.lies) if (l.targetId === d.targetId) l.resolved = true;
  g.dialogue = null;
}

/** Erwartetes Ergebnis für die Anzeige: Was bringt eine Zusage gerade? */
export function stakes(g: GameState, d: Dialogue): string {
  if (d.kind === 'pitch') {
    const inv = investor(g, d.targetId);
    const max = maxInvestment(g, inv);
    return `Bis zu ${money(max)} · versprochene Rendite ${Math.round(d.terms * 100)} % im Jahr`;
  }
  if (d.kind === 'hire') {
    const c = candidate(g, d.targetId);
    return `Gehalt ${money(d.terms)} pro Tag (gefordert ${money(c.asks)}) · Platz ${g.staff.length + 1} von ${stage(g).staffCap}`;
  }
  const m = mandate(g, d.targetId);
  return `Honorar ${money(m.fee * d.terms)} (Angebot ${money(m.fee)})`;
}
