import { formatShortDate } from '../../sim/calendar';
import { playerWealth } from '../../sim/firm';
import { bigMoney, money } from '../../sim/format';
import { LUXURY, PARTNER, RESALE, away, buyProperty, owns, privateWealth, propertyValue, relief, sellProperty, takeVacation, takeWeekend, vacationCost, workload } from '../../sim/life';
import { useGame, useStore } from '../../store';

export function Life() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const L = g.life;
  const net = workload(g) - relief(g);
  const run = (fn: () => { ok: boolean; msg: string }) => {
    const r = act(fn)!;
    toast(r.msg, r.ok);
  };

  return (
    <div className="pad life">
      <h2>Privatleben</h2>
      <p className="muted small">
        Alles hier zahlst du aus deinem eigenen Anteil am Fonds. Das Geld verlässt die Kanzlei: Das verwaltete Kapital sinkt, dein Privatvermögen bleibt.
      </p>

      <div className="life-meters">
        <Meter label="Stress" value={L.stress} bad={L.stress >= 75} note={away(g) ? `Nicht im Büro bis ${formatShortDate(L.awayUntil)}` : `${net >= 0 ? '+' : '−'}${Math.abs(net).toLocaleString('de-DE', { maximumFractionDigits: 1 })} am Tag. Ab 75 weniger Termine, bei 100 Zusammenbruch.`} />
        {L.divorced ? (
          <div className="life-meter"><span>Familie</span><strong className="muted">geschieden</strong></div>
        ) : (
          <Meter label={`Familie (mit ${PARTNER} und den Kindern)`} value={L.family} bad={L.family < 25} good note="Leidet unter Stress. Bei 0 droht die Scheidung." />
        )}
        <Meter label="Interesse der Presse" value={L.press} bad={L.press >= 60} note="Ab 60 erscheinen Klatschgeschichten." />
      </div>
      {L.collapses > 0 && <p className="warn-text small">Zusammenbrüche bisher: {L.collapses} von 3. Beim dritten ist die Karriere vorbei.</p>}

      <div className="row wrap">
        <button className="btn small" disabled={g.day < L.freeReadyDay} onClick={() => run(() => takeWeekend(g))} title="Heute keine Termine mehr.">
          Freies Wochenende{g.day < L.freeReadyDay ? ` (in ${L.freeReadyDay - g.day} Tagen)` : ''}
        </button>
        <button className="btn small" disabled={away(g)} onClick={() => run(() => takeVacation(g))} title="Fünf Tage ohne Termine. Stress sinkt jeden Tag deutlich.">
          Fünf Tage Urlaub ({money(vacationCost(g))})
        </button>
      </div>

      <h3>Vermögen</h3>
      <div className="kpis">
        <div><span>Anteil am Fonds</span><strong>{bigMoney(playerWealth(g))}</strong></div>
        <div><span>Besitz</span><strong>{bigMoney(propertyValue(g))}</strong><em>Wiederverkaufswert</em></div>
        <div><span>Nummernkonto</span><strong>{bigMoney(g.offshore.stash)}</strong><em>{g.offshore.stash > 0 ? g.offshore.stashBank : 'keins'}</em></div>
        <div><span>Privatvermögen</span><strong>{bigMoney(privateWealth(g))}</strong></div>
      </div>

      <h3>Luxus</h3>
      <div className="shop">
        {Object.entries(LUXURY).map(([id, l]) => {
          const has = owns(g, id);
          return (
            <article key={id} className={`shop-item ${has ? 'owned' : ''}`}>
              <header>
                <strong>{l.label}</strong>
                <span className="muted small">{money(l.price)}</span>
              </header>
              <p className="small">{l.text}</p>
              <p className="small muted">
                Ruf +{l.rep} · Stress −{l.relief.toLocaleString('de-DE')} am Tag · Presse +{l.press} · Unterhalt {money(l.upkeep)} am Tag
                {id === 'yacht' && ' · Treffen mit Kontakten wirken stärker'}
                {id === 'villa' && ' · Familie freut sich'}
              </p>
              {has ? (
                <button className="btn small ghost" onClick={() => run(() => sellProperty(g, id))}>Verkaufen ({money(l.price * RESALE)})</button>
              ) : (
                <button className="btn small" onClick={() => run(() => buyProperty(g, id))}>Kaufen</button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function Meter({ label, value, note, bad, good }: { label: string; value: number; note: string; bad?: boolean; good?: boolean }) {
  return (
    <div className="life-meter">
      <span>{label}</span>
      <strong>{Math.round(value)}</strong>
      <span className={`meter ${bad ? 'low' : ''} ${good && !bad ? 'good' : ''}`}><i style={{ width: `${value}%` }} /></span>
      <p className="muted small">{note}</p>
    </div>
  );
}
