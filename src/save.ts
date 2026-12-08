import { migrate } from './sim/setup';
import type { GameState } from './sim/types';

// Der Spielstand wird doppelt im Browser gesichert:
// - localStorage: synchron, übersteht auch das plötzliche Schließen des Tabs
// - IndexedDB: Reserve, falls localStorage voll oder gesperrt ist
// Beim Laden gewinnt der jüngere Stand. Alle Schlüssel tragen den Spielnamen,
// weil sich alle Seiten auf lolmann991.github.io einen Speicher teilen.
const DB = 'finanzkanzlei';
const STORE = 'saves';
const KEY = 'autosave';
const LS_KEY = 'finanzkanzlei.autosave';

interface Envelope {
  savedAt: number;
  game: GameState;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Speichert sofort in localStorage und anschließend in IndexedDB. Gibt zurück, ob localStorage geklappt hat. */
export function saveGame(g: GameState): boolean {
  const text = JSON.stringify({ savedAt: Date.now(), game: g } satisfies Envelope);
  let ok = false;
  try {
    localStorage.setItem(LS_KEY, text);
    ok = true;
  } catch {
    ok = false;
  }
  void openDb()
    .then(
      (db) =>
        new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).put(text, KEY);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        }),
    )
    .catch(() => undefined);
  return ok;
}

async function readIdb(): Promise<string | null> {
  try {
    const db = await openDb();
    const text = await new Promise<string | null>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve((req.result as string | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return text;
  } catch {
    return null;
  }
}

function readEnvelope(text: string | null): Envelope | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text);
    // ältere Spielstände waren der Spielstand selbst, ohne Umschlag
    const env: Envelope = raw && raw.game ? raw : { savedAt: 0, game: raw };
    env.game = validate(env.game);
    return env;
  } catch {
    return null;
  }
}

export async function loadGame(): Promise<GameState | null> {
  let ls: string | null = null;
  try {
    ls = localStorage.getItem(LS_KEY);
  } catch {
    ls = null;
  }
  const a = readEnvelope(ls);
  const b = readEnvelope(await readIdb());
  const best = a && b ? (a.savedAt >= b.savedAt ? a : b) : (a ?? b);
  return best ? best.game : null;
}

function validate(g: GameState): GameState {
  const version = (g as unknown as { version?: number })?.version;
  if (!g || (version !== 1 && version !== 2 && version !== 3 && version !== 4 && version !== 5) || !Array.isArray(g.companies) || typeof g.cash !== 'number') {
    throw new Error('Das ist kein gültiger Spielstand.');
  }
  migrate(g);
  g.paused = true;
  return g;
}

/** Liest eine exportierte Datei. */
export function parseSave(text: string): GameState {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Die Datei ist kein gültiger Spielstand.');
  }
  const g = (raw as Envelope)?.game ?? raw;
  return validate(g as GameState);
}

/** Lädt den Spielstand als JSON-Datei herunter. */
export function exportGame(g: GameState): void {
  const text = JSON.stringify({ savedAt: Date.now(), game: g } satisfies Envelope, null, 1);
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const stamp = new Date().toISOString().slice(0, 10);
  a.download = `finanzkanzlei-spieltag-${g.day + 1}-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
