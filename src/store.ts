import { create } from 'zustand';
import { saveGame } from './save';
import { maxWindows } from './sim/office';
import { newGame } from './sim/setup';
import { advance } from './sim/tick';
import type { Difficulty, GameState } from './sim/types';
import { markTutorial, type TutorialFlag } from './sim/tutorial';
import { sfx, useSettings } from './ui/audio';

export type AppId = 'market' | 'portfolio' | 'contacts' | 'mail' | 'news' | 'risk' | 'firm' | 'staff' | 'mandates' | 'investors' | 'deals' | 'career' | 'media' | 'life' | 'offshore' | 'tutorial' | 'settings' | 'help';

export interface Win {
  id: AppId;
  x: number;
  y: number;
  z: number;
}

interface Toast {
  id: number;
  text: string;
  ok: boolean;
}

interface Store {
  game: GameState | null;
  /** Zähler, der bei jeder Änderung am Spiel steigt; der Spielstand selbst wird direkt verändert. */
  rev: number;
  windows: Win[];
  topZ: number;
  /** Blick ins 3D-Büro oder auf den Bildschirm */
  view: 'office' | 'desktop';
  setView: (v: 'office' | 'desktop') => void;
  selectedCompany: string;
  selectedContact: string;
  selectedMail: string | null;
  toasts: Toast[];
  lastSaved: number | null;
  saveNow: (silent?: boolean) => boolean;
  start: (g: GameState) => void;
  newGame: (difficulty?: Difficulty) => void;
  quit: () => void;
  step: () => void;
  act: <T>(fn: (g: GameState) => T) => T | undefined;
  open: (id: AppId) => void;
  close: (id: AppId) => void;
  toggle: (id: AppId) => void;
  focus: (id: AppId) => void;
  /** Holt das unterste Fenster nach vorn (Taste W) und liefert es */
  cycle: () => AppId | null;
  move: (id: AppId, x: number, y: number) => void;
  selectCompany: (id: string) => void;
  selectContact: (id: string) => void;
  selectMail: (id: string | null) => void;
  toast: (text: string, ok?: boolean) => void;
  tutorial: (flag: TutorialFlag) => void;
}

export const DEFAULT_POS: Record<AppId, { x: number; y: number }> = {
  market: { x: 24, y: 16 },
  portfolio: { x: 120, y: 60 },
  contacts: { x: 80, y: 40 },
  mail: { x: 160, y: 30 },
  news: { x: 200, y: 70 },
  risk: { x: 260, y: 50 },
  firm: { x: 60, y: 24 },
  staff: { x: 100, y: 36 },
  mandates: { x: 140, y: 28 },
  investors: { x: 180, y: 44 },
  deals: { x: 120, y: 20 },
  career: { x: 90, y: 18 },
  media: { x: 150, y: 30 },
  life: { x: 200, y: 40 },
  offshore: { x: 230, y: 26 },
  tutorial: { x: -1, y: 16 },
  settings: { x: 220, y: 40 },
  help: { x: 180, y: 24 },
};

let toastId = 0;

export const useStore = create<Store>((set, get) => ({
  game: null,
  rev: 0,
  windows: [],
  topZ: 1,
  view: 'office',
  setView: (view) => set({ view }),
  selectedCompany: 'quillon',
  selectedContact: 'brennan',
  selectedMail: null,
  toasts: [],
  lastSaved: null,

  saveNow: (silent = true) => {
    const g = get().game;
    if (!g) return false;
    const ok = saveGame(g);
    set({ lastSaved: Date.now() });
    if (!silent) get().toast(ok ? 'Spielstand im Browser gespeichert.' : 'Speichern im Browser nicht möglich. Bitte exportieren.', ok);
    return ok;
  },

  start: (g) => {
    const windows: Win[] = g.tutorial.active && !g.tutorial.finished
      ? [
          { id: 'mail', ...DEFAULT_POS.mail, z: 1 },
          { id: 'tutorial', ...DEFAULT_POS.tutorial, z: 2 },
        ]
      : [{ id: 'market', ...DEFAULT_POS.market, z: 1 }];
    set({ game: g, rev: get().rev + 1, windows, topZ: 3, selectedMail: g.mails[0]?.id ?? null, view: useSettings.getState().startView });
    get().saveNow();
  },

  newGame: (difficulty) => {
    get().start(newGame(undefined, { difficulty }));
  },

  quit: () => {
    const g = get().game;
    if (g) get().saveNow();
    set({ game: null, windows: [] });
  },

  step: () => {
    const g = get().game;
    // Während eines Gesprächs steht die Zeit still.
    if (!g || g.paused || g.gameOver || g.dialogue || g.trial?.pending || (g.career.ending && !g.career.open)) return;
    const r = advance(g);
    for (const m of r.messages) get().toast(m, !m.includes('nicht'));
    // Autosave: bei Tagesende, bei Spielende und viermal pro Spieltag
    if (r.dayEnded || g.gameOver || g.tick % 15 === 0) get().saveNow();
    set({ rev: get().rev + 1 });
  },

  act: (fn) => {
    const g = get().game;
    if (!g) return undefined;
    const out = fn(g);
    set({ rev: get().rev + 1 });
    get().saveNow();
    return out;
  },

  open: (id) => {
    const { windows, topZ } = get();
    const w = windows.find((x) => x.id === id);
    if (w) {
      set({ windows: windows.map((x) => (x.id === id ? { ...x, z: topZ } : x)), topZ: topZ + 1 });
    } else {
      // Auf einen kleinen Bildschirm passen nur wenige Programme: das älteste geht zu.
      const g = get().game;
      let rest = windows;
      if (g && rest.length >= maxWindows(g)) {
        const oldest = [...rest].sort((a, b) => a.z - b.z)[0];
        rest = rest.filter((x) => x !== oldest);
      }
      set({ windows: [...rest, { id, ...DEFAULT_POS[id], z: topZ }], topZ: topZ + 1 });
      sfx('open');
    }
    if (id === 'market') get().tutorial('market');
    if (id === 'risk') get().tutorial('risk');
  },

  close: (id) => {
    if (!get().windows.some((w) => w.id === id)) return;
    set({ windows: get().windows.filter((w) => w.id !== id) });
    sfx('close');
  },

  toggle: (id) => {
    const { windows, topZ } = get();
    const w = windows.find((x) => x.id === id);
    if (w && w.z === topZ - 1) get().close(id);
    else get().open(id);
  },

  focus: (id) => {
    const { windows, topZ } = get();
    const w = windows.find((x) => x.id === id);
    if (!w || w.z === topZ - 1) return;
    set({ windows: windows.map((x) => (x.id === id ? { ...x, z: topZ } : x)), topZ: topZ + 1 });
  },

  cycle: () => {
    const { windows } = get();
    if (windows.length === 0) return null;
    const bottom = [...windows].sort((a, b) => a.z - b.z)[0];
    get().focus(bottom.id);
    return bottom.id;
  },

  move: (id, x, y) => set({ windows: get().windows.map((w) => (w.id === id ? { ...w, x, y } : w)) }),

  selectCompany: (id) => set({ selectedCompany: id }),
  selectContact: (id) => set({ selectedContact: id }),
  selectMail: (id) => set({ selectedMail: id }),

  toast: (text, ok = true) => {
    const t = { id: ++toastId, text, ok };
    set({ toasts: [...get().toasts.slice(-3), t] });
    sfx(ok ? 'ok' : 'bad');
    setTimeout(() => set({ toasts: get().toasts.filter((x) => x.id !== t.id) }), 4500);
  },

  tutorial: (flag) => {
    const g = get().game;
    if (!g) return;
    markTutorial(g, flag);
    set({ rev: get().rev + 1 });
  },
}));

/** Liefert den Spielstand und zeichnet neu, sobald er sich ändert. */
export function useGame(): GameState {
  useStore((s) => s.rev);
  return useStore.getState().game as GameState;
}
