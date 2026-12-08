import { money } from '../sim/format';
import { HEARINGS, TRIAL_OPTIONS, acquittalChance, canChoose, chooseDefense, closeTrial, defenseCost, settlementChance, type TrialOption } from '../sim/justice';
import { useGame, useStore } from '../store';
import { useRef } from 'react';
import { Scene } from './art/Scene';
import { useModal } from './useModal';

const VERDICT: Record<string, string> = {
  freispruch: 'Freispruch',
  vergleich: 'Vergleich',
  schuldig: 'Schuldig',
};

/** Der Gerichtssaal: An jedem Verhandlungstag hält das Spiel an, bis du dich entschieden hast. */
export function Trial() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const t = g.trial!;
  const done = t.verdict !== 'offen';
  const chance = acquittalChance(g);
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, [t.hearing, t.verdict]);

  function why(o: TrialOption): string {
    if (o === 'verteidigung') return `${money(defenseCost(g))}. ${TRIAL_OPTIONS[o].text}`;
    if (o === 'vergleich') return t.hearing < 1 ? 'Erst ab dem zweiten Verhandlungstag.' : `Annahme etwa ${Math.round(settlementChance(g) * 100)} %. Kostet ein Viertel des Kapitals.`;
    if (o === 'kooperation' && t.cooperated) return 'Schon geschehen.';
    return TRIAL_OPTIONS[o].text;
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="trial-title" ref={ref}>
      <div className="overlay-card trial">
        <Scene kind="gericht" label="Gerichtssaal" />
        <p className="muted small">Southern District of New York · Die Vereinigten Staaten gegen {t.accused ?? g.boss.name}</p>
        <h2 id="trial-title">{done ? `Urteil: ${VERDICT[t.verdict]}` : `Verhandlungstag ${t.hearing + 1} von ${HEARINGS}`}</h2>

        <div className="trial-bars">
          <span>Beweislage der Anklage</span>
          <span className="meter low"><i style={{ width: `${t.evidence}%` }} /></span>
          <b>{Math.round(t.evidence)}</b>
          <span>Deine Verteidigung</span>
          <span className="meter"><i style={{ width: `${t.defense}%` }} /></span>
          <b>{Math.round(t.defense)}</b>
        </div>
        {!done && <p className="small">Chance auf Freispruch nach dem letzten Tag: etwa <strong>{Math.round(chance * 100)} %</strong></p>}

        {t.log.length > 0 && (
          <ul className="trial-log small">
            {t.log.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}

        {done ? (
          <>
            <p className="small muted">
              {t.verdict === 'schuldig' && !g.gameOver
                ? 'Die Kanzlei macht unter neuer Führung weiter. Eine zweite Verurteilung überlebt sie nicht.'
                : t.verdict === 'freispruch'
                  ? 'Die Aufsicht hat die Akte nicht geschlossen, nur beiseitegelegt.'
                  : 'Die Sache ist erledigt. Teuer, aber erledigt.'}
            </p>
            <button className="btn primary" onClick={() => act(closeTrial)} data-autofocus>Weiter</button>
          </>
        ) : (
          <div className="trial-opts">
            {(Object.keys(TRIAL_OPTIONS) as TrialOption[]).map((o, i) => (
              <button key={o} className={`btn trial-opt ${o === 'zeugen' ? 'warn' : ''}`} disabled={!canChoose(g, o)} onClick={() => act((g) => chooseDefense(g, o))} data-choice={i + 1}>
                <strong><kbd>{i + 1}</kbd> {TRIAL_OPTIONS[o].label}</strong>
                <span className="small">{why(o)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
