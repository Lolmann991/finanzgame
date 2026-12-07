import type { GameState } from './sim/types';

// Autosave in IndexedDB; fällt auf localStorage zurück, wenn IndexedDB fehlt.
// Alle Schlüssel tragen den Spielnamen, weil sich alle Seiten auf lolmann991.github.io einen Speicher teilen.
const DB = 'finanzkanzlei';
const STORE = 'saves';
const KEY = 'autosave';
const LS_KEY = 'finanzkanzlei.autosave';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveGame(g: GameState): Promise<void> {
  const text = JSON.stringify(g);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(text, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      localStorage.setItem(LS_KEY, text);
    } catch {
      /* Speicher nicht verfügbar: Spiel läuft weiter, nur ohne Autosave */
    }
  }
}

export async function loadGame(): Promise<GameState | null> {
  let text: string | null = null;
  try {
    const db = await openDb();
    text = await new Promise<string | null>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve((req.result as string | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    /* weiter mit localStorage */
  }
  if (!text) {
    try {
      text = localStorage.getItem(LS_KEY);
    } catch {
      text = null;
    }
  }
  if (!text) return null;
  try {
    return parseSave(text);
  } catch {
    return null;
  }
}

export function parseSave(text: string): GameState {
  const g = JSON.parse(text) as GameState;
  if (!g || g.version !== 1 || !Array.isArray(g.companies) || typeof g.cash !== 'number') {
    throw new Error('Das ist kein gültiger Spielstand.');
  }
  g.paused = true;
  return g;
}

export function exportGame(g: GameState): void {
  const blob = new Blob([JSON.stringify(g)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `finanzkanzlei-tag-${g.day + 1}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
