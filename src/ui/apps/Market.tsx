import { useState } from 'react';
import { analyse, analysisCost } from '../../sim/contacts';
import { bigMoney, money, num, pct, price, quote } from '../../sim/format';
import { OptionDesk } from './OptionDesk';
import { assetOf, company, dayChange, isStock, marketCap } from '../../sim/market';
import { buyingPower, execute, fee, placeOrder } from '../../sim/trading';
import type { AssetClass, Company, OrderLabel, Sector } from '../../sim/types';
import { useGame, useStore } from '../../store';
import { Chart } from '../Chart';

export const SECTOR_LABEL: Record<Sector, string> = {
  energie: 'Energie',
  pharma: 'Pharma',
  tech: 'Technologie',
  bau: 'Bau',
  logistik: 'Logistik',
  handel: 'Handel',
  anleihen: 'Anleihen',
  rohstoffe: 'Rohstoffe',
  devisen: 'Devisen',
  krypto: 'Krypto',
};

const GROUPS: { id: AssetClass; label: string }[] = [
  { id: 'aktie', label: 'Aktien' },
  { id: 'anleihe', label: 'Anleihen' },
  { id: 'rohstoff', label: 'Rohstoffe' },
  { id: 'waehrung', label: 'Währungen' },
  { id: 'krypto', label: 'Krypto' },
];

const UNIT_LABEL: Record<AssetClass, string> = { aktie: 'Aktien', anleihe: 'Stück', rohstoff: 'Einheiten', waehrung: 'Einheiten', krypto: 'Coins' };

const px = (c: Company, v: number) => quote(v, c.decimals ?? 2);

type Range = 'tag' | 'monat' | 'jahr';
type Kind = 'Market' | OrderLabel;

export function Market() {
  const g = useGame();
  const sel = useStore((s) => s.selectedCompany);
  const select = useStore((s) => s.selectCompany);
  const c = company(g, sel);

  return (
    <div className="market">
      <ul
        className="quote-list"
        role="listbox"
        aria-label="Kurse (Pfeiltasten wechseln den Wert)"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
          e.preventDefault();
          const order = GROUPS.flatMap((grp) => g.companies.filter((x) => assetOf(x) === grp.id).map((x) => x.id));
          const i = order.indexOf(sel);
          const j = e.key === 'Home' ? 0 : e.key === 'End' ? order.length - 1 : Math.min(order.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)));
          select(order[j]);
          const el = e.currentTarget.querySelector<HTMLElement>(`[data-id="${order[j]}"]`);
          el?.focus();
          el?.scrollIntoView({ block: 'nearest' });
        }}
      >
        {GROUPS.map((grp) => (
          <li key={grp.id} role="presentation">
            <h4 className="q-group">{grp.label}</h4>
            <ul role="presentation">
              {g.companies.filter((x) => assetOf(x) === grp.id).map((x) => {
                const ch = dayChange(x);
                const pos = g.positions[x.id];
                return (
                  <li key={x.id} role="presentation">
                    <button className={`quote ${x.id === sel ? 'sel' : ''}`} onClick={() => select(x.id)} role="option" aria-selected={x.id === sel} data-id={x.id} tabIndex={x.id === sel ? 0 : -1}>
                      <span className="q-tk">{x.ticker}{pos && <i className={pos.qty > 0 ? 'held' : 'short'} title={pos.qty > 0 ? 'im Depot' : 'leerverkauft'} />}</span>
                      <span className="q-name">{x.name}</span>
                      <span className="q-px">{px(x, x.price)}</span>
                      <span className={`q-ch ${ch >= 0 ? 'up' : 'down'}`}>{pct(ch)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
      <CompanyDetail key={c.id} />
    </div>
  );
}

function CompanyDetail() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const tutorial = useStore((s) => s.tutorial);
  const c = company(g, useStore((s) => s.selectedCompany));
  const [range, setRange] = useState<Range>('monat');
  const [qty, setQty] = useState('100');
  const [kind, setKind] = useState<Kind>('Market');
  const [limit, setLimit] = useState('');

  const pos = g.positions[c.id];
  const orders = g.orders.filter((o) => o.companyId === c.id);
  const points = range === 'tag' ? c.dayTicks : range === 'monat' ? [...c.closes.slice(-21), c.price] : [...c.closes.slice(-250), c.price];
  const ch = dayChange(c);
  const n = Math.max(0, Math.floor(Number(qty) || 0));
  const notional = n * c.price;
  const bp = buyingPower(g);
  const maxBuy = Math.floor(bp / (c.price * 1.002));
  const stock = isStock(c);
  const asset = assetOf(c);

  const marks = [
    ...orders.map((o) => ({ value: o.price, label: o.label, tone: (o.label === 'Stop-Loss' ? 'stop' : 'limit') as 'stop' | 'limit' })),
    ...(c.analysis ? [{ value: c.analysis.value, label: 'Analyse', tone: 'fair' as const }] : []),
  ];

  function trade(side: 'buy' | 'sell') {
    if (n <= 0) return toast('Bitte eine Menge eingeben.', false);
    const r = act((g) => {
      if (kind === 'Market') return execute(g, c.id, side === 'buy' ? n : -n);
      return placeOrder(g, c.id, side, n, kind, Number(limit.replace(',', '.')));
    })!;
    toast(r.msg, r.ok);
    if (r.ok && kind === 'Market' && side === 'buy') tutorial('buy');
    if (r.ok && kind === 'Stop-Loss') tutorial('stop');
  }

  function chooseKind(k: Kind) {
    setKind(k);
    if (k === 'Market') return;
    const f = k === 'Stop-Loss' ? (pos && pos.qty < 0 ? 1.05 : 0.95) : k === 'Take-Profit' ? (pos && pos.qty < 0 ? 0.9 : 1.1) : 0.97;
    setLimit((c.price * f).toFixed(c.decimals ?? 2));
    if (pos && k !== 'Limit') setQty(String(Math.abs(pos.qty)));
  }

  const sellLabel = kind === 'Market' && (!pos || pos.qty <= 0) ? 'Leerverkaufen' : 'Verkaufen';

  return (
    <div className="detail">
      <header className="detail-head">
        <div>
          <h2>{c.name}</h2>
          <p className="muted">{c.ticker} · {SECTOR_LABEL[c.sector]} · {stock ? 'Chef' : 'Handelsplatz'}: {c.ceo}</p>
        </div>
        <div className="detail-px">
          <strong>{asset === 'waehrung' ? px(c, c.price) : `${px(c, c.price)} $`}</strong>
          <span className={ch >= 0 ? 'up' : 'down'}>{pct(ch)} heute</span>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Zeitraum">
        {(['tag', 'monat', 'jahr'] as Range[]).map((r) => (
          <button key={r} role="tab" aria-selected={range === r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>
            {r === 'tag' ? 'Heute' : r === 'monat' ? '1 Monat' : '1 Jahr'}
          </button>
        ))}
      </div>
      <Chart points={points} marks={marks} height={200} format={(v) => px(c, v)} />

      <div className="detail-grid">
        <div className="facts">
          <p>{c.blurb}</p>
          {!stock && (
            <dl>
              {c.coupon !== undefined && (<><dt>Kupon</dt><dd>{pct(c.coupon).replace('+', '')} im Jahr, täglich gutgeschrieben</dd></>)}
              {c.unit && (<><dt>Kurs je</dt><dd>{c.unit}{asset === 'waehrung' ? ' in Dollar' : ''}</dd></>)}
              <dt>Leerverkauf</dt><dd>{c.coupon !== undefined ? 'Wer leerverkauft, zahlt den Kupon.' : 'möglich, kostet eine kleine Leihgebühr'}</dd>
              <dt>Normalwert</dt><dd>{px(c, c.eps * c.pe)} <span className="muted">Langfristig pendelt der Kurs dorthin zurück.</span></dd>
            </dl>
          )}
          {stock && (<>
          <dl>
            <dt>Börsenwert</dt><dd>{bigMoney(marketCap(c))}</dd>
            <dt>Gewinn je Aktie</dt><dd>{price(c.eps)}</dd>
            <dt>KGV aktuell</dt><dd>{(c.price / c.eps).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</dd>
            <dt>Fairer Wert</dt>
            <dd>
              {c.analysis ? (
                <>{price(c.analysis.value)} <span className="muted">(Analyse Tag {c.analysis.day + 1})</span></>
              ) : (
                <span className="muted">unbekannt</span>
              )}
            </dd>
          </dl>
          <button
            className="btn small"
            onClick={() => {
              const r = act((g) => analyse(g, c.id))!;
              toast(r.msg, r.ok);
            }}
          >
            Bilanzanalyse ({money(analysisCost(g))})
          </button>
          </>)}
        </div>

        <form className="order" onSubmit={(e) => e.preventDefault()}>
          <div className="order-pos">
            {pos ? (
              <>
                Position: <strong>{num(pos.qty)}</strong> zu {px(c, pos.avg)} ·{' '}
                <span className={(c.price - pos.avg) * pos.qty >= 0 ? 'up' : 'down'}>{money((c.price - pos.avg) * pos.qty)}</span>
              </>
            ) : (
              <span className="muted">Keine Position</span>
            )}
          </div>
          <label>
            Art
            <select value={kind} onChange={(e) => chooseKind(e.target.value as Kind)}>
              <option value="Market">Sofort (Market)</option>
              <option value="Limit">Limit</option>
              <option value="Stop-Loss">Stop-Loss</option>
              <option value="Take-Profit">Take-Profit</option>
            </select>
          </label>
          <label>
            {UNIT_LABEL[asset]}
            <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} />
          </label>
          {kind !== 'Market' && (
            <label>
              Auslösen bei $
              <input inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} />
            </label>
          )}
          <div className="quick">
            {[100, 1000, 5000].map((v) => (
              <button type="button" key={v} className="chip" onClick={() => setQty(String(v))}>{num(v)}</button>
            ))}
            <button type="button" className="chip" onClick={() => setQty(String(Math.max(0, maxBuy)))}>Max</button>
          </div>
          <p className="muted small">
            Wert {money(notional)} · Gebühr {money(fee(notional, g))} · Kaufkraft {money(bp)}
          </p>
          <div className="row">
            <button type="button" className="btn buy" onClick={() => trade('buy')}>Kaufen</button>
            <button type="button" className="btn sell" onClick={() => trade('sell')}>{sellLabel}</button>
          </div>
          {orders.length > 0 && (
            <ul className="mini-orders">
              {orders.map((o) => (
                <li key={o.id}>
                  {o.label}: {o.side === 'buy' ? 'Kauf' : 'Verkauf'} {num(o.qty)} bei {px(c, o.price)}
                  <button type="button" className="link" onClick={() => act((g) => (g.orders = g.orders.filter((x) => x.id !== o.id)))}>
                    löschen
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>
      </div>
      {stock && <OptionDesk companyId={c.id} />}
    </div>
  );
}
