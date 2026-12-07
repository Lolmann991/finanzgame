import { describe, expect, it } from 'vitest';
import { parseSave } from './save';
import { newGame } from './sim/setup';
import { runDays } from './sim/tick';

describe('Spielstand-Datei', () => {
  it('liest einen exportierten Spielstand wieder ein', () => {
    const g = newGame(5);
    g.paused = false;
    runDays(g, 3);
    const text = JSON.stringify({ savedAt: Date.now(), game: g });
    const back = parseSave(text);
    expect(back.day).toBe(3);
    expect(back.cash).toBe(g.cash);
    expect(back.paused).toBe(true);
  });

  it('liest auch das ältere Format ohne Umschlag', () => {
    const g = newGame(6);
    expect(parseSave(JSON.stringify(g)).seed).toBe(6);
  });

  it('lehnt fremde Dateien ab', () => {
    expect(() => parseSave('{"foo":1}')).toThrow();
    expect(() => parseSave('kein json')).toThrow();
  });

  it('ein Spielstand nach einem Jahr bleibt klein genug für den Browser', () => {
    const g = newGame(8);
    runDays(g, 250);
    expect(JSON.stringify(g).length).toBeLessThan(1_500_000);
  });
});
