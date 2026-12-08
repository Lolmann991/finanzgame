import { describe, expect, it } from 'vitest';
import { parseSave } from '../save';
import { company, stocks } from './market';
import { CONTRACT, RATE, blackScholes, buyOption, optionPrice, optionsValue, sellOption, settleOptions, strikes } from './options';
import { newGame } from './setup';
import { runDays } from './tick';
import { equity } from './trading';
import type { GameState } from './types';

const fresh = (seed = 42) => {
  const g = newGame(seed, { tutorial: false, difficulty: 'normal' });
  g.firm.stage = 1;
  return g;
};

describe('Krypto', () => {
  it('drei Coins mit eigener Kursgeschichte, deutlich wilder als Aktien', () => {
    const g = fresh();
    const coins = g.companies.filter((c) => c.asset === 'krypto');
    expect(coins.map((c) => c.id).sort()).toEqual(['hly', 'mcat', 'qrk']);
    const ret = (closes: number[]) => {
      const r = closes.slice(1).map((x, i) => Math.log(x / closes[i]));
      const m = r.reduce((a, b) => a + b, 0) / r.length;
      return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / r.length);
    };
    const coinVol = Math.min(...coins.map((c) => ret(c.closes)));
    const stockVol = Math.max(...stocks(g).map((c) => ret(c.closes)));
    expect(coinVol).toBeGreaterThan(stockVol * 0.5);
    runDays(g, 30);
    for (const c of coins) expect(c.price).toBeGreaterThan(0);
  });
});

describe('Optionen', () => {
  it('Black-Scholes hält die Put-Call-Parität', () => {
    const s = 100, k = 105, t = 0.25, v = 0.3;
    const c = blackScholes('call', s, k, t, v);
    const p = blackScholes('put', s, k, t, v);
    expect(c - p).toBeCloseTo(s - k * Math.exp(-RATE * t), 3);
    expect(blackScholes('call', 120, 100, 0, 0.3)).toBe(20);
    expect(blackScholes('put', 120, 100, 0, 0.3)).toBe(0);
  });

  it('erst ab Kanzlei, nur auf Aktien', () => {
    const g = newGame(1, { tutorial: false, difficulty: 'normal' });
    const c = stocks(g)[0];
    expect(buyOption(g, c.id, 'call', strikes(c)[3], 30, 1).ok).toBe(false);
    g.firm.stage = 1;
    expect(buyOption(g, 'qrk', 'call', 100, 30, 1).ok).toBe(false);
    expect(buyOption(g, c.id, 'call', strikes(c)[3], 30, 1).ok).toBe(true);
  });

  it('Kauf kostet Bargeld, das Kapital bleibt fast gleich, Verkauf mit Abschlag', () => {
    const g = fresh(3);
    const c = stocks(g)[2];
    const k = strikes(c)[3];
    const before = equity(g);
    const r = buyOption(g, c.id, 'call', k, 30, 10);
    expect(r.ok).toBe(true);
    expect(g.options).toHaveLength(1);
    expect(optionsValue(g)).toBeGreaterThan(0);
    expect(equity(g)).toBeLessThan(before);
    expect(equity(g)).toBeGreaterThan(before * 0.97);
    expect(g.trades[0].option).toBe(true);
    expect(g.trades[0].qty).toBe(10 * CONTRACT);
    const cash = g.cash;
    expect(sellOption(g, g.options[0].id, 4).ok).toBe(true);
    expect(g.options[0].contracts).toBe(6);
    expect(g.cash).toBeGreaterThan(cash);
  });

  it('bei Fälligkeit wird der innere Wert ausgezahlt', () => {
    const g = fresh(5);
    const c = stocks(g)[0];
    const k = strikes(c)[3];
    expect(buyOption(g, c.id, 'call', k, 10, 2).ok).toBe(true);
    expect(buyOption(g, c.id, 'put', k, 10, 2).ok).toBe(true);
    runDays(g, 9);
    expect(g.options).toHaveLength(2);
    const cash = g.cash;
    company(g, c.id).price = k + 3;
    settleOptions(g);
    expect(g.options).toHaveLength(0);
    expect(g.cash - cash).toBeCloseTo(3 * 2 * CONTRACT, 6);
    const mail = g.mails.find((m) => m.subject === 'Optionen fällig');
    expect(mail!.body).toContain('wertlos verfallen');
    expect(mail!.body).toContain('ausgezahlt');
  });

  it('Restlaufzeit lässt den Zeitwert schmelzen', () => {
    const g = fresh(8);
    const c = stocks(g)[1];
    const k = strikes(c)[3];
    const long = optionPrice(g, c.id, 'call', k, g.day + 59);
    const short = optionPrice(g, c.id, 'call', k, g.day + 4);
    expect(long).toBeGreaterThan(short);
    expect(company(g, c.id).price).toBeGreaterThan(0);
  });
});

describe('Spielstände', () => {
  it('ein Phase-4-Spielstand bekommt Krypto, Optionen und ein Büro', () => {
    const g = fresh(13) as unknown as Record<string, unknown> & GameState;
    g.companies = g.companies.filter((c) => c.asset !== 'krypto');
    delete (g as Record<string, unknown>).options;
    delete (g as Record<string, unknown>).office;
    (g as { version: number }).version = 4;
    const back = parseSave(JSON.stringify(g));
    expect(back.version).toBe(5);
    expect(back.options).toEqual([]);
    expect(back.office.device).toBe('laptop');
    const coins = back.companies.filter((c) => c.asset === 'krypto');
    expect(coins).toHaveLength(3);
    for (const c of coins) expect(c.closes.length).toBeGreaterThan(100);
    runDays(back, 5);
    expect(Number.isFinite(equity(back))).toBe(true);
  });
});
