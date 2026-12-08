import { useState } from 'react';
import { formatShortDate } from '../../sim/calendar';
import { ROLE_EFFECT, ROLE_LABEL, stage } from '../../sim/firm';
import { money } from '../../sim/format';
import { TRAITS, bonusAmount, fire, hire, payBonus, raiseSalary } from '../../sim/staff';
import type { Role } from '../../sim/types';
import { useGame, useStore } from '../../store';
import { useTalk } from '../Dialogue';
import { Portrait } from '../art/Portrait';

export function Staff() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const talk = useTalk();
  const [confirm, setConfirm] = useState<string | null>(null);
  const cap = stage(g).staffCap;
  const full = g.staff.length >= cap;
  const candidates = g.candidates.filter((c) => !c.refused);

  function run(fn: Parameters<typeof act>[0]) {
    const r = act(fn) as { ok: boolean; msg: string };
    toast(r.msg, r.ok);
  }

  return (
    <div className="pad staff">
      <div className="row between">
        <h2>Team</h2>
        <span className="muted small">{g.staff.length} von {cap} Plätzen · {g.appointmentsLeft} Termine heute frei</span>
      </div>
      {g.staff.length === 0 ? (
        <p className="muted">Noch arbeitest du allein. Unten warten Bewerber.</p>
      ) : (
        <div className="people">
          {g.staff.map((e) => (
            <article key={e.id} className={`person ${e.loyalty < 30 ? 'risk' : ''}`}>
              <header>
                <Portrait name={e.name} size={40} mood={e.loyalty < 30 ? 'serious' : 'neutral'} />
                <div>
                  <strong>{e.name}</strong>
                  <span className="muted small">{ROLE_LABEL[e.role]} · seit {formatShortDate(e.hiredDay)}</span>
                </div>
                {e.knowsSecrets && <span className="tag" title="Hat krumme Geschäfte mitbekommen. Wer im Streit geht, kann reden.">weiß zu viel</span>}
              </header>
              <dl className="pfacts">
                <dt>Können</dt>
                <dd><span className="meter"><i style={{ width: `${e.skill}%` }} /></span>{Math.round(e.skill)}</dd>
                <dt>Loyalität</dt>
                <dd><span className={`meter ${e.loyalty < 30 ? 'low' : ''}`}><i style={{ width: `${e.loyalty}%` }} /></span>{Math.round(e.loyalty)}</dd>
                <dt>Gehalt</dt>
                <dd>{money(e.salary)} am Tag</dd>
                <dt>Art</dt>
                <dd title={TRAITS[e.trait].text}>{TRAITS[e.trait].label}, {e.quirk}</dd>
              </dl>
              <div className="row wrap">
                <button className="btn small" onClick={() => run((g) => payBonus(g, e.id))} disabled={g.cash < bonusAmount(e)}>
                  Bonus {money(bonusAmount(e))}
                </button>
                <button className="btn small" onClick={() => run((g) => raiseSalary(g, e.id))}>Gehalt +15 %</button>
                {confirm === e.id ? (
                  <>
                    <button className="btn small warn" onClick={() => { run((g) => fire(g, e.id)); setConfirm(null); }}>
                      Wirklich entlassen ({money(e.salary * 20)})
                    </button>
                    <button className="btn small ghost" onClick={() => setConfirm(null)}>Nein</button>
                  </>
                ) : (
                  <button className="btn small ghost" onClick={() => setConfirm(e.id)}>Entlassen</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <h3>Bewerber</h3>
      {full && <p className="warn-text small">Das Büro ist voll. Zieh um (Fenster Kanzlei), um mehr Leute einzustellen.</p>}
      {candidates.length === 0 ? (
        <p className="muted small">Gerade keine Bewerbungen. Neue kommen etwa jede Woche.</p>
      ) : (
        <div className="people">
          {candidates.map((c) => (
            <article key={c.id} className="person cand">
              <header>
                <Portrait name={c.name} size={40} />
                <div>
                  <strong>{c.name}</strong>
                  <span className="muted small">{ROLE_LABEL[c.role]} · bis {formatShortDate(c.untilDay)}</span>
                </div>
              </header>
              <dl className="pfacts">
                <dt>Können</dt>
                <dd><span className="meter"><i style={{ width: `${c.skill}%` }} /></span>{c.skill}</dd>
                <dt>Fordert</dt>
                <dd>{money(c.asks)} am Tag</dd>
                <dt>Art</dt>
                <dd>{TRAITS[c.trait].label}, {c.quirk}</dd>
              </dl>
              <p className="muted small">{TRAITS[c.trait].text}</p>
              <div className="row wrap">
                <button className="btn small primary" onClick={() => talk('hire', c.id)} disabled={full || g.appointmentsLeft <= 0}>
                  Bewerbungsgespräch
                </button>
                <button className="btn small" onClick={() => run((g) => hire(g, c.id))} disabled={full}>
                  Zum Wunschgehalt einstellen
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      <p className="muted small">Im Gespräch lässt sich das Gehalt drücken, und ein gutes Gespräch macht loyaler. Es kostet einen Termin.</p>

      <h3>Was die Rollen bringen</h3>
      <dl className="cfacts roles">
        {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
          <div key={r} className="contents">
            <dt>{ROLE_LABEL[r]}</dt>
            <dd>{ROLE_EFFECT[r]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function initials(name: string): string {
  return name
    .replace(/^(Sheikh|Dr\.) /, '')
    .split(' ')
    .filter((w) => /^[A-ZÄÖÜ]/.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('');
}
