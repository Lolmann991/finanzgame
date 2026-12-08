import { useState } from 'react';
import { formatShortDate } from '../../sim/calendar';
import { STAGES, fundReturn, investorCapital, nav, nextStageRequirements, playerWealth, repLabel, stage, upgrade } from '../../sim/firm';
import { bigMoney, money, pct } from '../../sim/format';
import { diff } from '../../sim/difficulty';
import { scale } from '../../sim/incidents';
import { mediaCost } from '../../sim/media';
import { PEACE_COST, RUMOR_COST, STYLE_INFO, league, makePeace, reportRival, spreadRumor, type RivalResult } from '../../sim/rivals';
import { payroll } from '../../sim/staff';
import { equity } from '../../sim/trading';
import { useGame, useStore } from '../../store';
import { Portrait } from '../art/Portrait';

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
          <p className="muted small">Geführt von {g.boss.name} (das bist du){g.boss.generation > 1 ? ` (${g.boss.generation}. Chef, ${g.boss.convictions} Verurteilung${g.boss.convictions === 1 ? '' : 'en'} im Haus)` : ''}</p>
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
        Kosten pro Tag: Miete {money(st.rent * diff(g).rent)}, Gehälter {money(payroll(g))}{g.media.length > 0 && `, Medien ${money(mediaCost(g))}`}. Diese Kosten und alle Honorare laufen über deinen eigenen Anteil am Fonds. Die Investoren tragen nur Gewinne und Verluste aus Anlagen.
      </p>

      {req && next && (
        <>
          <h3>Nächste Stufe: {next.name}</h3>
          <p className="muted small">{next.office} · Miete {money(next.rent * diff(g).rent)} am Tag · Platz für {next.staffCap} Leute</p>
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

      <Rivals />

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

function Rivals() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const rows = league(g);
  const k = scale(g);
  const run = (fn: () => RivalResult) => {
    const r = act(fn)!;
    toast(r.msg, r.ok);
  };
  return (
    <>
      <h3>Konkurrenz</h3>
      <div className="scroll">
        <table className="league">
          <thead>
            <tr><th>#</th><th>Kanzlei</th><th className="r">Kapital</th><th className="r">Ruf</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className={r.me ? 'me' : ''}>
                <td>{i + 1}</td>
                <td>{r.name}</td>
                <td className="r">{bigMoney(r.capital)}</td>
                <td className="r">{Math.round(r.rep)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {g.rivals.filter((r) => r.alive).map((r) => {
        const wait = r.cooldown - g.day;
        return (
          <article key={r.id} className={`rival ${r.style}`}>
            <header className="person-head">
              <Portrait name={r.boss} size={40} mood="serious" />
              <div>
                <strong>{r.name}</strong>
                <span className="muted small"> · {r.boss} · {STYLE_INFO[r.style].label}</span>
              </div>
            </header>
            <p className="muted small">{STYLE_INFO[r.style].goal}</p>
            <div className="rival-meters">
              <span className="small">Feindseligkeit</span>
              <span className={`meter ${r.hostility > 60 ? 'low' : ''}`}><i style={{ width: `${r.hostility}%` }} /></span>
              <span className="small">Verdacht der Aufsicht</span>
              <span className="meter"><i style={{ width: `${r.suspicion}%` }} /></span>
            </div>
            <p className="small">Zuletzt: {r.lastMove}</p>
            <div className="row wrap">
              <button className="btn small" disabled={wait > 0} onClick={() => run(() => spreadRumor(g, r.id))} title="Schadet seinem Ruf und Kapital, macht ihn aber wütend. Die Spur kann zu dir führen.">
                Gerücht streuen ({money(RUMOR_COST * k)})
              </button>
              <button className="btn small" disabled={wait > 0} onClick={() => run(() => makePeace(g, r.id))} title="Senkt die Feindseligkeit.">
                Abendessen ({money(PEACE_COST * k)})
              </button>
              <button className="btn small ghost" disabled={wait > 0 || r.suspicion < 40} onClick={() => run(() => reportRival(g, r.id))} title="Geht erst, wenn gegen ihn schon etwas vorliegt (Verdacht ab 40). Im Hinterzimmer mag man keine Petzen.">
                Bei der Aufsicht melden
              </button>
              {wait > 0 && <span className="muted small">wieder möglich in {wait} {wait === 1 ? 'Tag' : 'Tagen'}</span>}
            </div>
          </article>
        );
      })}
    </>
  );
}
