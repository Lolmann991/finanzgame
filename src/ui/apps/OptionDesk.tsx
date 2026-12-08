import { useState } from 'react';
import { money, price } from '../../sim/format';
import { company } from '../../sim/market';
import { CONTRACT, EXPIRIES, SPREAD, buyOption, expiryLabel, optionPrice, optionsUnlocked, sellOption, strikes } from '../../sim/options';
import type { OptionPos, OptionType } from '../../sim/types';
import { useGame, useStore } from '../../store';

/** Optionskette zu einer Aktie: Calls links, Puts rechts. */
export function OptionDesk({ companyId }: { companyId: string }) {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [days, setDays] = useState(30);
  const [contracts, setContracts] = useState('5');
  const c = company(g, companyId);
  const n = Math.max(0, Math.floor(Number(contracts) || 0));
  const expiry = g.day + days - 1;
  const mine = g.options.filter((o) => o.companyId === companyId);

  if (!optionsUnlocked(g)) {
    return <p className="muted small options-locked">Optionen handelt erst eine Kanzlei mit Derivatelizenz.</p>;
  }

  function buy(type: OptionType, strike: number) {
    const r = act((g) => buyOption(g, companyId, type, strike, days, n))!;
    toast(r.msg, r.ok);
  }

  return (
    <section className="options">
      <header className="row wrap">
        <h3>Optionen</h3>
        <div className="tabs" role="tablist" aria-label="Laufzeit">
          {EXPIRIES.map((d) => (
            <button key={d} role="tab" aria-selected={days === d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>
              {d} Tage
            </button>
          ))}
        </div>
        <label className="small">
          Kontrakte{' '}
          <input className="amount short" inputMode="numeric" value={contracts} onChange={(e) => setContracts(e.target.value.replace(/\D/g, ''))} aria-label="Anzahl Kontrakte" />
        </label>
      </header>
      <p className="muted small">
        Ein Kontrakt steht für {CONTRACT} Aktien. Ein Call gewinnt, wenn der Kurs über den Basispreis steigt, ein Put, wenn er darunter fällt. Mehr als die Prämie kannst du nicht
        verlieren. Die Aufsicht wertet Optionen vor Meldungen als besonders verdächtig.
      </p>
      <div className="scroll">
        <table className="chain">
          <thead>
            <tr><th className="r">Call</th><th className="c">Basis</th><th>Put</th></tr>
          </thead>
          <tbody>
            {strikes(c).map((k) => {
              const call = optionPrice(g, companyId, 'call', k, expiry) * (1 + SPREAD / 2);
              const put = optionPrice(g, companyId, 'put', k, expiry) * (1 + SPREAD / 2);
              const atm = Math.abs(k - c.price) / c.price < 0.025;
              return (
                <tr key={k} className={atm ? 'atm' : ''}>
                  <td className="r">
                    <button className={`chip ${k < c.price ? 'itm' : ''}`} disabled={call < 0.01} onClick={() => buy('call', k)} title={`Kosten ${money(call * n * CONTRACT)}`}>
                      {price(call)}
                    </button>
                  </td>
                  <td className="c"><strong>{price(k)}</strong></td>
                  <td>
                    <button className={`chip ${k > c.price ? 'itm' : ''}`} disabled={put < 0.01} onClick={() => buy('put', k)} title={`Kosten ${money(put * n * CONTRACT)}`}>
                      {price(put)}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">Preise je Aktie. Klick kauft {n} Kontrakt{n === 1 ? '' : 'e'}, also {(n * CONTRACT).toLocaleString('de-DE')} Stück.</p>
      {mine.length > 0 && <OptionTable list={mine} />}
    </section>
  );
}

export function OptionTable({ list, link }: { list: OptionPos[]; link?: (id: string) => void }) {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr><th>Option</th><th className="r">Kontrakte</th><th className="r">Bezahlt</th><th className="r">Wert</th><th className="r">Gewinn</th><th>Fällig</th><th /></tr>
        </thead>
        <tbody>
          {list.map((o) => {
            const c = company(g, o.companyId);
            const value = optionPrice(g, o.companyId, o.type, o.strike, o.expiry) * o.contracts * CONTRACT;
            const paid = o.avg * o.contracts * CONTRACT;
            return (
              <tr key={o.id}>
                <td>
                  {link ? <button className="link" onClick={() => link(c.id)}>{c.ticker}</button> : c.ticker} {o.type === 'call' ? 'Call' : 'Put'} {price(o.strike)}
                </td>
                <td className="r">{o.contracts}</td>
                <td className="r">{money(paid)}</td>
                <td className="r">{money(value)}</td>
                <td className={`r ${value >= paid ? 'up' : 'down'}`}>{money(value - paid)}</td>
                <td className="nowrap">{expiryLabel(g, o)}</td>
                <td className="r">
                  <button
                    className="link"
                    onClick={() => {
                      const r = act((g) => sellOption(g, o.id))!;
                      toast(r.msg, r.ok);
                    }}
                  >
                    verkaufen
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
