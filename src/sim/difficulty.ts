import type { Difficulty, GameState } from './types';

// Schwierigkeit: Startkapital beim Spielbeginn, alles andere lässt sich später umstellen.

export const DIFFICULTY: Record<
  Difficulty,
  { label: string; text: string; cash: number; suspicion: number; decay: number; rent: number; rivals: number; crisis: number; stress: number }
> = {
  leicht: {
    label: 'Leicht',
    text: '1 Mio. $ Startkapital. Die Aufsicht ist nachsichtig, die Miete günstiger, Rivalen und Krisen sind seltener.',
    cash: 1_000_000,
    suspicion: 0.7,
    decay: 1.5,
    rent: 0.7,
    rivals: 0.6,
    crisis: 0.7,
    stress: 0.7,
  },
  normal: {
    label: 'Normal',
    text: '500.000 $ Startkapital. So ist das Spiel gedacht.',
    cash: 500_000,
    suspicion: 1,
    decay: 1,
    rent: 1,
    rivals: 1,
    crisis: 1,
    stress: 1,
  },
  hart: {
    label: 'Hart',
    text: '300.000 $ Startkapital. Die Aufsicht schaut genauer hin, Rivalen sind aggressiver, Fehler kosten viel.',
    cash: 300_000,
    suspicion: 1.3,
    decay: 0.7,
    rent: 1.2,
    rivals: 1.4,
    crisis: 1.3,
    stress: 1.25,
  },
};

export const diff = (g: GameState) => DIFFICULTY[g.difficulty ?? 'normal'];

/** Schwierigkeit im laufenden Spiel ändern; das Startkapital bleibt, wie es war. */
export function setDifficulty(g: GameState, d: Difficulty): void {
  g.difficulty = d;
}
