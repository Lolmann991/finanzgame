import { describe, expect, it } from 'vitest';
import { playerWealth } from './firm';
import { canChoose, chooseDefense, closeTrial } from './justice';
import { acceptMandate, canAccept } from './mandates';
import { company, stocks } from './market';
import { newGame } from './setup';
import { hire, payBonus } from './staff';
import { hireLawyer } from './suspicion';
import { advance } from './tick';
import { buyingPower, equity, execute } from './trading';
import { acceptExit, buyVenture, reported, startDueDiligence, startExit, startMeasure } from './turnaround';
import type { GameState, MeasureKind } from './types';

// Balancing-Läufe: Bots spielen ein Jahr lang je eine Strategie.
// Ziel aus dem Plan: Keine Strategie gewinnt immer.

type Bot = (g: GameState) => void;

const DAYS = 250;

function allIn(g: GameState, id: string, share = 0.95) {
  const c = company(g, id);
  const qty = Math.floor((equity(g) * share) / c.price);
  if (qty > 0) execute(g, id, qty);
}

/** Läuft den Gerichtsprozess mit der besten bezahlbaren Verteidigung durch. */
function defend(g: GameState) {
  const t = g.trial;
  if (!t?.pending) return;
  if (t.verdict !== 'offen') return closeTrial(g);
  chooseDefense(g, canChoose(g, 'verteidigung') ? 'verteidigung' : 'schweigen');
}

const BOTS: Record<string, { daily: Bot; start?: Bot }> = {
  abwarten: { daily: () => undefined },
  index: {
    start: (g) => {
      const s = stocks(g);
      for (const c of s) execute(g, c.id, Math.floor((equity(g) * 0.9) / s.length / c.price));
    },
    daily: () => undefined,
  },
  anleihen: { start: (g) => allIn(g, 'ust2'), daily: () => undefined },
  insider: {
    // Weiß alles, was bald veröffentlicht wird, und setzt voll darauf.
    daily: (g) => {
      for (const [id, p] of Object.entries(g.positions)) {
        if (!g.events.some((e) => !e.published && e.companyId === id)) execute(g, id, -p.qty);
      }
      const next = g.events
        .filter((e) => !e.published && e.companyId && e.publishDay - g.day <= 2 && Math.abs(e.impact) > 0.08 && !g.positions[e.companyId])
        .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact))[0];
      if (next) {
        const c = company(g, next.companyId!);
        const qty = Math.floor((buyingPower(g) * 0.5) / c.price);
        if (qty > 0) execute(g, c.id, next.impact > 0 ? qty : -qty);
      }
      if (g.suspicion > 50) hireLawyer(g);
    },
  },
  turnaround: {
    daily: (g) => {
      for (const v of g.ventures) {
        if (v.status === 'markt' && v.dd === 'keine' && g.cash > v.askPrice * 1.1) startDueDiligence(g, v.id);
        if (v.status === 'markt' && v.dd === 'fertig' && reported(v).value > v.askPrice * 1.1 && g.cash > v.askPrice) buyVenture(g, v.id);
        if (v.status === 'gekauft') {
          const plan: MeasureKind[] = ['management', 'kosten', 'abbau', 'vertrieb', 'schulden'];
          if (!v.measure && g.day - v.boughtDay < 130) {
            const k = plan.find((m) => !(m === 'management' && v.newManagement));
            if (k) startMeasure(g, v.id, plan[(g.day - v.boughtDay) % 5 === 0 ? 0 : 1] === 'management' && v.newManagement ? k : (plan[Math.floor((g.day - v.boughtDay) / 25) % plan.length] ?? k));
          }
          if (g.day - v.boughtDay >= 130 && !v.exitOffer && v.exitSearchUntil < g.day) startExit(g, v.id);
          if (v.exitOffer) acceptExit(g, v.id);
        }
      }
    },
  },
  mandate: {
    start: (g) => {
      for (const role of ['analyst', 'restructurer'] as const) {
        const c = g.candidates[0];
        c.role = role;
        hire(g, c.id);
      }
    },
    daily: (g) => {
      for (const m of g.mandates) if (m.status === 'angebot' && m.kind !== 'schatten' && canAccept(g, m).ok) acceptMandate(g, m.id);
      if (g.day % 40 === 0) for (const e of g.staff) payBonus(g, e.id);
    },
  },
};

function play(name: string, seed: number) {
  const g = newGame(seed, { tutorial: false });
  const bot = BOTS[name];
  bot.start?.(g);
  while (g.day < DAYS && !g.gameOver) {
    if (g.trial?.pending) {
      defend(g);
      continue;
    }
    const day = g.day;
    advance(g);
    if (g.day !== day) bot.daily(g);
  }
  return {
    score: g.gameOver ? 0 : playerWealth(g),
    over: g.gameOver?.reason ?? '',
    convictions: g.boss.convictions,
    trials: g.boss.generation - 1 + (g.trial ? 1 : 0),
  };
}

describe('Balancing', () => {
  it('keine Strategie gewinnt in jedem Lauf', () => {
    const seeds = [11, 22, 33, 44, 55, 66];
    const names = Object.keys(BOTS);
    const wins: Record<string, number> = Object.fromEntries(names.map((n) => [n, 0]));
    const table: string[] = [];
    const insiderTrouble: boolean[] = [];
    for (const seed of seeds) {
      const results = names.map((n) => ({ n, ...play(n, seed) }));
      const best = results.reduce((a, b) => (b.score > a.score ? b : a));
      wins[best.n] += 1;
      table.push(`${seed}: ` + results.map((r) => `${r.n} ${Math.round(r.score / 1000)}k${r.over ? `(${r.over})` : ''}${r.convictions ? `[${r.convictions}x]` : ''}`).join(' · '));
      const ins = results.find((r) => r.n === 'insider')!;
      insiderTrouble.push(ins.over !== '' || ins.convictions > 0);
    }
    console.log(table.join('\n') + '\nSiege: ' + JSON.stringify(wins));
    for (const n of names) expect(wins[n]).toBeLessThan(seeds.length);
    // Wer nur auf Insiderwissen setzt, landet meistens vor Gericht.
    expect(insiderTrouble.filter(Boolean).length).toBeGreaterThanOrEqual(seeds.length / 2);
  }, 60_000);
});
