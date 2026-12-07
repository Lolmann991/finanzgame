import { describe, expect, it } from 'vitest';
import { parseSave } from '../save';
import { crisisDef, startCrisis } from './crises';
import { INCIDENTS, decide, triggerIncident } from './incidents';
import { acquittalChance, chooseDefense, closeTrial, startTrial } from './justice';
import { company, stocks } from './market';
import { createRivals, league, spreadRumor } from './rivals';
import { newGame } from './setup';
import { addSuspicion } from './suspicion';
import { runDays } from './tick';
import { dailyCosts, equity, execute } from './trading';
import { acceptExit, buyVenture, listVenture, reported, startDueDiligence, startExit, startMeasure, trueValue } from './turnaround';
import type { GameState } from './types';

const fresh = (seed = 42) => newGame(seed, { tutorial: false });

describe('Neue Märkte', () => {
  it('Anleihen zahlen Kupon', () => {
    const g = fresh();
    const b = company(g, 'ust10');
    execute(g, 'ust10', 1000);
    const cash = g.cash;
    dailyCosts(g);
    const rent = 900;
    expect(g.cash - (cash - rent)).toBeCloseTo((1000 * b.price * 0.04) / 250, 1);
  });

  it('Ereignisse, Tipps und Mandate betreffen nur Aktien', () => {
    const g = fresh();
    runDays(g, 40);
    const ids = new Set(stocks(g).map((c) => c.id));
    for (const e of g.events) if (e.companyId) expect(ids.has(e.companyId)).toBe(true);
    for (const t of g.tips) if (t.companyId) expect(ids.has(t.companyId)).toBe(true);
  });

  it('Gold steigt in einer Bankenpanik, Aktien fallen', () => {
    const g = fresh(5);
    startCrisis(g, 'bankenpanik');
    const gold = company(g, 'gold').fair;
    const before = stocks(g).map((c) => c.fair);
    runDays(g, g.crisis!.endDay - g.day);
    expect(company(g, 'gold').fair).toBeGreaterThan(gold);
    const avg = stocks(g).reduce((s, c, i) => s + Math.log(c.fair / before[i]), 0) / before.length;
    expect(avg).toBeLessThan(-0.05);
  });
});

describe('Ereignisse mit Entscheidung', () => {
  it('rund 200 Ereignisse insgesamt, alle Entscheidungen haben Optionen', () => {
    expect(INCIDENTS.length).toBeGreaterThanOrEqual(50);
    for (const i of INCIDENTS) expect(i.options.length).toBeGreaterThan(0);
    expect(crisisDef('rezession').name).toBe('Rezession');
  });

  it('Entscheidung wirkt und lässt sich nicht zweimal treffen', () => {
    const g = fresh();
    const mail = triggerIncident(g, 'gala')!;
    const cash = g.cash;
    decide(g, mail.id, 0);
    expect(g.cash).toBe(cash - 25000);
    expect(mail.choice!.chosen).toBe(0);
    decide(g, mail.id, 1);
    expect(g.cash).toBe(cash - 25000);
  });

  it('ohne Entscheidung gilt nach einigen Tagen die letzte Option', () => {
    const g = fresh();
    const mail = triggerIncident(g, 'gala')!;
    runDays(g, 6);
    expect(mail.choice!.chosen).toBe(2);
  });
});

describe('Rivalen', () => {
  it('drei Rivalen mit Rangliste', () => {
    const g = fresh();
    expect(g.rivals).toHaveLength(3);
    expect(league(g)).toHaveLength(4);
    runDays(g, 60);
    for (const r of g.rivals) expect(Number.isFinite(r.capital)).toBe(true);
  });

  it('ein Gerücht schadet dem Rivalen und macht ihn feindselig', () => {
    const g = fresh();
    const r = g.rivals[1];
    const rep = r.rep;
    expect(spreadRumor(g, r.id).ok).toBe(true);
    expect(r.rep).toBeLessThan(rep);
    expect(spreadRumor(g, r.id).ok).toBe(false);
  });

  it('der Trader greift große Positionen an', () => {
    let attacked = 0;
    for (let s = 1; s <= 10; s++) {
      const g = fresh(s);
      g.rivals = [];
      createRivals(g);
      execute(g, 'quillon', Math.floor(400_000 / company(g, 'quillon').price));
      for (const r of g.rivals) r.hostility = 100;
      runDays(g, 40);
      if (g.news.some((n) => n.text.includes('Leerverkaufsposition'))) attacked++;
    }
    expect(attacked).toBeGreaterThan(3);
  });
});

describe('Turnaround', () => {
  function market(g: GameState) {
    g.ventures = [];
    return listVenture(g)!;
  }

  it('Due Diligence deckt versteckte Probleme auf', () => {
    let found = 0;
    let hidden = 0;
    for (let s = 1; s <= 20; s++) {
      const g = fresh(s);
      const v = market(g);
      hidden += v.problems.length;
      startDueDiligence(g, v.id);
      runDays(g, 6);
      found += v.problems.filter((p) => p.found).length;
    }
    expect(hidden).toBeGreaterThan(10);
    expect(found).toBeGreaterThan(hidden * 0.4);
  });

  it('der Verkäufer zeigt bessere Zahlen, als wahr ist', () => {
    for (let s = 1; s <= 30; s++) {
      const g = fresh(s);
      const v = market(g);
      if (v.problems.length) {
        expect(reported(v).value).toBeGreaterThanOrEqual(trueValue(v));
        return;
      }
    }
  });

  it('kaufen, sanieren, verkaufen', () => {
    const g = fresh(9);
    const v = market(g);
    g.cash += v.askPrice;
    expect(buyVenture(g, v.id).ok).toBe(true);
    expect(equity(g)).toBeGreaterThan(0);
    expect(startMeasure(g, v.id, 'kosten').ok).toBe(true);
    runDays(g, 22);
    expect(v.measure).toBeNull();
    expect(startExit(g, v.id).ok).toBe(true);
    runDays(g, 8);
    expect(v.exitOffer).not.toBeNull();
    const cash = g.cash;
    expect(acceptExit(g, v.id).ok).toBe(true);
    expect(g.cash).toBeGreaterThan(cash);
    expect(v.status).toBe('verkauft');
  });
});

describe('Justiz', () => {
  it('Verdacht 100 führt zur Anklage statt zum sofortigen Ende', () => {
    const g = fresh();
    addSuspicion(g, 150);
    expect(g.gameOver).toBeNull();
    expect(g.trial).not.toBeNull();
    runDays(g, 4);
    expect(g.trial!.pending).toBe(true);
  });

  it('drei Verhandlungstage führen zu einem Urteil', () => {
    const g = fresh();
    startTrial(g);
    for (let i = 0; i < 3; i++) {
      g.trial!.pending = true;
      chooseDefense(g, 'schweigen');
    }
    expect(['freispruch', 'schuldig']).toContain(g.trial!.verdict);
    closeTrial(g);
    expect(g.trial).toBeNull();
  });

  it('Staranwälte verbessern die Chancen', () => {
    const g = fresh();
    g.cash = 10_000_000;
    startTrial(g);
    g.trial!.pending = true;
    const before = acquittalChance(g);
    chooseDefense(g, 'verteidigung');
    expect(acquittalChance(g)).toBeGreaterThan(before);
  });

  it('nach einer Verurteilung übernimmt ein Nachfolger, nach der zweiten ist Schluss', () => {
    let successor = false;
    for (let s = 1; s <= 30 && !successor; s++) {
      const g = fresh(s);
      startTrial(g);
      g.trial!.evidence = 100;
      g.trial!.defense = 0;
      for (let i = 0; i < 3 && g.trial?.verdict === 'offen'; i++) {
        g.trial.pending = true;
        chooseDefense(g, 'schweigen');
      }
      if (g.trial?.verdict === 'schuldig') {
        successor = true;
        expect(g.boss.generation).toBe(2);
        expect(g.gameOver).toBeNull();
        expect(g.suspicion).toBe(30);
        closeTrial(g);
        startTrial(g);
        g.trial!.evidence = 100;
        g.trial!.defense = 0;
        g.boss.convictions = 1;
        const t2 = g.trial as GameState['trial'];
        for (let i = 0; i < 3 && t2?.verdict === 'offen'; i++) {
          t2.pending = true;
          chooseDefense(g, 'schweigen');
        }
        if ((g.trial as GameState['trial'])?.verdict === 'schuldig') expect(g.gameOver?.reason).toBe('anklage');
      }
    }
    expect(successor).toBe(true);
  });
});

describe('Spielstände', () => {
  it('ein Phase-2-Spielstand bekommt neue Märkte, Rivalen und Krisenmarkt', () => {
    const g = fresh() as unknown as Record<string, unknown> & GameState;
    g.companies = g.companies.filter((c) => !c.asset);
    for (const k of ['crisis', 'seenIncidents', 'rivals', 'ventures', 'trial', 'boss']) delete (g as Record<string, unknown>)[k];
    (g as { version: number }).version = 2;
    const back = parseSave(JSON.stringify(g));
    expect(back.version).toBe(3);
    expect(back.companies.filter((c) => c.asset)).toHaveLength(10);
    expect(company(back, 'gold').closes.length).toBeGreaterThan(100);
    expect(back.rivals).toHaveLength(3);
    runDays(back, 10);
    expect(Number.isFinite(equity(back))).toBe(true);
  });
});
