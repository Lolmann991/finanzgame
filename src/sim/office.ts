import { ownerCash, STAGES } from './firm';
import type { Device, GameState, OfficeStyle } from './types';

// Das Chefbüro: Arbeitsgerät, Einrichtung und Etage. Das Gerät bestimmt, wie viele Programme gleichzeitig offen sein können.

export interface DeviceDef {
  name: string;
  label: string;
  text: string;
  price: number;
  minStage: number;
  windows: number;
}

export const DEVICES: Record<Device, DeviceDef> = {
  laptop: { name: 'Lumen Book 14', label: 'Laptop', text: 'Ein dünner Laptop. Auf dem kleinen Bildschirm passen drei Programme nebeneinander.', price: 0, minStage: 0, windows: 3 },
  studio: { name: 'Lumen Studio 32', label: 'Großer Bildschirm', text: 'Ein Rechner mit 32-Zoll-Bildschirm. Platz für sechs Programme.', price: 25_000, minStage: 0, windows: 6 },
  station: { name: 'Lumen Trading Wall', label: 'Handelsplatz', text: 'Drei große Bildschirme und eine Kursleiste darüber, wie bei den großen Häusern. Programme ohne Grenze.', price: 250_000, minStage: 1, windows: 12 },
};

export const DEVICE_ORDER: Device[] = ['laptop', 'studio', 'station'];

export const STYLES: Record<OfficeStyle, { label: string; text: string }> = {
  modern: { label: 'Modern', text: 'Heller Stein, weißer Schreibtisch, viel Glas.' },
  klassisch: { label: 'Klassisch', text: 'Nussbaum, grünes Leder, Bücherwände und eine Messinglampe.' },
};

export interface DecorDef {
  label: string;
  text: string;
  price: number;
  /** weniger Stress am Tag */
  relief: number;
}

export const DECOR: Record<string, DecorDef> = {
  pflanze: { label: 'Zimmerpflanze', text: 'Eine große Monstera am Fenster.', price: 1_500, relief: 0.1 },
  globus: { label: 'Globus-Bar', text: 'Ein alter Globus, innen ein Fach für Whisky.', price: 12_000, relief: 0.15 },
  gemaelde: { label: 'Gemälde', text: 'Ein großes abstraktes Bild für die Wand.', price: 40_000, relief: 0.2 },
};

/** Etage nach Ausbaustufe: je größer die Kanzlei, desto höher das Büro */
export const FLOORS = [4, 14, 31, 52, 78];

export const floorOf = (g: GameState) => FLOORS[g.firm.stage] ?? FLOORS[0];
export const floorLabel = (g: GameState) => `${floorOf(g)}. Etage · ${STAGES[g.firm.stage].office}`;
export const maxWindows = (g: GameState) => DEVICES[g.office?.device ?? 'laptop'].windows;
export const decorRelief = (g: GameState) => (g.office?.decor ?? []).reduce((s, d) => s + (DECOR[d]?.relief ?? 0), 0);

/** Umbau wird mit der Fläche teurer */
export const restyleCost = (g: GameState) => 20_000 * (g.firm.stage + 1) ** 2;

export function buyDevice(g: GameState, d: Device): { ok: boolean; msg: string } {
  const def = DEVICES[d];
  if (DEVICE_ORDER.indexOf(d) <= DEVICE_ORDER.indexOf(g.office.device)) return { ok: false, msg: 'Das hast du schon oder etwas Besseres.' };
  if (g.firm.stage < def.minStage) return { ok: false, msg: `Erst ab ${STAGES[def.minStage].name}.` };
  if (g.cash < def.price) return { ok: false, msg: 'Dafür fehlt das Bargeld.' };
  ownerCash(g, -def.price);
  g.office.device = d;
  return { ok: true, msg: `${def.name} steht auf dem Schreibtisch. Jetzt passen ${def.windows === 12 ? 'beliebig viele' : def.windows} Programme auf den Bildschirm.` };
}

export function setStyle(g: GameState, s: OfficeStyle): { ok: boolean; msg: string } {
  if (g.office.style === s) return { ok: false, msg: 'So ist das Büro schon eingerichtet.' };
  const cost = restyleCost(g);
  if (g.cash < cost) return { ok: false, msg: 'Dafür fehlt das Bargeld.' };
  ownerCash(g, -cost);
  g.office.style = s;
  return { ok: true, msg: `Das Büro ist jetzt ${STYLES[s].label.toLowerCase()} eingerichtet.` };
}

export function buyDecor(g: GameState, id: string): { ok: boolean; msg: string } {
  const d = DECOR[id];
  if (!d) return { ok: false, msg: 'Gibt es nicht.' };
  if (g.office.decor.includes(id)) return { ok: false, msg: 'Steht schon im Büro.' };
  if (g.cash < d.price) return { ok: false, msg: 'Dafür fehlt das Bargeld.' };
  ownerCash(g, -d.price);
  g.office.decor.push(id);
  return { ok: true, msg: `${d.label} gekauft.` };
}
