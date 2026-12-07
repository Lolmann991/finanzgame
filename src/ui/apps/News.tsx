import { formatClock, formatShortDate } from '../../sim/calendar';
import { company } from '../../sim/market';
import { useGame, useStore } from '../../store';

export function News() {
  const g = useGame();
  const open = useStore((s) => s.open);
  const select = useStore((s) => s.selectCompany);
  const mood = g.sentiment;
  const moodLabel = mood < -0.5 ? 'Panik' : mood < -0.15 ? 'Nervös' : mood < 0.15 ? 'Neutral' : mood < 0.5 ? 'Zuversichtlich' : 'Euphorie';

  return (
    <div className="pad news">
      <div className="mood">
        <span>Marktstimmung</span>
        <div className="mood-scale" aria-hidden="true">
          <i style={{ left: `${(mood + 1) * 50}%` }} />
        </div>
        <strong>{moodLabel}</strong>
      </div>
      <div className="mood-ends muted small"><span>Panik</span><span>Euphorie</span></div>
      {g.news.length === 0 && <p className="muted">Noch keine Meldungen heute.</p>}
      <ul className="news-list">
        {g.news.map((n) => (
          <li key={n.id} className={`tone${n.tone}`}>
            <span className="n-time">{formatShortDate(n.day)} {formatClock(n.tick)}</span>
            <span className="n-text">{n.text}</span>
            {n.companyId && (
              <button className="link small" onClick={() => { select(n.companyId!); open('market'); }}>
                {company(g, n.companyId).ticker}
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="muted small">Nicht jede Meldung bewegt den Kurs. Gerüchte sind oft nur Rauschen.</p>
    </div>
  );
}
