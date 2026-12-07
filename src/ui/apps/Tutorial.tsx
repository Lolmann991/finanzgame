import { STEPS } from '../../sim/tutorial';
import { useGame, useStore } from '../../store';

export function Tutorial() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const close = useStore((s) => s.close);
  const done = STEPS.filter((s) => g.tutorial.flags[s.flag]).length;
  const next = STEPS.find((s) => !g.tutorial.flags[s.flag]);

  return (
    <div className="pad tutorial">
      <p className="muted small">{done} von {STEPS.length} erledigt</p>
      <ol className="steps">
        {STEPS.map((s) => {
          const ok = !!g.tutorial.flags[s.flag];
          return (
            <li key={s.flag} className={ok ? 'ok' : s === next ? 'next' : ''}>
              <strong>{s.title}</strong>
              {!ok && <span>{s.text}</span>}
            </li>
          );
        })}
      </ol>
      {g.paused && !g.gameOver && <p className="hint">Die Zeit steht. Starte sie oben rechts oder mit der Leertaste.</p>}
      {g.tutorial.finished ? (
        <button className="btn primary" onClick={() => close('tutorial')}>Fertig</button>
      ) : (
        <button
          className="link small"
          onClick={() => {
            act((g) => (g.tutorial.active = false));
            close('tutorial');
          }}
        >
          Einführung überspringen
        </button>
      )}
    </div>
  );
}
