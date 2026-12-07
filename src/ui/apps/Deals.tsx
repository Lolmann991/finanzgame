import { useState } from 'react';
import { formatShortDate } from '../../sim/calendar';
import { bigMoney, money, pct } from '../../sim/format';
import {
  MEASURES,
  acceptExit,
  buyVenture,
  cashflow,
  ddCost,
  maxHoldings,
  measureChance,
  measureCost,
  rejectExit,
  reported,
  startDueDiligence,
  startExit,
  startMeasure,
  trueValue,
} from '../../sim/turnaround';
import type { MeasureKind, Venture } from '../../sim/types';
import { useGame, useStore } from '../../store';
import { Chart } from '../Chart';
import { SECTOR_LABEL } from './Market';

const OFFER_SHARE = 0.85;

const STATUS: Record<Venture['status'], string> = {
  markt: 'zu verkaufen',
  gekauft: 'im Besitz',
  verkauft: 'verkauft',
  pleite: 'insolvent',
  weg: 'an andere verkauft',
};

export function Deals() {
  const g = useGame();
  const market = g.ventures.filter((v) => v.status === 'markt');
  const owned = g.ventures.filter((v) => v.status === 'gekauft');
  const past = g.ventures.filter((v) => v.status === 'verkauft' || v.status === 'pleite');

  return (
    <div className="pad deals">
      <h2>Beteiligungen</h2>
      <p className="muted small">
        Firmen in der Krise günstig kaufen, sanieren und mit Gewinn weiterverkaufen. Die Verkäufer schönen ihre Zahlen: Was wirklich im Keller liegt,
        zeigt nur eine Due Diligence, und auch die findet nicht alles.
      </p>

      <h3>Krisenmarkt</h3>
      {market.length === 0 ? (
        <p className="muted small">Gerade steht keine Firma zum Verkauf. Neue Angebote kommen alle paar Tage.</p>
      ) : (
        market.map((v) => <Listing key={v.id} v={v} />)
      )}

      <h3>
        Im Besitz <span className="muted small">({owned.length} von {maxHoldings(g)} möglich)</span>
      </h3>
      {owned.length === 0 ? <p className="muted small">Die Kanzlei besitzt noch keine Firma.</p> : owned.map((v) => <Holding key={v.id} v={v} />)}

      {past.length > 0 && (
        <>
          <h3>Abgeschlossen</h3>
          <div className="scroll">
            <table>
              <thead>
                <tr><th>Firma</th><th className="r">Bezahlt</th><th className="r">Erlös</th><th className="r">Ergebnis</th><th>Status</th></tr>
              </thead>
              <tbody>
                {past.map((v) => (
                  <tr key={v.id}>
                    <td>{v.name}</td>
                    <td className="r">{money(v.paid)}</td>
                    <td className="r">{money(v.soldFor)}</td>
                    <td className={`r ${v.soldFor >= v.paid ? 'up' : 'down'}`}>{money(v.soldFor - v.paid)}</td>
                    <td className={v.status === 'pleite' ? 'down' : 'muted'}>{STATUS[v.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Numbers({ revenue, margin, debt, value, valueLabel }: { revenue: number; margin: number; debt: number; value: number; valueLabel: string }) {
  return (
    <dl className="cfacts">
      <dt>Umsatz im Jahr</dt><dd>{bigMoney(revenue)}</dd>
      <dt>Marge</dt><dd className={margin < 0 ? 'down' : ''}>{pct(margin)}</dd>
      <dt>Schulden</dt><dd>{bigMoney(debt)}</dd>
      <dt>{valueLabel}</dt><dd><strong>{bigMoney(value)}</strong></dd>
    </dl>
  );
}

function Listing({ v }: { v: Venture }) {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const r = reported(v);
  const found = v.problems.filter((p) => p.found);
  const left = v.listedUntil - g.day;
  const run = (fn: () => { ok: boolean; msg: string }) => {
    const res = act(fn)!;
    toast(res.msg, res.ok);
  };

  return (
    <article className="mandate venture">
      <header>
        <strong>{v.name}</strong>
        <span className="muted small">{SECTOR_LABEL[v.sector]} · noch {Math.max(0, left)} {left === 1 ? 'Tag' : 'Tage'} im Angebot</span>
      </header>
      <p className="small">{v.blurb}</p>
      <Numbers revenue={r.revenue} margin={r.margin} debt={r.debt} value={r.value} valueLabel={v.dd === 'fertig' ? 'Wert nach Prüfung' : 'Wert laut Verkäufer'} />
      <p className="small">
        Preis: <strong>{money(v.askPrice)}</strong>
      </p>
      {v.dd === 'laeuft' && <p className="muted small">Die Prüfer sind im Haus. Ergebnis am {formatShortDate(v.ddUntil)}.</p>}
      {v.dd === 'fertig' && (
        found.length ? (
          <div className="conflict">
            <strong>Die Due Diligence hat gefunden:</strong>
            <ul>{found.map((p) => <li key={p.text}>{p.text}</li>)}</ul>
          </div>
        ) : (
          <p className="muted small">Die Prüfung hat nichts gefunden. Eine Garantie ist das nicht.</p>
        )
      )}
      <div className="row wrap">
        {v.dd === 'keine' && (
          <button className="btn small" onClick={() => run(() => startDueDiligence(g, v.id))} title="Prüfer suchen nach versteckten Problemen. Ein Analyst macht es schneller und günstiger.">
            Due Diligence ({money(ddCost(g, v))})
          </button>
        )}
        <button className="btn small primary" onClick={() => run(() => buyVenture(g, v.id))}>
          Kaufen ({money(v.askPrice)})
        </button>
        <button
          className="btn small"
          disabled={v.offerRejectedDay === g.day}
          onClick={() => run(() => buyVenture(g, v.id, OFFER_SHARE))}
          title="Je länger die Firma schon im Angebot ist, desto eher sagt der Verkäufer ja. Manchmal ist er beleidigt."
        >
          {Math.round(OFFER_SHARE * 100)} % bieten ({money(Math.round(v.askPrice * OFFER_SHARE))})
        </button>
      </div>
    </article>
  );
}

function Holding({ v }: { v: Venture }) {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const options = (Object.keys(MEASURES) as MeasureKind[]).filter((k) => !(k === 'management' && v.newManagement));
  const [kind, setKind] = useState<MeasureKind>(options[0]);
  const m = MEASURES[kind];
  const value = trueValue(v);
  const cf = cashflow(v);
  const gain = value - v.paid;
  const run = (fn: () => { ok: boolean; msg: string }) => {
    const res = act(fn)!;
    toast(res.msg, res.ok);
  };

  return (
    <article className="mandate venture owned">
      <header>
        <strong>{v.name}</strong>
        <span className="muted small">gekauft am {formatShortDate(v.boughtDay)} für {money(v.paid)}</span>
      </header>
      <Chart points={v.values.length > 1 ? v.values : [v.paid, value]} marks={[{ value: v.paid, label: 'Kaufpreis', tone: 'limit' }]} height={120} format={(x) => `${Math.round(x / 1000).toLocaleString('de-DE')}k`} />
      <div className="venture-grid">
        <Numbers revenue={v.revenue} margin={v.margin} debt={v.debt} value={value} valueLabel="Firmenwert" />
        <dl className="cfacts">
          <dt>Erreichbare Marge</dt><dd>{pct(v.potential)}</dd>
          <dt>Geldfluss im Jahr</dt><dd className={cf >= 0 ? 'up' : 'down'}>{money(cf)}</dd>
          <dt>Gegenüber Kaufpreis</dt><dd className={gain >= 0 ? 'up' : 'down'}>{money(gain)}</dd>
          <dt>Stimmung</dt>
          <dd><span className={`meter ${v.morale < 35 ? 'low' : ''}`} style={{ width: 90, display: 'inline-block', verticalAlign: 'middle' }}><i style={{ width: `${v.morale}%` }} /></span> {Math.round(v.morale)}</dd>
          <dt>Führung</dt><dd>{v.newManagement ? 'neues Management' : 'alte Geschäftsführung'}{v.cooked ? ' · Bilanz geschönt' : ''}</dd>
        </dl>
      </div>
      {v.negDays > 0 && <p className="warn-text small">Die Firma ist nichts mehr wert und verliert Geld. Nach 30 Tagen droht die Insolvenz ({v.negDays} / 30).</p>}

      {v.measure ? (
        <p className="small">
          Läuft: <strong>{MEASURES[v.measure.kind].label}</strong> bis {formatShortDate(v.measure.endDay)}.
        </p>
      ) : (
        <div className="measure">
          <label className="small">
            Maßnahme{' '}
            <select value={kind} onChange={(e) => setKind(e.target.value as MeasureKind)}>
              {options.map((k) => (
                <option key={k} value={k}>{MEASURES[k].label}</option>
              ))}
            </select>
          </label>
          <p className={`small ${m.illegal ? 'warn-text' : 'muted'}`}>
            {m.text} {m.days} Tage · Kosten {money(measureCost(v, kind))} · gelingt mit etwa {Math.round(measureChance(g, v, kind) * 100)} %
          </p>
          <button className={`btn small ${m.illegal ? 'warn' : ''}`} onClick={() => run(() => startMeasure(g, v.id, kind))}>
            Starten
          </button>
        </div>
      )}

      {v.exitOffer ? (
        <div className="choicecard">
          <div className="tip-head">
            <strong>Kaufangebot: {v.exitOffer.buyer}</strong>
            <span className="muted small">gilt bis {formatShortDate(v.exitOffer.until)}</span>
          </div>
          <p className="small">
            {money(v.exitOffer.price)} · bezahlt hast du {money(v.paid)} ·{' '}
            <span className={v.exitOffer.price >= v.paid ? 'up' : 'down'}>{money(v.exitOffer.price - v.paid)}</span>
          </p>
          <div className="row wrap">
            <button className="btn small primary" onClick={() => run(() => acceptExit(g, v.id))}>Verkaufen</button>
            <button className="btn small ghost" onClick={() => act((g) => rejectExit(g, v.id))}>Ablehnen</button>
          </div>
        </div>
      ) : v.exitSearchUntil >= g.day ? (
        <p className="muted small">Die Investmentbank sucht einen Käufer. Ein Angebot kommt bis {formatShortDate(v.exitSearchUntil)}.</p>
      ) : (
        <button className="btn small" onClick={() => run(() => startExit(g, v.id))} title="Nach einigen Tagen kommt ein Angebot. Es richtet sich nach dem Firmenwert, der Marktstimmung und deinem Ruf.">
          Käufer suchen
        </button>
      )}
    </article>
  );
}
