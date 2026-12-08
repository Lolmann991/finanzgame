import { describe, expect, it } from 'vitest';
import { parseSave } from '../save';
import { appointmentsPerDay } from './contacts';
import { answer, concludeDialogue, leaveDialogue, startDialogue } from './dialogue';
import { STAGES, fundReturn, nav, nextStageRequirements, playerWealth, power, upgrade } from './firm';
import { PERFORMANCE_FEE, addProspect, invest, investorValue, maxInvestment, repCap, report } from './investors';
import { acceptMandate, conflictsOf, offerMandate } from './mandates';
import { company } from './market';
import { newGame } from './setup';
import { dailyStaff, fire, hire, payBonus } from './staff';
import { addSuspicion, checkInsiderTrading } from './suspicion';
import { runDays } from './tick';
import { equity, execute, fee } from './trading';
import type { GameState } from './types';

const fresh = (seed = 42) => newGame(seed, { tutorial: false });

function hireRole(g: GameState, role: GameState['staff'][number]['role'], skill = 80) {
  const c = g.candidates[0];
  c.role = role;
  c.skill = skill;
  c.trait = 'abgebrueht';
  return hire(g, c.id).employee!;
}

describe('Kanzlei', () => {
  it('startet als Boutique mit Bewerbern und einem Interessenten', () => {
    const g = fresh();
    expect(g.version).toBe(5);
    expect(g.firm.stage).toBe(0);
    expect(g.candidates.length).toBeGreaterThanOrEqual(3);
    expect(g.investors.filter((i) => i.status === 'interessent')).toHaveLength(1);
    expect(nav(g)).toBeCloseTo(1, 6);
  });

  it('Aufstieg braucht Kapital, Ruf und Personal und erhöht die Miete', () => {
    const g = fresh();
    expect(upgrade(g).ok).toBe(false);
    g.cash = 2_000_000;
    g.firm.repPublic = 30;
    hireRole(g, 'analyst');
    hireRole(g, 'trader');
    expect(nextStageRequirements(g)!.every((r) => r.ok)).toBe(true);
    const before = g.cash;
    expect(upgrade(g).ok).toBe(true);
    expect(g.firm.stage).toBe(1);
    expect(g.cash).toBe(before - STAGES[1].move);
  });

  it('läuft ein halbes Jahr ohne Fehler und ohne kaputte Zahlen', () => {
    const g = fresh(3);
    hireRole(g, 'analyst');
    runDays(g, 120);
    expect(Number.isFinite(g.cash)).toBe(true);
    expect(Number.isFinite(nav(g))).toBe(true);
    expect(g.mandates.length).toBeGreaterThan(0);
    expect(g.mails.some((m) => m.subject.startsWith('Wochenempfehlung'))).toBe(true);
  });
});

describe('Personal', () => {
  it('Mitarbeiter wirken: Trader senkt Gebühren, Netzwerker bringt Termine', () => {
    const g = fresh();
    const plain = fee(1_000_000, g);
    hireRole(g, 'trader', 90);
    expect(fee(1_000_000, g)).toBeLessThan(plain);
    expect(appointmentsPerDay(g)).toBe(2);
    hireRole(g, 'networker', 90);
    expect(appointmentsPerDay(g)).toBe(3);
  });

  it('Anwalt dämpft den Verdacht', () => {
    const a = fresh();
    addSuspicion(a, 20);
    const b = fresh();
    hireRole(b, 'lawyer', 100);
    addSuspicion(b, 20);
    expect(b.suspicion).toBeLessThan(a.suspicion);
  });

  it('Gehälter kosten jeden Tag, Bonus hebt die Loyalität', () => {
    const g = fresh();
    const e = hireRole(g, 'analyst');
    const cash = g.cash;
    dailyStaff(g);
    expect(g.cash).toBe(cash - e.salary);
    e.loyalty = 40;
    g.day = 20;
    payBonus(g, e.id);
    expect(e.loyalty).toBeGreaterThan(50);
  });

  it('wer Geheimnisse kennt und gefeuert wird, kann reden', () => {
    let talked = 0;
    for (let s = 1; s <= 20; s++) {
      const g = fresh(s);
      const e = hireRole(g, 'trader');
      e.trait = 'gierig';
      e.knowsSecrets = true;
      fire(g, e.id);
      if (g.suspicion > 0) talked++;
    }
    expect(talked).toBeGreaterThan(5);
    expect(talked).toBeLessThan(20);
  });

  it('nur so viele Leute, wie ins Büro passen', () => {
    const g = fresh();
    for (let i = 0; i < STAGES[0].staffCap; i++) hireRole(g, 'analyst');
    expect(hire(g, g.candidates[0].id).ok).toBe(false);
  });
});

describe('Investoren und Fonds', () => {
  it('Einlage erhöht Kapital, aber nicht den Anteilswert', () => {
    const g = fresh();
    const inv = g.investors[0];
    const eq = equity(g);
    expect(invest(g, inv.id, 50_000, 0.06).ok).toBe(true);
    expect(equity(g)).toBeCloseTo(eq + 50_000, 2);
    expect(nav(g)).toBeCloseTo(1, 6);
    expect(playerWealth(g)).toBeCloseTo(eq, 2);
  });

  it('Höchstbetrag wächst mit dem Ruf: 50.000 $ bis 20 Mio. $', () => {
    const g = fresh();
    g.firm.repPublic = 0;
    expect(repCap(g)).toBeCloseTo(50_000, 0);
    g.firm.repPublic = 100;
    expect(repCap(g)).toBeCloseTo(20_000_000, -3);
  });

  it('Erfolgsprovision: 20 % des Gewinns wandern zum Spieler', () => {
    const g = fresh();
    g.firm.repPublic = 60;
    const inv = g.investors[0];
    invest(g, inv.id, 1_000_000, 0.06);
    g.cash += 300_000; // Gewinn des Fonds
    const before = investorValue(g, inv);
    const gain = before - inv.hwm;
    const wealth = playerWealth(g);
    g.day += 20;
    report(g, inv);
    expect(investorValue(g, inv)).toBeCloseTo(before - gain * PERFORMANCE_FEE, 0);
    expect(playerWealth(g)).toBeCloseTo(wealth + gain * PERFORMANCE_FEE, 0);
    expect(g.fund.feesEarned).toBeCloseTo(gain * PERFORMANCE_FEE, 0);
  });

  it('wer die Rendite nicht liefert, verliert den Investor', () => {
    const g = fresh();
    g.firm.repPublic = 60;
    const inv = addProspect(g, 'tech')!;
    invest(g, inv.id, 1_000_000, 0.25);
    g.cash -= 200_000; // Verlust
    for (let i = 0; i < 3 && inv.status === 'investiert'; i++) {
      g.day += 20;
      report(g, inv);
    }
    expect(inv.status).toBe('abgezogen');
    expect(inv.units).toBe(0);
  });
});

describe('Mandate', () => {
  it('Übernahmeberatung plant die Übernahme und kennt das Ziel vorab', () => {
    const g = fresh();
    const m = offerMandate(g, 'beratung')!;
    expect(acceptMandate(g, m.id).ok).toBe(true);
    const ev = g.events.find((e) => e.id === m.eventId)!;
    expect(ev.companyId).toBe(m.companyId);
    expect(ev.impact).toBeGreaterThan(0);
    expect(ev.publishDay).toBe(m.dueDay);
  });

  it('Handel trotz Mandat ist besonders verdächtig', () => {
    const g = fresh();
    const m = offerMandate(g, 'beratung')!;
    acceptMandate(g, m.id);
    const ev = g.events.find((e) => e.id === m.eventId)!;
    const target = company(g, m.companyId!);
    g.day += 1; // gehandelt wird erst nach der Annahme
    execute(g, target.id, Math.floor(200_000 / target.price));
    const withMandate = checkInsiderTrading(g, ev);

    const h = fresh();
    const ev2 = { ...ev, id: 'x' };
    execute(h, target.id, Math.floor(200_000 / company(h, target.id).price));
    const without = checkInsiderTrading(h, ev2);
    expect(withMandate).toBeGreaterThan(without * 2);
  });

  it('erkennt Interessenkonflikte', () => {
    const g = fresh();
    const m = offerMandate(g, 'beratung')!;
    const target = company(g, m.companyId!);
    execute(g, target.id, Math.floor(100_000 / target.price));
    expect(conflictsOf(g, m).length).toBeGreaterThan(0);
  });

  it('Sanierung braucht einen Sanierer', () => {
    const g = fresh();
    const m = offerMandate(g, 'sanierung')!;
    expect(acceptMandate(g, m.id).ok).toBe(false);
    hireRole(g, 'restructurer');
    expect(acceptMandate(g, m.id).ok).toBe(true);
  });

  it('Honorar kommt nach Ablauf aufs Konto', () => {
    const g = fresh();
    hireRole(g, 'analyst', 100);
    const m = offerMandate(g, 'gutachten')!;
    acceptMandate(g, m.id);
    runDays(g, m.days + 2);
    expect(['erfolg', 'gescheitert']).toContain(m.status);
    expect(g.mails.some((x) => x.subject.startsWith('Abschluss'))).toBe(true);
  });
});

describe('Gespräche', () => {
  it('kostet einen Termin und endet nach drei Runden', () => {
    const g = fresh();
    const inv = g.investors[0];
    expect(startDialogue(g, 'pitch', inv.id).ok).toBe(true);
    expect(g.appointmentsLeft).toBe(1);
    expect(g.dialogue!.options).toHaveLength(5);
    answer(g, 'fakten');
    answer(g, 'charme');
    answer(g, 'fakten');
    expect(g.dialogue!.result).not.toBe('offen');
    leaveDialogue(g);
    expect(g.dialogue).toBeNull();
  });

  it('Übertreibungen werden als Lüge gespeichert und beim nächsten Mal erinnert', () => {
    const g = fresh();
    g.firm.repPublic = 50;
    const inv = g.investors[0];
    startDialogue(g, 'pitch', inv.id);
    answer(g, 'bluff');
    expect(g.lies).toHaveLength(1);
    expect(g.lies[0].kind).toBe('rendite');
    g.lies[0].exposed = true;
    concludeDialogue(g);
    leaveDialogue(g);
    g.day += 20;
    g.appointmentsLeft = 2;
    startDialogue(g, 'pitch', inv.id);
    expect(g.dialogue!.log.some((l) => l.text.includes('Letztes Mal'))).toBe(true);
  });

  it('eine gute Verhandlung bringt Geld in den Fonds', () => {
    let won = 0;
    for (let s = 1; s <= 10; s++) {
      const g = fresh(s);
      g.firm.repPublic = 50;
      const inv = g.investors[0];
      const max = maxInvestment(g, inv);
      startDialogue(g, 'pitch', inv.id);
      answer(g, 'fakten');
      answer(g, 'angebot');
      answer(g, 'fakten');
      if (g.dialogue!.result === 'zusage') {
        won++;
        expect(inv.deposited).toBeGreaterThan(max * 0.39);
        expect(inv.promised).toBeGreaterThan(inv.minReturn);
      }
    }
    expect(won).toBeGreaterThan(3);
  });

  it('Einstellungsgespräch stellt zum verhandelten Gehalt ein', () => {
    const g = fresh();
    const c = g.candidates[0];
    c.trait = 'ehrgeizig';
    startDialogue(g, 'hire', c.id);
    answer(g, 'angebot');
    answer(g, 'fakten');
    answer(g, 'angebot');
    if (g.dialogue!.result === 'zusage') {
      expect(g.staff).toHaveLength(1);
      expect(g.staff[0].salary).toBe(g.dialogue!.terms);
    } else {
      expect(c.refused).toBe(true);
    }
  });
});

describe('Spielstände', () => {
  it('ein Phase-1-Spielstand wird hochgestuft', () => {
    const g = fresh() as unknown as Record<string, unknown>;
    for (const k of ['firm', 'fund', 'staff', 'candidates', 'mandates', 'investors', 'lies', 'dialogue']) delete g[k];
    g.version = 1;
    (g as unknown as GameState).cash += 100_000;
    const back = parseSave(JSON.stringify(g));
    expect(back.version).toBe(5);
    expect(back.firm.stage).toBe(0);
    expect(fundReturn(back)).toBeCloseTo(0.2, 2);
    expect(back.candidates.length).toBeGreaterThan(0);
    runDays(back, 5);
    expect(Number.isFinite(back.cash)).toBe(true);
  });

  it('power bleibt begrenzt', () => {
    const g = fresh();
    g.firm.stage = 4;
    for (let i = 0; i < 6; i++) {
      g.candidates.push({ ...g.candidates[0], id: `x${i}`, name: `X ${i}` });
      hireRole(g, 'trader', 100);
    }
    expect(power(g, 'trader')).toBeLessThanOrEqual(1.5);
  });
});

describe('Chinese Wall', () => {
  it('wer am Tag der Annahme eine Position auflöst, gilt nicht als Insider', () => {
    const g = fresh();
    const m = offerMandate(g, 'beratung')!;
    execute(g, m.companyId!, -Math.floor(200_000 / company(g, m.companyId!).price));
    acceptMandate(g, m.id);
    const ev = g.events.find((e) => e.id === m.eventId)!;
    ev.impact = -Math.abs(ev.impact);
    expect(checkInsiderTrading(g, ev)).toBe(0);
  });
});
