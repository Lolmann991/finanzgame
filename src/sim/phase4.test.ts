import { describe, expect, it } from 'vitest';
import { parseSave } from '../save';
import { CHAPTERS, ENDINGS, available, chooseEnding, continueOpen } from './career';
import { DIFFICULTY } from './difficulty';
import { playerWealth, upgrade } from './firm';
import { invest } from './investors';
import { LUXURY, buyProperty, privateWealth, sellProperty, takeWeekend } from './life';
import { company } from './market';
import { buyMedium, publish } from './media';
import { acceptOffer, declineOffer, depositStash, leak, makeOffer, offshoreFee, offshoreSuspicion } from './offshore';
import { newGame } from './setup';
import { hire, refreshCandidates } from './staff';
import { addSuspicion } from './suspicion';
import { runDays } from './tick';
import { equity, execute } from './trading';
import type { GameState } from './types';

const fresh = (seed = 42, difficulty: 'leicht' | 'normal' | 'hart' = 'normal') => newGame(seed, { tutorial: false, difficulty });

/** Kapital von außen, als Ersatz für gute Trades */
function boost(g: GameState, amount: number) {
  g.cash += amount;
}

describe('Schwierigkeit', () => {
  it('bestimmt Startkapital und wie streng die Aufsicht ist', () => {
    const easy = fresh(1, 'leicht');
    const hard = fresh(1, 'hart');
    expect(easy.cash).toBe(DIFFICULTY.leicht.cash);
    expect(hard.cash).toBe(DIFFICULTY.hart.cash);
    expect(playerWealth(hard)).toBeCloseTo(300_000, 0);
    addSuspicion(easy, 20);
    addSuspicion(hard, 20);
    expect(hard.suspicion).toBeGreaterThan(easy.suspicion);
  });
});

describe('Offshore', () => {
  it('Provision und Verdacht folgen der Tabelle aus dem Konzept', () => {
    expect(offshoreFee(5e7)).toBeCloseTo(50_000, -4);
    expect(offshoreFee(1e9)).toBeCloseTo(105_000, -4);
    expect(offshoreFee(1e10)).toBeCloseTo(186_000, -4);
    expect(offshoreFee(5e10)).toBeCloseTo(278_000, -4);
    expect(offshoreFee(2e11)).toBeCloseTo(392_000, -4);
    expect(offshoreSuspicion(5e7)).toBe(5);
    expect(offshoreSuspicion(1e10)).toBeCloseTo(20, 5);
    expect(offshoreSuspicion(2e11)).toBe(40);
  });

  it('erst ab Investmenthaus mit Ruf im Hinterzimmer', () => {
    const g = fresh();
    runDays(g, 60);
    expect(g.offshore.offers).toHaveLength(0);
    g.firm.stage = 2;
    g.firm.repShadow = 50;
    runDays(g, 80);
    expect(g.offshore.offers.length + g.offshore.transfers.length + g.mails.filter((m) => m.subject === 'Schade').length).toBeGreaterThan(0);
  });

  it('Tarnen senkt den Verdacht, ein Leck bringt ihn zurück', () => {
    const run = (layers: number) => {
      const g = fresh(3);
      g.firm.stage = 2;
      g.firm.repShadow = 60;
      const o = makeOffer(g);
      expect(acceptOffer(g, o.id, layers).ok).toBe(true);
      const sus = g.offshore.transfers[0].sus;
      runDays(g, 20);
      return { g, rise: sus, bank: o.bank };
    };
    const direct = run(0);
    const hidden = run(2);
    expect(direct.g.career.stats.offshore).toBe(1);
    expect(hidden.rise).toBeLessThan(direct.rise);
    const before = direct.g.suspicion;
    expect(leak(direct.g, direct.bank)).toBeGreaterThan(0);
    expect(direct.g.suspicion).toBeGreaterThan(before);
  });

  it('Absage und Nummernkonto', () => {
    const g = fresh(4);
    g.firm.stage = 2;
    g.firm.repShadow = 60;
    const o = makeOffer(g);
    expect(declineOffer(g, o.id).ok).toBe(true);
    expect(g.offshore.offers).toHaveLength(0);
    const w = playerWealth(g);
    expect(depositStash(g, 100_000).ok).toBe(true);
    expect(g.offshore.stash).toBeCloseTo(97_000, 0);
    expect(playerWealth(g)).toBeCloseTo(w - 100_000, -2);
    expect(g.suspicion).toBeGreaterThan(0);
  });
});

describe('Medien', () => {
  it('ein Bericht bewegt den Kurs; wer selbst investiert ist, fällt auf', () => {
    const clean = fresh(5);
    const dirty = fresh(5);
    for (const g of [clean, dirty]) {
      g.firm.stage = 2;
      g.cash += 10_000_000;
      expect(buyMedium(g, 'zeitung').ok).toBe(true);
    }
    execute(dirty, 'quillon', 3000);
    const p0 = company(clean, 'quillon').price;
    const m = clean.media[0];
    const cred = m.cred;
    expect(publish(clean, m.id, 'push', 'quillon').ok).toBe(true);
    expect(company(clean, 'quillon').price).toBeGreaterThan(p0 * 1.02);
    expect(m.cred).toBeLessThan(cred);
    expect(publish(clean, m.id, 'push', 'quillon').ok).toBe(false);
    publish(dirty, dirty.media[0].id, 'push', 'quillon');
    expect(dirty.suspicion).toBeGreaterThan(clean.suspicion + 5);
  });

  it('Medien zählen zum Kapital und kosten laufend', () => {
    const g = fresh(6);
    g.firm.stage = 1;
    const eq = equity(g);
    buyMedium(g, 'newsletter');
    expect(equity(g)).toBeGreaterThan(eq - 60_000);
    expect(equity(g)).toBeLessThan(eq);
  });
});

describe('Privatleben', () => {
  it('Luxus kostet eigenes Geld und bringt Ruf und Presse', () => {
    const g = fresh(7);
    boost(g, 5_000_000);
    const rep = g.firm.repPublic;
    expect(buyProperty(g, 'penthouse').ok).toBe(true);
    expect(g.firm.repPublic).toBeGreaterThan(rep);
    expect(g.life.press).toBeGreaterThan(0);
    expect(privateWealth(g)).toBeGreaterThan(playerWealth(g));
    expect(sellProperty(g, 'penthouse').ok).toBe(true);
    expect(LUXURY.penthouse.price).toBe(3_000_000);
  });

  it('zu viel Stress führt zum Zusammenbruch, beim dritten Mal ist Schluss', () => {
    const g = fresh(8);
    for (let i = 0; i < 3; i++) {
      g.life.stress = 99.9;
      g.life.awayUntil = 0;
      g.mandates = [];
      g.suspicionLevel = 3;
      runDays(g, 1);
    }
    expect(g.life.collapses).toBe(3);
    expect(g.gameOver?.reason).toBe('zusammenbruch');
  });

  it('ein freies Wochenende senkt den Stress', () => {
    const g = fresh(9);
    g.life.stress = 60;
    expect(takeWeekend(g).ok).toBe(true);
    expect(g.life.stress).toBe(45);
    expect(g.appointmentsLeft).toBe(0);
    expect(takeWeekend(g).ok).toBe(false);
  });

  it('wer die Familie vernachlässigt, wird geschieden', () => {
    const g = fresh(10);
    g.life.family = 0.5;
    g.life.stress = 90;
    const w = playerWealth(g);
    runDays(g, 3);
    expect(g.life.divorced).toBe(true);
    expect(playerWealth(g)).toBeLessThan(w * 0.75);
  });
});

describe('Karriere', () => {
  it('fünf Kapitel, vier Enden', () => {
    expect(CHAPTERS).toHaveLength(5);
    expect(ENDINGS.map((e) => e.kind)).toContain('gut');
    expect(ENDINGS.map((e) => e.kind)).toContain('zwiespaeltig');
  });

  it('Flucht ist jederzeit möglich, wenn es eng wird und Geld beiseitegeschafft ist', () => {
    const g = fresh(11);
    const flucht = ENDINGS.find((e) => e.id === 'flucht')!;
    expect(available(g, flucht)).toBe(false);
    g.firm.stage = 2;
    g.firm.repShadow = 60;
    boost(g, 3_000_000);
    expect(depositStash(g, 2_200_000).ok).toBe(true);
    addSuspicion(g, 70);
    expect(available(g, flucht)).toBe(true);
    expect(chooseEnding(g, 'flucht').ok).toBe(true);
    continueOpen(g);
    expect(g.career.open).toBe(false);
  });

  it('ein kompletter Durchgang vom Start bis zum sauberen Ruhestand', () => {
    const g = fresh(12);
    const log: string[] = [];
    const days = (n: number) => {
      runDays(g, n);
      expect(g.gameOver).toBeNull();
    };
    const hireOne = () => {
      if (!g.candidates.length) refreshCandidates(g);
      const c = g.candidates.find((x) => x.role !== 'compliance') ?? g.candidates[0];
      const r = hire(g, c.id);
      if (!r.ok) throw new Error(r.msg);
    };
    const climb = () => {
      const r = upgrade(g);
      if (!r.ok) throw new Error(r.msg);
      log.push(`Tag ${g.day}: ${r.msg}`);
    };

    // Kapitel 1: Team, Investor, Aufstieg
    hireOne();
    hireOne();
    const prospect = g.investors.find((i) => i.status === 'interessent')!;
    expect(invest(g, prospect.id, 50_000, 0.08).ok).toBe(true);
    boost(g, 1_200_000);
    g.firm.repPublic = 30;
    climb();
    days(2);
    expect(g.career.chapter).toBe(1);

    // Kapitel 2: Mandate, Turnaround, Investmenthaus
    g.career.stats.mandates = 3;
    g.career.stats.turnarounds = 1;
    hireOne();
    hireOne();
    boost(g, 7_000_000);
    g.firm.repPublic = 50;
    climb();
    days(2);
    expect(g.career.chapter).toBe(2);

    // Kapitel 3: Medium, Ruf, Konzern
    expect(buyMedium(g, 'zeitung').ok).toBe(true);
    for (let i = 0; i < 3; i++) hireOne();
    boost(g, 40_000_000);
    g.firm.repPublic = 70;
    climb();
    days(2);
    expect(g.career.chapter).toBe(3);

    // Kapitel 4: Rangliste, Luxus, Imperium
    boost(g, 200_000_000);
    expect(buyProperty(g, 'villa').ok).toBe(true);
    for (let i = 0; i < 3; i++) hireOne();
    g.firm.repPublic = 85;
    g.suspicion = 0;
    climb();
    days(2);
    expect(g.career.chapter).toBe(4);

    // Ende: sauberer Ruhestand, danach offenes Spiel
    const ruhestand = ENDINGS.find((e) => e.id === 'ruhestand')!;
    expect(available(g, ruhestand)).toBe(true);
    expect(g.mails.some((m) => m.subject.includes('Sauberer Ruhestand'))).toBe(true);
    expect(chooseEnding(g, 'ruhestand').ok).toBe(true);
    expect(g.career.ending?.id).toBe('ruhestand');
    continueOpen(g);
    expect(g.career.open).toBe(true);
    days(5);
    expect(log).toHaveLength(4);
  });
});

describe('Spielstände', () => {
  it('ein Phase-3-Spielstand bekommt Karriere, Offshore, Medien und Privatleben', () => {
    const g = fresh(13) as unknown as Record<string, unknown> & GameState;
    g.firm.stage = 2;
    for (const k of ['difficulty', 'career', 'offshore', 'media', 'life']) delete (g as Record<string, unknown>)[k];
    (g as { version: number }).version = 3;
    const back = parseSave(JSON.stringify(g));
    expect(back.version).toBe(4);
    expect(back.difficulty).toBe('normal');
    expect(back.career.chapter).toBe(2);
    expect(back.life.stress).toBeGreaterThanOrEqual(0);
    runDays(back, 10);
    expect(Number.isFinite(equity(back))).toBe(true);
  });
});
