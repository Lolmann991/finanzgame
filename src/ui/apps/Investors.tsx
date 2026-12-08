import { formatShortDate } from '../../sim/calendar';
import { nav } from '../../sim/firm';
import { bigMoney, pct } from '../../sim/format';
import { MANAGEMENT_FEE, PROFILES, REPORT_DAYS, investorValue, maxInvestment, repCap } from '../../sim/investors';
import { useGame } from '../../store';
import { useTalk } from '../Dialogue';
import { Portrait } from '../art/Portrait';

export function Investors() {
  const g = useGame();
  const talk = useTalk();
  const prospects = g.investors.filter((i) => i.status === 'interessent');
  const active = g.investors.filter((i) => i.status === 'investiert');
  const former = g.investors.filter((i) => i.status === 'abgezogen' || i.status === 'abgesagt');
  const n = nav(g);

  return (
    <div className="pad investors">
      <h2>Investoren</h2>
      <p className="muted small">
        Fremdes Geld vergrößert den Fonds. Du bekommst 20 % auf jeden Gewinn über dem bisherigen Höchststand und 2 % Verwaltungsgebühr im Jahr. Liefert der Fonds nicht, was du
        versprochen hast, ziehen die Leute ihr Geld ab. Bei deinem Ruf vertraut dir ein Investor höchstens <strong>{bigMoney(repCap(g))}</strong> an.
      </p>

      <h3>Interessenten <span className="muted small">· {g.appointmentsLeft} Termine heute frei</span></h3>
      {prospects.length === 0 && <p className="muted small">Gerade niemand. Mit wachsendem Ruf melden sich mehr Leute.</p>}
      <div className="people">
        {prospects.map((i) => {
          const p = PROFILES[i.profile];
          const max = maxInvestment(g, i);
          const wait = i.retryDay > g.day;
          return (
            <article key={i.id} className="person">
              <header>
                <Portrait name={i.name} size={40} />
                <div>
                  <strong>{i.name}</strong>
                  <span className="muted small">{p.label}</span>
                </div>
              </header>
              <p className="small">{i.bio}</p>
              <dl className="pfacts">
                <dt>Erwartet</dt>
                <dd>mindestens {Math.round(i.minReturn * 100)} % im Jahr</dd>
                <dt>Möglich</dt>
                <dd>{bigMoney(max)}{max < i.wealth * 0.99 && <span className="muted"> (Vermögen {bigMoney(i.wealth)}, begrenzt durch deinen Ruf)</span>}</dd>
                <dt>Typ</dt>
                <dd>{p.hint}</dd>
              </dl>
              <button className="btn small primary" onClick={() => talk('pitch', i.id)} disabled={wait || g.appointmentsLeft <= 0 || max < 10_000}>
                {wait ? `Wieder ab ${formatShortDate(i.retryDay)}` : 'Pitch vereinbaren'}
              </button>
            </article>
          );
        })}
      </div>

      <h3>Im Fonds</h3>
      {active.length === 0 ? (
        <p className="muted small">Noch hat niemand Geld bei dir angelegt.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Investor</th>
                <th className="r">Eingezahlt</th>
                <th className="r">Wert</th>
                <th className="r">Rendite</th>
                <th className="r">Versprochen</th>
                <th>Vertrauen</th>
                <th>Bericht</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {active.map((i) => {
                const value = investorValue(g, i);
                const ret = value / i.deposited - 1;
                const days = g.day - i.joinedDay;
                const target = Math.pow(1 + i.promised, days / 250) - 1;
                return (
                  <tr key={i.id}>
                    <td>
                      <strong>{i.name}</strong>
                      <div className="muted small">{PROFILES[i.profile].label}{i.patience < PROFILES[i.profile].patience && ` · Geduld ${i.patience}`}</div>
                    </td>
                    <td className="r">{bigMoney(i.deposited)}</td>
                    <td className="r">{bigMoney(value)}</td>
                    <td className={`r ${ret >= target - 0.01 ? 'up' : 'down'}`}>{pct(ret)}</td>
                    <td className="r">{Math.round(i.promised * 100)} % p. a.<div className="muted small">bis heute {pct(target)}</div></td>
                    <td><span className={`meter ${i.trust < 35 ? 'low' : ''}`}><i style={{ width: `${i.trust}%` }} /></span></td>
                    <td className="small">in {Math.max(0, REPORT_DAYS - (g.day - i.lastReportDay))} Tagen</td>
                    <td>
                      {maxInvestment(g, i) >= 10_000 && (
                        <button className="btn small" onClick={() => talk('pitch', i.id)} disabled={g.appointmentsLeft <= 0 || i.retryDay > g.day}>
                          Mehr einwerben
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">Anteilswert heute {n.toFixed(3)} $ · Monatsberichte alle {REPORT_DAYS} Handelstage, dabei wird die Provision fällig. Dazu kommt täglich eine Verwaltungsgebühr von {Math.round(MANAGEMENT_FEE * 100)} % im Jahr.</p>

      {former.length > 0 && (
        <>
          <h3>Ehemalige</h3>
          <ul className="plain small">
            {former.map((i) => <li key={i.id}>{i.name} · {PROFILES[i.profile].label} · hat das Geld abgezogen</li>)}
          </ul>
        </>
      )}
      <p className="muted small">Tipp: Versprich nur, was der Fonds wirklich schafft. Wer im Pitch mit falschen Zahlen wirbt, riskiert, dass es beim Monatsbericht auffliegt.</p>
    </div>
  );
}
