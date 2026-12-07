import { formatShortDate } from '../../sim/calendar';
import { ROLE_LABEL } from '../../sim/firm';
import { money } from '../../sim/format';
import { MANDATE_INFO, acceptMandate, canAccept, conflictsOf, declineMandate, successChance } from '../../sim/mandates';
import { company } from '../../sim/market';
import type { Mandate } from '../../sim/types';
import { useGame, useStore } from '../../store';
import { useTalk } from '../Dialogue';

const STATUS: Record<Mandate['status'], string> = {
  angebot: 'Anfrage',
  aktiv: 'läuft',
  erfolg: 'erfolgreich',
  gescheitert: 'gescheitert',
  abgelehnt: 'abgelehnt',
  verfallen: 'verfallen',
};

export function Mandates() {
  const g = useGame();
  const offers = g.mandates.filter((m) => m.status === 'angebot');
  const active = g.mandates.filter((m) => m.status === 'aktiv');
  const done = g.mandates.filter((m) => m.status !== 'angebot' && m.status !== 'aktiv').slice(0, 12);

  return (
    <div className="pad mandates">
      <h2>Mandate</h2>
      <p className="muted small">
        Firmen und Klienten beauftragen die Kanzlei. Mandate bringen Honorar und Ruf, aber auch Wissen, mit dem du nicht handeln darfst.
      </p>

      <h3>Anfragen</h3>
      {offers.length === 0 ? <p className="muted small">Keine offenen Anfragen. Je besser der Ruf, desto öfter klingelt das Telefon.</p> : offers.map((m) => <Offer key={m.id} m={m} />)}

      <h3>Laufend</h3>
      {active.length === 0 ? <p className="muted small">Keine laufenden Mandate.</p> : active.map((m) => <Active key={m.id} m={m} />)}

      {done.length > 0 && (
        <>
          <h3>Abgeschlossen</h3>
          <div className="scroll">
            <table>
              <thead>
                <tr><th>Art</th><th>Mandant</th><th>Ende</th><th className="r">Honorar</th><th>Status</th></tr>
              </thead>
              <tbody>
                {done.map((m) => (
                  <tr key={m.id}>
                    <td>{MANDATE_INFO[m.kind].label}</td>
                    <td>{m.client}</td>
                    <td>{m.dueDay >= 0 ? formatShortDate(m.dueDay) : formatShortDate(m.offerUntil)}</td>
                    <td className="r">{m.status === 'erfolg' || m.status === 'gescheitert' ? money(m.fee) : '–'}</td>
                    <td className={m.status === 'erfolg' ? 'up' : m.status === 'gescheitert' ? 'down' : 'muted'}>{STATUS[m.status]}</td>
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

function Offer({ m }: { m: Mandate }) {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const talk = useTalk();
  const info = MANDATE_INFO[m.kind];
  const check = canAccept(g, m);
  const conflicts = conflictsOf(g, m);
  return (
    <article className={`mandate ${m.kind}`}>
      <header>
        <strong>{info.label}</strong>
        <span className="muted small">{m.client} · antworten bis {formatShortDate(m.offerUntil)}</span>
      </header>
      <p>{m.summary}</p>
      <dl className="cfacts">
        <dt>Honorar</dt>
        <dd>{money(m.fee)}{m.kind === 'sanierung' && ' (bei Erfolg 150 %, sonst 50 %)'}</dd>
        <dt>Dauer</dt>
        <dd>{m.days} Handelstage</dd>
        {info.requires && (
          <>
            <dt>Braucht</dt>
            <dd className={check.ok ? '' : 'down'}>einen {ROLE_LABEL[info.requires]} im Team</dd>
          </>
        )}
        {(m.kind === 'sanierung' || m.kind === 'gutachten') && check.ok && (
          <>
            <dt>Erfolgschance</dt>
            <dd>etwa {Math.round(successChance(g, m) * 100)} %</dd>
          </>
        )}
      </dl>
      <p className="muted small">{info.text}</p>
      {conflicts.length > 0 && (
        <div className="conflict">
          <strong>Interessenkonflikt</strong>
          <ul>{conflicts.map((c) => <li key={c}>{c}</li>)}</ul>
          <span className="small">Fliegt das auf, halbiert der Mandant das Honorar, und der Ruf leidet.</span>
        </div>
      )}
      {!check.ok && <p className="warn-text small">{check.msg}</p>}
      <div className="row wrap">
        <button className="btn small primary" disabled={!check.ok} onClick={() => { const r = act((g) => acceptMandate(g, m.id))!; toast(r.msg, r.ok); }}>
          Annehmen
        </button>
        <button className="btn small" disabled={!check.ok || g.appointmentsLeft <= 0} onClick={() => talk('mandat', m.id)} title="Kostet einen Termin. Ein gutes Gespräch bringt bis zu 20 % mehr, ein schlechtes kostet das Mandat.">
          Honorar verhandeln
        </button>
        <button className="btn small ghost" onClick={() => act((g) => declineMandate(g, m.id))}>Ablehnen</button>
      </div>
    </article>
  );
}

function Active({ m }: { m: Mandate }) {
  const g = useGame();
  const info = MANDATE_INFO[m.kind];
  const progress = Math.min(1, (g.day - m.startDay) / Math.max(1, m.dueDay - m.startDay));
  const target = m.companyId ? company(g, m.companyId) : null;
  return (
    <article className={`mandate active ${m.kind}`}>
      <header>
        <strong>{info.label}</strong>
        <span className="muted small">{m.client} · fertig am {formatShortDate(m.dueDay)}</span>
      </header>
      <span className="meter"><i style={{ width: `${progress * 100}%` }} /></span>
      <p className="small">{m.summary} Honorar {money(m.fee)}.</p>
      {target && (m.kind === 'beratung' || m.kind === 'sanierung') && (
        <p className="insider small">
          <strong>Insiderwissen:</strong>{' '}
          {m.kind === 'beratung'
            ? `Die Übernahme von ${target.name} wird am ${formatShortDate(m.dueDay)} verkündet. Wer vorher ${target.ticker} kauft, steht bei der Aufsicht ganz oben auf der Liste.`
            : `Das Ergebnis der Sanierung von ${target.name} wird am ${formatShortDate(m.dueDay)} bekannt. Handel mit ${target.ticker} vorher ist Insiderhandel.`}
        </p>
      )}
      {m.conflicts.length > 0 && <p className="warn-text small">Interessenkonflikt: {m.conflicts.join(' ')}</p>}
    </article>
  );
}
