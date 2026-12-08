import { useEffect, useRef, useState } from 'react';
import { exportGame, loadGame, parseSave } from './save';
import { formatDate } from './sim/calendar';
import { DIFFICULTY } from './sim/difficulty';
import type { Difficulty, GameState } from './sim/types';
import { useStore } from './store';
import { Desktop } from './ui/Desktop';
import { Skyline } from './ui/Skyline';

export function App() {
  const hasGame = useStore((s) => s.game !== null);
  return hasGame ? <Desktop /> : <StartScreen />;
}

function StartScreen() {
  const [saved, setSaved] = useState<GameState | null | undefined>(undefined);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [choosing, setChoosing] = useState(false);
  const start = useStore((s) => s.start);
  const newGame = useStore((s) => s.newGame);

  useEffect(() => {
    loadGame().then(setSaved);
  }, []);

  async function onImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      start(parseSave(await file.text()));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Die Datei konnte nicht gelesen werden.');
    }
  }

  return (
    <div className="start">
      <Skyline />
      <div className="start-card">
        <h1>Finanzkanzlei</h1>
        <p className="start-sub">Börse, Einfluss und Insiderwissen in Manhattan</p>
        {choosing ? (
          <div className="start-actions">
            <p className="start-q">Wie schwer soll es werden?</p>
            {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
              <button key={d} className={`btn big diff ${d === 'normal' ? 'primary' : ''}`} onClick={() => newGame(d)}>
                {DIFFICULTY[d].label}
                <span className="btn-note">{DIFFICULTY[d].text}</span>
              </button>
            ))}
            <button className="btn ghost" onClick={() => setChoosing(false)}>Zurück</button>
            {saved && <p className="hint">Ein neues Spiel überschreibt den gespeicherten Stand. Exportiere ihn vorher, wenn du ihn behalten willst.</p>}
          </div>
        ) : (
        <div className="start-actions">
          {saved && (
            <button className="btn primary big" onClick={() => start(saved)}>
              Weiterspielen
              <span className="btn-note">{formatDate(saved.day)}</span>
            </button>
          )}
          <button className={`btn big ${saved ? '' : 'primary'}`} onClick={() => setChoosing(true)} disabled={saved === undefined}>
            Neues Spiel
          </button>
          <button className="btn big ghost" onClick={() => fileRef.current?.click()}>
            Spielstand importieren
          </button>
          {saved && (
            <button className="btn big ghost" onClick={() => exportGame(saved)}>
              Gespeicherten Spielstand exportieren
            </button>
          )}
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onImport} />
        </div>
        )}
        {saved && <p className="hint">Das Spiel speichert automatisch in diesem Browser. Ein neues Spiel überschreibt diesen Stand; exportiere ihn vorher als Datei, wenn du ihn behalten willst.</p>}
        {error && <p className="error">{error}</p>}
        <p className="notice">
          Alle Firmen, Personen und Behörden in diesem Spiel sind erfunden. Das Spiel handelt von Insiderhandel, Bestechung und
          Druck auf Menschen. Das ist in der Wirklichkeit illegal und wird im Spiel als solches behandelt.
        </p>
        <p className="version">Version 0.4 · Phase 4: Karriere, Offshore, Medien</p>
      </div>
    </div>
  );
}
