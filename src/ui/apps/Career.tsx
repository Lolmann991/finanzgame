import { useState } from 'react';
import { ABSTURZ, CHAPTERS, ENDINGS, KIND_LABEL, available, chooseEnding, summary } from '../../sim/career';
import { DIFFICULTY, setDifficulty } from '../../sim/difficulty';
import { bigMoney } from '../../sim/format';
import type { Difficulty } from '../../sim/types';
import { useGame, useStore } from '../../store';

export function Career() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [confirm, setConfirm] = useState<string | null>(null);
  const c = g.career;
  const ch = CHAPTERS[c.chapter];
  const s = summary(g);

  return (
    <div className="pad career">
      <ol className="ladder chapters" aria-label="Kapitel">
        {CHAPTERS.map((x, i) => (
          <li key={x.title} className={i < c.chapter ? 'done' : i === c.chapter ? 'now' : ''}>
            <i />
            <span>{x.place}</span>
          </li>
        ))}
      </ol>

      <h2>{ch.title}</h2>
      {c.open && c.ending && <p className="muted small">Offenes Spiel: Deine Geschichte ist erzählt ({ENDINGS.find((e) => e.id === c.ending!.id)?.title}). Jetzt spielst du ohne Ziel weiter.</p>}
      <p className="pre story">{ch.intro}</p>

      {ch.goals.length > 0 && (
        <ul className="goals">
          {ch.goals.map((goal) => {
            const done = goal.done(g);
            return (
              <li key={goal.id} className={done ? 'ok' : ''}>
                <span className="check" aria-hidden="true">{done ? '✓' : ''}</span>
                <span>{goal.label}</span>
                {goal.progress && !done && <span className="muted small">{goal.progress(g)}</span>}
              </li>
            );
          })}
        </ul>
      )}

      <h3>Enden</h3>
      <p className="muted small">Ein gutes oder zwiespältiges Ende beendet die Geschichte. Danach kannst du meist im offenen Spiel weitermachen.</p>
      <div className="endings">
        {ENDINGS.map((e) => {
          const ok = available(g, e);
          const early = c.chapter < e.from;
          return (
            <article key={e.id} className={`ending ${e.kind} ${ok ? 'ready' : ''}`}>
              <header>
                <strong>{e.title}</strong>
                <span className={`kind ${e.kind}`}>{KIND_LABEL[e.kind]}</span>
              </header>
              <p className="small">{e.need}</p>
              {c.ending ? null : ok ? (
                confirm === e.id ? (
                  <div className="row wrap">
                    <button
                      className="btn small primary"
                      onClick={() => {
                        const r = act((g) => chooseEnding(g, e.id))!;
                        toast(r.msg, r.ok);
                        setConfirm(null);
                      }}
                    >
                      Ja, so endet es
                    </button>
                    <button className="btn small ghost" onClick={() => setConfirm(null)}>Doch nicht</button>
                  </div>
                ) : (
                  <button className="btn small" onClick={() => setConfirm(e.id)}>Dieses Ende wählen</button>
                )
              ) : (
                <p className="muted small">{early ? `Erst ab ${CHAPTERS[e.from].title.split(':')[0]}.` : 'Bedingungen noch nicht erfüllt.'}</p>
              )}
            </article>
          );
        })}
        {Object.entries(ABSTURZ).map(([id, a]) => (
          <article key={id} className="ending absturz">
            <header>
              <strong>{a.title}</strong>
              <span className="kind absturz">{KIND_LABEL.absturz}</span>
            </header>
            <p className="small muted">
              {id === 'bankrott' ? 'Wenn dein eigenes Kapital zehn Tage lang aufgebraucht ist oder ein Margin Call alles vernichtet.' : id === 'anklage' ? 'Nach der zweiten Verurteilung.' : 'Nach dem dritten Zusammenbruch durch Stress.'}
            </p>
          </article>
        ))}
      </div>

      <h3>Bilanz</h3>
      <div className="kpis">
        <div><span>Privatvermögen</span><strong>{bigMoney(s.wealth)}</strong><em>Anteil am Fonds {bigMoney(s.fundShare)}</em></div>
        <div><span>Spieltage</span><strong>{s.days}</strong><em>{s.bosses > 1 ? `${s.bosses}. Chef` : 'Gründung'}</em></div>
        <div><span>Mandate erfolgreich</span><strong>{s.mandates}</strong><em>Turnarounds {s.turnarounds}</em></div>
        <div><span>Verurteilungen</span><strong>{s.convictions}</strong><em>Offshore-Geschäfte {g.career.stats.offshore}</em></div>
      </div>

      <h3>Schwierigkeit</h3>
      <div className="row wrap" role="radiogroup" aria-label="Schwierigkeit">
        {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
          <button key={d} role="radio" aria-checked={g.difficulty === d} className={`chip ${g.difficulty === d ? 'on' : ''}`} onClick={() => act((g) => setDifficulty(g, d))}>
            {DIFFICULTY[d].label}
          </button>
        ))}
      </div>
      <p className="muted small">{DIFFICULTY[g.difficulty].text} Im laufenden Spiel ändert sich alles außer dem Startkapital.</p>
    </div>
  );
}
