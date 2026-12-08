import { describe, expect, it } from 'vitest';
import { parseSave } from '../save';
import { meet, askTip, buyInfo, analyse } from './contacts';
import { answer, concludeDialogue, leaveDialogue, startDialogue } from './dialogue';
import { decide } from './incidents';
import { invest, maxInvestment } from './investors';
import { canChoose, chooseDefense, closeTrial, type TrialOption } from './justice';
import { buyProperty, LUXURY, sellProperty, takeOut, takeVacation, takeWeekend } from './life';
import { acceptMandate, declineMandate } from './mandates';
import { MEDIA, buyMedium, publish, sellMedium, type MediaAction } from './media';
import { buyDecor, buyDevice, DECOR, setStyle } from './office';
import { acceptOffer, declineOffer, depositStash } from './offshore';
import { buyOption, sellOption, strikes } from './options';
import { newGame } from './setup';
import { fire, hire, payBonus, raiseSalary, refreshCandidates } from './staff';
import { hireLawyer } from './suspicion';
import { advance } from './tick';
import { cancelOrder, execute, placeOrder } from './trading';
import { acceptExit, buyVenture, listVenture, rejectExit, startDueDiligence, startExit, startMeasure } from './turnaround';
import { ownerCash, upgrade } from './firm';
import { chooseEnding, continueOpen } from './career';
import { ENDINGS } from './career';
import type { Activity, Answer, GameState, MeasureKind, MediaKind } from './types';

/** Kleiner eigener Zufallsgenerator, damit der Test unabhängig vom Spiel-RNG ist */
function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Findet NaN und Unendlich irgendwo im Spielstand */
function badNumbers(v: unknown, path = 'g', out: string[] = []): string[] {
  if (out.length > 5) return out;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) out.push(`${path} = ${v}`);
  } else if (Array.isArray(v)) {
    // Kurshistorien sind lang: nur Stichproben
    const step = v.length > 200 ? Math.ceil(v.length / 50) : 1;
    for (let i = 0; i < v.length; i += step) badNumbers(v[i], `${path}[${i}]`, out);
    if (v.length) badNumbers(v[v.length - 1], `${path}[${v.length - 1}]`, out);
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) badNumbers(x, `${path}.${k}`, out);
  }
  return out;
}

function monkey(seed: number, days: number): GameState {
  const r = mulberry(seed * 7919);
  const pick = <T,>(xs: readonly T[]): T | undefined => (xs.length ? xs[Math.floor(r() * xs.length)] : undefined);
  const g = newGame(seed, { tutorial: r() < 0.5, difficulty: pick(['leicht', 'normal', 'hart'] as const) });
  g.paused = false;
  // Genug Geld, damit der Affe lange genug durchhält, um alles auszuprobieren
  ownerCash(g, 20_000_000);

  const actions: (() => unknown)[] = [
    () => { const c = pick(g.companies)!; execute(g, c.id, Math.round((r() - 0.4) * 50_000 / Math.max(1, c.price))); },
    () => { const c = pick(g.companies)!; placeOrder(g, c.id, r() < 0.5 ? 'buy' : 'sell', 1 + Math.floor(r() * 500), pick(['Limit', 'Stop-Loss', 'Take-Profit'] as const)!, c.price * (0.9 + r() * 0.2)); },
    () => { const o = pick(g.orders); if (o) cancelOrder(g, o.id); },
    () => { const c = pick(g.companies)!; const k = pick(strikes(c)); if (k) buyOption(g, c.id, r() < 0.5 ? 'call' : 'put', k, pick([10, 30, 60])!, 1 + Math.floor(r() * 5)); },
    () => { const o = pick(g.options); if (o) sellOption(g, o.id); },
    () => { const c = pick(g.candidates); if (c) hire(g, c.id); },
    () => { const e = pick(g.staff); if (e && r() < 0.2) fire(g, e.id); },
    () => { const e = pick(g.staff); if (e) (r() < 0.5 ? payBonus : raiseSalary)(g, e.id); },
    () => refreshCandidates(g),
    () => { const m = pick(g.mandates.filter((x) => x.status === 'angebot')); if (m) (r() < 0.7 ? acceptMandate(g, m.id, 0.8 + r() * 0.4, r() < 0.2) : declineMandate(g, m.id)); },
    () => { const i = pick(g.investors.filter((x) => x.status === 'interessent')); if (i) invest(g, i.id, maxInvestment(g, i) * r(), r() * 0.3); },
    () => { const i = pick(g.investors); if (i && !g.dialogue) startDialogue(g, 'pitch', i.id); },
    () => { const c = pick(g.candidates); if (c && !g.dialogue) startDialogue(g, 'hire', c.id); },
    () => { if (g.dialogue) answer(g, pick(['fakten', 'charme', 'bluff', 'druck', 'angebot'] as Answer[])!); },
    () => { if (g.dialogue) (r() < 0.5 ? concludeDialogue(g) : leaveDialogue(g)); },
    () => { const c = pick(g.contacts); if (c) meet(g, c.id, pick(['golf', 'oper', 'wein', 'dinner', 'kunst'] as Activity[])!); },
    () => { const c = pick(g.contacts); if (c) (r() < 0.5 ? askTip : buyInfo)(g, c.id); },
    () => analyse(g, pick(g.companies)!.id),
    () => buyMedium(g, pick(Object.keys(MEDIA) as MediaKind[])!),
    () => { const m = pick(g.media); if (!m) return; const a = pick(['push', 'attack', 'rival', 'image', 'quash', 'serious', 'marketing'] as MediaAction[])!; publish(g, m.id, a, a === 'rival' ? (r() < 0.8 ? pick(g.rivals)?.id : 'eurusd') : pick(g.companies)!.id); },
    () => { const m = pick(g.media); if (m && r() < 0.1) sellMedium(g, m.id); },
    () => { const o = pick(g.offshore.offers); if (o) (r() < 0.6 ? acceptOffer(g, o.id, 1 + Math.floor(r() * 3)) : declineOffer(g, o.id)); },
    () => depositStash(g, r() * 100_000),
    () => listVenture(g),
    () => { const v = pick(g.ventures); if (!v) return; const f = pick([startDueDiligence, buyVenture, startExit, acceptExit, rejectExit])!; f(g, v.id); },
    () => { const v = pick(g.ventures); if (v) startMeasure(g, v.id, pick(['kosten', 'abbau', 'vertrieb', 'schulden', 'verkauf', 'management', 'bilanz'] as MeasureKind[])!); },
    () => { const id = pick(Object.keys(LUXURY))!; (r() < 0.7 ? buyProperty : sellProperty)(g, id); },
    () => (r() < 0.5 ? takeWeekend(g) : takeVacation(g)),
    () => takeOut(g, r() * 50_000),
    () => buyDevice(g, pick(['laptop', 'studio', 'station'] as const)!),
    () => setStyle(g, r() < 0.5 ? 'modern' : 'klassisch'),
    () => buyDecor(g, pick(Object.keys(DECOR))!),
    () => hireLawyer(g),
    () => upgrade(g),
    () => { const m = pick(g.mails.filter((x) => x.choice && x.choice.chosen === null)); if (m) decide(g, m.id, Math.floor(r() * m.choice!.options.length)); },
    () => { if (g.trial?.pending) { const o = pick(['verteidigung', 'schweigen', 'kooperation', 'zeugen', 'vergleich'] as TrialOption[])!; if (g.trial.verdict !== 'offen') closeTrial(g); else if (canChoose(g, o)) chooseDefense(g, o); } },
    () => { if (g.career.ending && !g.career.open) continueOpen(g); },
    () => { const e = pick(ENDINGS); if (e && r() < 0.02) chooseEnding(g, e.id); },
  ];

  for (let d = 0; d < days && !g.gameOver; d++) {
    const n = Math.floor(r() * 9);
    for (let i = 0; i < n; i++) pick(actions)!();
    // Wie im Spiel: Overlays stoppen die Zeit, bis jemand entscheidet
    if (g.dialogue) leaveDialogue(g);
    if (g.trial?.pending) {
      if (g.trial.verdict !== 'offen') closeTrial(g);
      else chooseDefense(g, canChoose(g, 'verteidigung') ? 'verteidigung' : 'schweigen');
    }
    if (g.career.ending && !g.career.open) continueOpen(g);
    const start = g.day;
    while (g.day === start && !g.gameOver) advance(g);
    const bad = badNumbers(g);
    if (bad.length) throw new Error(`Seed ${seed}, Tag ${g.day}: ${bad.join(', ')}`);
  }
  return g;
}

describe('Zufallstest', () => {
  for (const seed of [11, 23, 37, 51, 64, 78]) {
    it(`Seed ${seed}: 300 Tage wilde Aktionen ohne Absturz und ohne NaN`, () => {
      const g = monkey(seed, 300);
      // Der Stand lässt sich weiterhin speichern und laden
      const back = parseSave(JSON.stringify({ savedAt: Date.now(), game: g }));
      expect(back.day).toBe(g.day);
    });
  }
});
