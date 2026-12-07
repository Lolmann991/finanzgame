import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY, formatClock, formatDate } from './calendar';
import { askTip, meet } from './contacts';
import { publishDue, scheduleEvent } from './events';
import { company } from './market';
import { newGame } from './setup';
import { levelOf } from './suspicion';
import { advance, runDays } from './tick';
import { buyingPower, checkMargin, checkOrders, equity, execute, placeOrder } from './trading';
import type { GameState } from './types';

const fresh = (seed = 42) => newGame(seed);

describe('Spielstart', () => {
  it('ist mit gleichem Startwert identisch', () => {
    expect(JSON.stringify(fresh(7))).toBe(JSON.stringify(fresh(7)));
  });

  it('hat 12 Firmen mit Kursgeschichte und 20 Kontakte', () => {
    const g = fresh();
    expect(g.companies.filter((c) => !c.asset)).toHaveLength(12);
    expect(g.companies.filter((c) => c.asset)).toHaveLength(10);
    expect(g.contacts).toHaveLength(20);
    for (const c of g.companies) {
      expect(c.closes.length).toBeGreaterThan(100);
      expect(c.price).toBeGreaterThan(0);
    }
    expect(g.events.filter((e) => !e.published).length).toBeGreaterThan(0);
  });

  it('beginnt am Montag, 4. Januar 2027 um 9:30', () => {
    expect(formatDate(0)).toContain('4. Jan');
    expect(formatDate(5)).toContain('11. Jan');
    expect(formatClock(0)).toBe('09:30');
    expect(formatClock(TICKS_PER_DAY)).toBe('16:00');
  });
});

describe('Handel', () => {
  it('Kauf und Verkauf verändern Bargeld und Position', () => {
    const g = fresh();
    const c = company(g, 'quillon');
    const r = execute(g, 'quillon', 100);
    expect(r.ok).toBe(true);
    expect(g.positions.quillon.qty).toBe(100);
    expect(g.cash).toBeLessThan(500_000 - 100 * c.price * 0.99);
    execute(g, 'quillon', -100);
    expect(g.positions.quillon).toBeUndefined();
    // Gebühren und Kurswirkung kosten etwas Geld
    expect(g.cash).toBeLessThan(500_000);
    expect(g.cash).toBeGreaterThan(499_000);
  });

  it('Leerverkauf erzeugt eine negative Position und bringt Bargeld', () => {
    const g = fresh();
    execute(g, 'granitek', -1000);
    expect(g.positions.granitek.qty).toBe(-1000);
    expect(g.cash).toBeGreaterThan(500_000);
    execute(g, 'granitek', 1000);
    expect(g.positions.granitek).toBeUndefined();
  });

  it('begrenzt die Position auf den doppelten Hebel', () => {
    const g = fresh();
    expect(buyingPower(g)).toBeCloseTo(1_000_000, -2);
    const c = company(g, 'blackmoor');
    const tooMany = Math.ceil(1_100_000 / c.price);
    expect(execute(g, 'blackmoor', tooMany).ok).toBe(false);
  });

  it('Stop-Loss verkauft, wenn der Kurs fällt', () => {
    const g = fresh();
    execute(g, 'halvorsen', 200);
    const c = company(g, 'halvorsen');
    placeOrder(g, 'halvorsen', 'sell', 200, 'Stop-Loss', c.price * 0.95);
    c.price *= 0.9;
    const msgs = checkOrders(g);
    expect(msgs[0]).toContain('Stop-Loss');
    expect(g.positions.halvorsen).toBeUndefined();
  });

  it('Limit-Kauf wartet auf den Preis', () => {
    const g = fresh();
    const c = company(g, 'overmile');
    placeOrder(g, 'overmile', 'buy', 100, 'Limit', c.price * 0.9);
    expect(checkOrders(g)).toHaveLength(0);
    c.price *= 0.85;
    checkOrders(g);
    expect(g.positions.overmile.qty).toBe(100);
  });

  it('Margin Call schließt alles, wenn das Eigenkapital zu klein wird', () => {
    const g = fresh();
    const c = company(g, 'nimbusphere');
    execute(g, 'nimbusphere', Math.floor(900_000 / c.price));
    c.price *= 0.5;
    expect(checkMargin(g)).toBe(true);
    expect(Object.keys(g.positions)).toHaveLength(0);
    expect(g.mails[0].subject).toContain('Margin Call');
  });
});

describe('Ereignisse und Verdacht', () => {
  function publishNow(g: GameState, companyId: string) {
    const ev = g.events.find((e) => e.companyId === companyId && !e.published)!;
    ev.publishDay = g.day;
    ev.publishTick = g.tick;
    return ev;
  }

  it('eine Meldung bewegt den Kurs in ihre Richtung', () => {
    const g = fresh();
    g.events = [];
    const ev = scheduleEvent(g, { companyId: 'ashgrove', kind: 'staatsauftrag' })!;
    const before = company(g, 'ashgrove').price;
    publishNow(g, 'ashgrove');
    publishDue(g);
    expect(ev.published).toBe(true);
    expect(company(g, 'ashgrove').price).toBeGreaterThan(before);
    expect(g.news[0].text).toBe(ev.headline);
  });

  it('wer vorher passend handelt, gerät unter Verdacht', () => {
    const g = fresh();
    g.events = [];
    scheduleEvent(g, { companyId: 'cindral', kind: 'zulassung' });
    execute(g, 'cindral', Math.floor(300_000 / company(g, 'cindral').price));
    publishNow(g, 'cindral');
    publishDue(g);
    expect(g.suspicion).toBeGreaterThan(10);
    expect(g.hits).toHaveLength(1);
  });

  it('wer gegen die Meldung handelt, bleibt unauffällig', () => {
    const g = fresh();
    g.events = [];
    scheduleEvent(g, { companyId: 'cindral', kind: 'zulassung' });
    execute(g, 'cindral', -1000);
    publishNow(g, 'cindral');
    publishDue(g);
    expect(g.suspicion).toBe(0);
  });

  it('Verdachtsstufen', () => {
    expect(levelOf(0)).toBe(0);
    expect(levelOf(30)).toBe(1);
    expect(levelOf(60)).toBe(2);
    expect(levelOf(90)).toBe(3);
  });
});

describe('Kontakte', () => {
  it('ein Treffen nach Vorliebe stärkt die Beziehung deutlich', () => {
    const g = fresh();
    const before = g.contacts.find((c) => c.id === 'brennan')!.relationship;
    const r = meet(g, 'brennan', 'golf');
    expect(r.ok).toBe(true);
    expect(g.contacts.find((c) => c.id === 'brennan')!.relationship).toBeGreaterThan(before + 8);
    expect(g.appointmentsLeft).toBe(1);
    expect(meet(g, 'brennan', 'golf').ok).toBe(false);
  });

  it('ein Fremder gibt keine Tipps', () => {
    const g = fresh();
    expect(askTip(g, 'grant').ok).toBe(false);
  });

  it('ein Freund verrät irgendwann ein echtes Ereignis', () => {
    let real = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const g = fresh(seed);
      const r = askTip(g, 'brennan');
      if (r.tip?.eventId) real++;
    }
    expect(real).toBeGreaterThan(5);
  });
});

describe('Langzeitlauf', () => {
  it('ein Jahr ohne Eingriffe bleibt stabil', () => {
    const g = fresh(3);
    g.tutorial.active = false;
    runDays(g, 250);
    expect(g.day).toBe(250);
    for (const c of g.companies) {
      expect(Number.isFinite(c.price)).toBe(true);
      expect(c.price).toBeGreaterThan(c.asset ? 0.01 : 0.5);
      expect(c.price).toBeLessThan(c.eps * c.pe * 20);
    }
    // Ohne Handel kosten vor allem Miete und kleine Zwischenfälle
    expect(equity(g)).toBeLessThan(500_000 - 250 * 900 + 30_000);
    expect(equity(g)).toBeGreaterThan(0);
    expect(g.news.length).toBeGreaterThan(50);
  });

  it('advance meldet das Tagesende', () => {
    const g = fresh();
    let ended = false;
    for (let i = 0; i < TICKS_PER_DAY; i++) ended = advance(g).dayEnded || ended;
    expect(ended).toBe(true);
    expect(g.day).toBe(1);
  });
});

describe('Einführung', () => {
  it('der erste Tipp von Walter Brennan ist immer echt', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = newGame(seed);
      const r = askTip(g, 'brennan');
      expect(r.ok).toBe(true);
      expect(r.tip?.eventId).toBeTruthy();
    }
  });
});
