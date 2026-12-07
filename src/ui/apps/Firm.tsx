import { useState } from 'react';
import { formatShortDate } from '../../sim/calendar';
import { STAGES, fundReturn, investorCapital, nav, nextStageRequirements, playerWealth, repLabel, stage, upgrade } from '../../sim/firm';
import { bigMoney, money, pct } from '../../sim/format';
import { payroll } from '../../sim/staff';
import { equity } from '../../sim/trading';
import { useGame, useStore } from '../../store';

export function Firm() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(g.firm.name);
  const st = stage(g);
  const req = nextStageRequirements(g);
  const next = STAGES[g.firm.stage + 1];
  const ret = fundReturn(g);

  function saveName() {
    const n = name.trim().slice(0, 40);
    if (n) act((g) => (g.firm.name = n));
    setEditing(false);
  }

  return (
    <div className="pad firm">
      <header className="firm-head">
        <div>
          {editing ? (
            <form onSubmit={(e) => { e.preventDefault(); saveName(); }} className="row">
              <input className="name-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={40} aria-label="Name der Kanzlei" onBlur={saveName} />
            </form>
          ) : (
            <h2>
              {g.firm.name}{' '}
              <button className="link small" onClick={() => { setName(g.firm.name); setEditing(true); }}>umbenennen</button>
            </h2>
          )}
          <p className="muted">{st.name} · {st.office}</p>
        </div>
      </header>

      <ol className="ladder" aria-label="Stufen der Kanzlei">
        {STAGES.map((s, i) => (
          <li key={s.name} className={i < g.firm.stage ? 'done' : i === g.firm.stage ? 'now' : ''}>
            <i />
            <span>{s.name}</span>
          </li>
        ))}
      </ol>

      <div className="reps">
        <Rep label="Öffentlicher Ruf" value={g.firm.repPublic} text="Steigt mit erfüllten Mandaten, zufriedenen Investoren und starken Monaten. Bestimmt, wie viel Geld dir Investoren anvertrauen." />
        <Rep label="Ruf im Hinterzimmer" value={g.firm.repShadow} shadow text="Steigt mit Tipps, gekauften Informationen, Druck und diskreten Geschäften. Öffnet Türen, die offiziell nicht existieren." />
      </div>

      <h3>Fonds</h3>
      <div className="kpis">
        <div><span>Verwaltetes Kapital</span><strong>{bigMoney(equity(g))}</strong><em>Anteilswert {nav(g).toFixed(3)} $</em></div>
        <div><span>Rendite seit Start</span><strong className={ret >= 0 ? 'up' : 'down'}>{pct(ret)}</strong><em>für dich und alle Investoren</em></div>
        <div><span>Dein Vermögen</span><strong>{bigMoney(playerWealth(g))}</strong><em>Provisionen {bigMoney(g.fund.feesEarned)}</em></div>
        <div><span>Geld der Investoren</span><strong>{bigMoney(investorCapital(g))}</strong><em>{g.investors.filter((i) => i.status === 'investiert').length} Investoren</em></div>
      </div>
      <p className="muted small">
        Kosten pro Tag: Miete {money(st.rent)}, Gehälter {money(payroll(g))}. Alles läuft über den Fonds, also zahlen die Investoren anteilig mit.
      </p>

      {req && next && (
        <>
          <h3>Nächste Stufe: {next.name}</h3>
          <p className="muted small">{next.office} · Miete {money(next.rent)} am Tag · Platz für {next.staffCap} Leute</p>
          <ul className="reqs">
            {req.map((r) => (
              <li key={r.label} className={r.ok ? 'ok' : ''}>
                <span>{r.label}</span>
                <span className="meter"><i style={{ width: `${Math.min(100, (r.have / Math.max(1, r.need)) * 100)}%` }} /></span>
                <span className="r small">{r.money ? `${bigMoney(r.have)} / ${bigMoney(r.need)}` : `${Math.floor(r.have)} / ${r.need}`}</span>
              </li>
            ))}
          </ul>
          <button
            className="btn primary"
            disabled={!req.every((r) => r.ok)}
            onClick={() => {
              const r = act(upgrade)!;
              toast(r.msg, r.ok);
            }}
          >
            Umziehen ({money(next.move)})
          </button>
        </>
      )}

      <h3>Was du anderen erzählt hast</h3>
      {g.lies.length === 0 ? (
        <p className="muted small">Bisher keine Übertreibungen. Wer im Gespräch übertreibt, findet die Behauptung hier wieder.</p>
      ) : (
        <ul className="lies">
          {g.lies.slice(0, 12).map((l) => (
            <li key={l.id} className={l.exposed ? 'bad' : l.resolved ? 'ok' : ''}>
              <span className="muted small">{formatShortDate(l.day)} · {l.targetName}</span>
              <span>„{l.claim}“</span>
              <b className="small">{l.exposed ? 'aufgeflogen' : l.resolved ? 'erledigt' : l.kind === 'versprechen' ? `fällig ${formatShortDate(l.dueDay)}` : 'offen'}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Rep({ label, value, text, shadow }: { label: string; value: number; text: string; shadow?: boolean }) {
  return (
    <div className={`rep ${shadow ? 'shadow' : ''}`}>
      <div className="rep-top">
        <span>{label}</span>
        <strong>{Math.round(value)}</strong>
      </div>
      <span className="meter"><i style={{ width: `${value}%` }} /></span>
      <p className="muted small">{shadow ? '' : repLabel(value) + '. '}{text}</p>
    </div>
  );
}
