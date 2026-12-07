import { formatShortDate } from '../../sim/calendar';
import { money } from '../../sim/format';
import { company } from '../../sim/market';
import { LAWYER_RELIEF, LEVELS, hireLawyer, lawyerCost } from '../../sim/suspicion';
import { useGame, useStore } from '../../store';

export function Risk() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const s = g.suspicion;

  return (
    <div className="pad risk">
      <div className="risk-head">
        <strong className={`lvl${g.suspicionLevel}`}>{Math.round(s)}</strong>
        <div>
          <h2>{LEVELS[g.suspicionLevel].name}</h2>
          <p className="muted">{LEVELS[g.suspicionLevel].text}</p>
        </div>
      </div>
      <div className="risk-scale" aria-label={`Verdachtswert ${Math.round(s)} von 100`}>
        {LEVELS.map((l, i) => (
          <span key={l.name} className={`seg lvl${i}`} style={{ left: `${l.from}%`, width: `${(LEVELS[i + 1]?.from ?? 100) - l.from}%` }}>
            {l.name}
          </span>
        ))}
        <i style={{ left: `${Math.min(99.5, Math.max(0.5, s))}%` }} />
      </div>
      <p className="muted small">Bei 100 wird Anklage erhoben. Ohne neue Auffälligkeiten sinkt der Wert um 0,5 pro Tag.</p>

      <h3>Was den Verdacht erhöht</h3>
      <ul className="bullets">
        <li>Trades kurz vor einer Meldung, die in die richtige Richtung gehen. Je größer, desto auffälliger.</li>
        <li>Mehrere Treffer hintereinander innerhalb von 20 Tagen.</li>
        <li>Gekaufte Informationen: Zahlungen hinterlassen Spuren.</li>
        <li>Wer auf einen Tipp hin handelt, fällt stärker auf als jemand mit eigener Analyse.</li>
      </ul>

      <h3>Gegenmaßnahme</h3>
      <div className="row wrap">
        <button
          className="btn"
          disabled={g.day < g.lawyerReadyDay || g.cash < lawyerCost(g)}
          onClick={() => {
            const r = act((g) => hireLawyer(g))!;
            toast(r.msg, r.ok);
          }}
        >
          Anwälte einschalten ({money(lawyerCost(g))}, −{LAWYER_RELIEF})
        </button>
        {g.day < g.lawyerReadyDay && <span className="muted small">wieder verfügbar am {formatShortDate(g.lawyerReadyDay)}</span>}
      </div>

      <h3>Auffällige Geschäfte</h3>
      {g.hits.length === 0 ? (
        <p className="muted">Bisher ist nichts aufgefallen.</p>
      ) : (
        <ul className="hits">
          {g.hits.slice(0, 10).map((h, i) => (
            <li key={i}>
              <span className="nowrap">{formatShortDate(h.day)}</span>
              <span>{company(g, h.companyId).ticker}: {h.reason}</span>
              <b>+{Math.round(h.amount)}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
