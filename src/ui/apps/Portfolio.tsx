import { diff } from '../../sim/difficulty';
import { formatClock, formatShortDate } from '../../sim/calendar';
import { money, num, pct, price } from '../../sim/format';
import { company } from '../../sim/market';
import { stage } from '../../sim/firm';
import { MAX_LEVERAGE, buyingPower, cancelOrder, equity, grossExposure } from '../../sim/trading';
import { useGame, useStore } from '../../store';
import { OptionTable } from './OptionDesk';

export function Portfolio() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const open = useStore((s) => s.open);
  const select = useStore((s) => s.selectCompany);
  const eq = equity(g);
  const gross = grossExposure(g);
  const lev = eq > 0 ? gross / eq : 0;
  const positions = Object.entries(g.positions).map(([id, p]) => ({ c: company(g, id), ...p }));

  function goTo(id: string) {
    select(id);
    open('market');
  }

  return (
    <div className="pad portfolio">
      <div className="kpis">
        <div><span>Eigenkapital</span><strong>{money(eq)}</strong><em className={eq >= g.startCash ? 'up' : 'down'}>{pct(eq / g.startCash - 1)} seit Start</em></div>
        <div><span>Bargeld</span><strong className={g.cash < 0 ? 'down' : ''}>{money(g.cash)}</strong><em>{g.cash < 0 ? 'geliehen, 0,03 % Zins am Tag' : 'Miete ' + money(stage(g).rent * diff(g).rent) + ' am Tag'}</em></div>
        <div><span>Kaufkraft</span><strong>{money(buyingPower(g))}</strong><em>Hebel bis {MAX_LEVERAGE}x</em></div>
        <div>
          <span>Hebel genutzt</span>
          <strong className={lev > 1.6 ? 'down' : ''}>{lev.toFixed(2)}x</strong>
          <div className="meter" aria-hidden="true"><i style={{ width: `${Math.min(100, (lev / MAX_LEVERAGE) * 100)}%` }} /></div>
        </div>
      </div>

      <h3>Positionen</h3>
      {positions.length === 0 ? (
        <p className="muted">Noch keine Positionen. Öffne die Börse, um zu handeln.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Aktie</th><th className="r">Stück</th><th className="r">Einstand</th><th className="r">Kurs</th><th className="r">Wert</th><th className="r">Gewinn</th></tr>
            </thead>
            <tbody>
              {positions.map((p) => {
                const pl = (p.c.price - p.avg) * p.qty;
                return (
                  <tr key={p.c.id}>
                    <td><button className="link" onClick={() => goTo(p.c.id)}>{p.c.ticker}</button> {p.qty < 0 && <span className="tag">leer</span>}</td>
                    <td className="r">{num(p.qty)}</td>
                    <td className="r">{price(p.avg)}</td>
                    <td className="r">{price(p.c.price)}</td>
                    <td className="r">{money(p.qty * p.c.price)}</td>
                    <td className={`r ${pl >= 0 ? 'up' : 'down'}`}>{money(pl)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {g.options.length > 0 && (
        <>
          <h3>Optionen</h3>
          <OptionTable list={g.options} link={goTo} />
        </>
      )}

      <h3>Offene Orders</h3>
      {g.orders.length === 0 ? (
        <p className="muted">Keine offenen Orders.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead><tr><th>Aktie</th><th>Art</th><th className="r">Stück</th><th className="r">Bei</th><th /></tr></thead>
            <tbody>
              {g.orders.map((o) => (
                <tr key={o.id}>
                  <td>{company(g, o.companyId).ticker}</td>
                  <td>{o.label} · {o.side === 'buy' ? 'Kauf' : 'Verkauf'}</td>
                  <td className="r">{num(o.qty)}</td>
                  <td className="r">{price(o.price)}</td>
                  <td className="r"><button className="link" onClick={() => act((g) => cancelOrder(g, o.id))}>löschen</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h3>Letzte Trades</h3>
      {g.trades.length === 0 ? (
        <p className="muted">Noch nichts gehandelt.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead><tr><th>Zeit</th><th>Aktie</th><th className="r">Stück</th><th className="r">Preis</th><th>Grund</th></tr></thead>
            <tbody>
              {g.trades.slice(0, 15).map((t, i) => (
                <tr key={i}>
                  <td className="nowrap">{formatShortDate(t.day)} {formatClock(t.tick)}</td>
                  <td>{company(g, t.companyId).ticker}</td>
                  <td className={`r ${t.qty > 0 ? 'up' : 'down'}`}>{t.qty > 0 ? '+' : ''}{num(t.qty)}</td>
                  <td className="r">{price(t.price)}</td>
                  <td className="muted">{t.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
