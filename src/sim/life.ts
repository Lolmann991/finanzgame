import { diff } from './difficulty';
import { decorRelief } from './office';
import { addRep, nav, playerWealth } from './firm';
import { scale } from './incidents';
import { addMail, addNews } from './log';
import { clamp, rand } from './rng';
import { addSuspicion } from './suspicion';
import type { GameState } from './types';

// Privatleben: Luxus bringt Ansehen und Erholung, aber auch die Presse.
// Stress steigt mit der Arbeit; die Familie leidet, wenn er zu lange hoch bleibt.

export const PARTNER = 'Kai';

export const LUXURY: Record<string, { label: string; text: string; price: number; upkeep: number; rep: number; relief: number; press: number; family?: number }> = {
  sportwagen: { label: 'Sportwagen', text: 'Italienisch, rot, laut. Die Nachbarn reden.', price: 250_000, upkeep: 150, rep: 1, relief: 0.1, press: 4 },
  kunst: { label: 'Kunstsammlung', text: 'Moderne Kunst für die Wände. Gut für Gespräche auf Empfängen.', price: 900_000, upkeep: 300, rep: 2, relief: 0.1, press: 5 },
  penthouse: { label: 'Penthouse an der Upper East Side', text: 'Blick über den Central Park. Ruhige Abende, wenn man sie sich nimmt.', price: 3_000_000, upkeep: 1_500, rep: 3, relief: 0.3, press: 8 },
  villa: { label: 'Villa in den Hamptons', text: 'Wochenenden am Meer. Die Familie liebt es.', price: 9_000_000, upkeep: 4_000, rep: 4, relief: 0.5, press: 10, family: 0.08 },
  yacht: { label: 'Yacht', text: '50 Meter, eigene Crew. Wichtige Leute kommen gern an Bord.', price: 30_000_000, upkeep: 14_000, rep: 5, relief: 0.45, press: 18 },
};

/** Was man beim Verkauf zurückbekommt */
export const RESALE = 0.8;

export const owns = (g: GameState, id: string) => g.life.properties.some((p) => p.id === id);
export const propertyValue = (g: GameState) => g.life.properties.reduce((s, p) => s + p.paid * RESALE, 0);

/** Privatvermögen: Fondsanteile, Immobilien und Luxus, Nummernkonto */
export const privateWealth = (g: GameState) => playerWealth(g) + propertyValue(g) + g.offshore.stash;

/**
 * Entnahme aus dem Fonds: Der Spieler verkauft eigene Anteile.
 * Das Geld verlässt die Kanzlei, das verwaltete Kapital sinkt.
 */
export function takeOut(g: GameState, amount: number, force = false): boolean {
  if (!force && (g.cash < amount || playerWealth(g) < amount)) return false;
  const units = amount / Math.max(0.01, nav(g));
  g.cash -= amount;
  g.fund.units = Math.max(0, g.fund.units - units);
  g.fund.playerUnits = Math.max(0, g.fund.playerUnits - units);
  return true;
}

export function buyProperty(g: GameState, id: string): { ok: boolean; msg: string } {
  const l = LUXURY[id];
  if (!l) return { ok: false, msg: 'Gibt es nicht.' };
  if (owns(g, id)) return { ok: false, msg: 'Das hast du schon.' };
  if (!takeOut(g, l.price)) return { ok: false, msg: 'Dafür reicht dein eigener Anteil am Fonds oder das Bargeld nicht.' };
  g.life.properties.push({ id, paid: l.price, day: g.day });
  addRep(g, l.rep);
  g.life.press = clamp(g.life.press + l.press, 0, 100);
  if (l.price >= 3_000_000) addNews(g, `${g.boss.name} von ${g.firm.name} gönnt sich: ${l.label}.`, null, 0);
  return { ok: true, msg: `${l.label} gehört jetzt dir. Ruf +${l.rep}, aber die Presse schaut genauer hin.` };
}

export function sellProperty(g: GameState, id: string): { ok: boolean; msg: string } {
  const p = g.life.properties.find((x) => x.id === id);
  if (!p) return { ok: false, msg: 'Das gehört dir nicht.' };
  const price = Math.round(p.paid * RESALE);
  // Der Erlös fließt zurück in den Fonds, als neue Anteile des Spielers.
  const units = price / Math.max(0.01, nav(g));
  g.cash += price;
  g.fund.units += units;
  g.fund.playerUnits += units;
  g.life.properties = g.life.properties.filter((x) => x.id !== id);
  return { ok: true, msg: `${LUXURY[id].label} verkauft für ${price.toLocaleString('de-DE')} $.` };
}

export const FREE_COOLDOWN = 5;

/** Ein freies Wochenende: heute keine Termine mehr, dafür weniger Stress und eine zufriedene Familie. */
export function takeWeekend(g: GameState): { ok: boolean; msg: string } {
  if (g.day < g.life.freeReadyDay) return { ok: false, msg: `Das nächste freie Wochenende geht in ${g.life.freeReadyDay - g.day} Tagen.` };
  if (g.trial) return { ok: false, msg: 'Mitten im Prozess? Keine Chance.' };
  g.appointmentsLeft = 0;
  g.life.stress = clamp(g.life.stress - 15, 0, 100);
  if (!g.life.divorced) g.life.family = clamp(g.life.family + 8, 0, 100);
  g.life.freeReadyDay = g.day + FREE_COOLDOWN;
  return { ok: true, msg: g.life.divorced ? 'Ein ruhiges Wochenende. Stress −15.' : `Ein Wochenende mit ${PARTNER} und den Kindern. Stress −15, Familie +8.` };
}

export const vacationCost = (g: GameState) => 25_000 * scale(g);
export const VACATION_DAYS = 5;

/** Urlaub: fünf Tage ohne Termine. Die Märkte laufen weiter. */
export function takeVacation(g: GameState): { ok: boolean; msg: string } {
  if (g.trial) return { ok: false, msg: 'Während des Prozesses darfst du das Land nicht verlassen.' };
  if (g.day < g.life.awayUntil) return { ok: false, msg: 'Du bist schon weg.' };
  const cost = vacationCost(g);
  if (!takeOut(g, cost)) return { ok: false, msg: 'Dafür reicht das Geld nicht.' };
  g.life.awayUntil = g.day + 1 + VACATION_DAYS;
  g.appointmentsLeft = 0;
  if (!g.life.divorced) g.life.family = clamp(g.life.family + 15, 0, 100);
  return { ok: true, msg: `Fünf Tage Urlaub ab morgen. Keine Termine, aber Börse, Mails und Entscheidungen laufen weiter.` };
}

export const away = (g: GameState) => g.day < g.life.awayUntil;

/** Wie sehr die Arbeit gerade drückt, pro Tag */
export function workload(g: GameState): number {
  const mandates = g.mandates.filter((m) => m.status === 'aktiv').length;
  const ventures = g.ventures.filter((v) => v.status === 'gekauft').length;
  const crisis = g.crisis && g.day >= g.crisis.startDay && g.day < g.crisis.endDay ? 0.3 : 0;
  return (0.25 + 0.15 * mandates + 0.2 * ventures + 0.04 * g.staff.length + 0.35 * g.suspicionLevel + (g.trial ? 1.5 : 0) + crisis + 0.1 * g.media.length) * diff(g).stress;
}

/** Wie viel Stress pro Tag abgebaut wird */
export function relief(g: GameState): number {
  return 0.6 + g.life.properties.reduce((s, p) => s + (LUXURY[p.id]?.relief ?? 0), 0) + decorRelief(g);
}

export function dailyLife(g: GameState): void {
  const L = g.life;
  const before = L.stress;
  if (away(g)) L.stress = clamp(L.stress - 5, 0, 100);
  else L.stress = clamp(L.stress + workload(g) - relief(g), 0, 100);

  if (before < 75 && L.stress >= 75) {
    addMail(g, L.divorced ? 'Dein Hausarzt' : PARTNER, 'Du siehst schlecht aus', 'Du schläfst kaum noch und bist ständig gereizt. Nimm dir ein Wochenende frei, bevor es zu spät ist.\n\nBei so viel Stress schaffst du weniger Termine am Tag.');
  }
  if (L.stress >= 100) collapse(g);

  // Familie
  if (!L.divorced) {
    const villa = L.properties.reduce((s, p) => s + (LUXURY[p.id]?.family ?? 0), 0);
    const before = L.family;
    L.family = clamp(L.family + (L.stress < 40 ? 0.08 : -(L.stress - 40) * 0.006) + villa, 0, 100);
    if (before >= 25 && L.family < 25) {
      addMail(g, PARTNER, 'Wir müssen reden', 'Du bist nie da. Die Kinder fragen schon nicht mehr nach dir. So geht es nicht weiter.\n\nWenn sich nichts ändert, ziehe ich aus.');
    }
    if (L.family <= 0) divorce(g);
  }

  // Presse
  L.press = clamp(L.press - 0.25, 0, 100);
  if (L.press >= 60 && rand(g) < 0.03) {
    addRep(g, -1.5);
    addSuspicion(g, 2);
    addNews(g, `Klatschblatt: „So protzt ${g.boss.name} mit dem Geld der Anleger.“`, null, -1);
  }

  // Unterhalt für Luxus kommt aus dem eigenen Anteil.
  const upkeep = L.properties.reduce((s, p) => s + (LUXURY[p.id]?.upkeep ?? 0), 0);
  if (upkeep > 0) takeOut(g, upkeep, true);
}

/** Zusammenbruch: zehn Tage Klinik. Beim dritten Mal ist Schluss. */
function collapse(g: GameState): void {
  const L = g.life;
  L.collapses += 1;
  L.stress = 45;
  L.awayUntil = g.day + 1 + 10;
  addRep(g, -3);
  L.press = clamp(L.press + 10, 0, 100);
  if (!L.divorced) L.family = clamp(L.family - 10, 0, 100);
  addNews(g, `${g.boss.name} nach Zusammenbruch in einer Klinik in Connecticut.`, null, -1);
  if (L.collapses >= 3) {
    addMail(g, 'Klinik Silver Hill', 'Ärztliche Anordnung', 'Dritter Zusammenbruch. Ab heute arbeitest du nicht mehr. Die Kanzlei wird abgewickelt.');
    g.gameOver = { reason: 'zusammenbruch', day: g.day };
    return;
  }
  addMail(
    g,
    'Klinik Silver Hill',
    'Zehn Tage Ruhe',
    `Du bist im Büro zusammengebrochen. Zehn Tage keine Termine. Die Kanzlei läuft weiter, Mails und Börse auch.\n\nDas war Zusammenbruch Nummer ${L.collapses}. Beim dritten Mal ist die Karriere vorbei.`,
  );
}

/** Scheidung: Unterhalt und Vermögensaufteilung. */
function divorce(g: GameState): void {
  const L = g.life;
  L.divorced = true;
  L.family = 0;
  const share = Math.max(0, playerWealth(g)) * 0.3;
  takeOut(g, share, true);
  let villa = '';
  if (owns(g, 'villa')) {
    L.properties = L.properties.filter((p) => p.id !== 'villa');
    villa = ' Die Villa in den Hamptons geht an Kai.';
  }
  L.stress = clamp(L.stress + 20, 0, 100);
  L.press = clamp(L.press + 20, 0, 100);
  addRep(g, -2);
  addNews(g, `Scheidung bei ${g.boss.name}: Es geht um Millionen.`, null, -1);
  addMail(g, 'Anwälte von Kai', 'Scheidung', `Die Ehe ist geschieden. Unsere Mandantschaft erhält ${Math.round(share).toLocaleString('de-DE')} $ aus deinem Anteil am Fonds.${villa}`);
}
