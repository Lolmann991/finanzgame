import type { GameState } from './types';

// Mulberry32: kleiner, schneller Zufallsgenerator mit 32-Bit-Zustand.
// Der Zustand liegt im Spielstand, so verläuft ein Spiel mit gleichem Startwert immer gleich.
export function rand(g: GameState): number {
  g.rng = (g.rng + 0x6d2b79f5) | 0;
  let t = g.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function gauss(g: GameState): number {
  const u = Math.max(rand(g), 1e-12);
  const v = rand(g);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function between(g: GameState, min: number, max: number): number {
  return min + (max - min) * rand(g);
}

export function intBetween(g: GameState, min: number, max: number): number {
  return Math.floor(between(g, min, max + 1));
}

export function pick<T>(g: GameState, items: readonly T[]): T {
  return items[Math.floor(rand(g) * items.length)];
}

export function weighted<T extends { weight: number }>(g: GameState, items: readonly T[]): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = rand(g) * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

export function newId(g: GameState, prefix: string): string {
  g.nextId += 1;
  return `${prefix}${g.nextId}`;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
