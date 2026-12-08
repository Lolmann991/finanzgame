import { useEffect } from 'react';
import { formatShortDate } from '../../sim/calendar';
import { decide } from '../../sim/incidents';
import { company } from '../../sim/market';
import type { Mail as MailT } from '../../sim/types';
import { useGame, useStore } from '../../store';
import { Scene, incidentScene } from '../art/Scene';

export function Mail() {
  const g = useGame();
  const selId = useStore((s) => s.selectedMail);
  const select = useStore((s) => s.selectMail);
  const act = useStore((s) => s.act);
  const sel = g.mails.find((m) => m.id === selId) ?? g.mails[0];

  useEffect(() => {
    if (sel && !sel.read) act(() => (sel.read = true));
  }, [sel, act]);

  return (
    <div className="mail">
      <ul className="mail-list" role="listbox" aria-label="Posteingang">
        {g.mails.map((m) => (
          <li key={m.id}>
            <button className={`mail-item ${m.id === sel?.id ? 'sel' : ''} ${m.read ? '' : 'unread'}`} onClick={() => select(m.id)} role="option" aria-selected={m.id === sel?.id}>
              <span className="mi-from">{m.from}</span>
              <span className="mi-date">{formatShortDate(m.day)}</span>
              <span className="mi-subj">
                {m.tipId && <i className="tipdot" title="Tipp" />}
                {m.choice && m.choice.chosen === null && <i className="choicedot" title="Wartet auf deine Entscheidung" />}
                {m.subject}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <article className="pad mail-body">
        {sel ? (
          <>
            {sel.choice && incidentScene(sel.choice.incidentId) && <Scene kind={incidentScene(sel.choice.incidentId)!} />}
            <h2>{sel.subject}</h2>
            <p className="muted">Von {sel.from} · {formatShortDate(sel.day)}</p>
            {sel.body.split('\n\n').map((p, i) => (
              <p key={i} className="pre">{p}</p>
            ))}
            {sel.tipId && <TipCard tipId={sel.tipId} />}
            {sel.choice && <ChoiceCard mail={sel} />}
          </>
        ) : (
          <p className="muted">Keine Mails.</p>
        )}
      </article>
    </div>
  );
}

function TipCard({ tipId }: { tipId: string }) {
  const g = useGame();
  const open = useStore((s) => s.open);
  const select = useStore((s) => s.selectCompany);
  const tip = g.tips.find((t) => t.id === tipId);
  if (!tip) return <p className="muted small">Dieser Tipp ist veraltet.</p>;
  const ev = tip.eventId ? g.events.find((e) => e.id === tip.eventId) : null;
  const over = g.day > tip.expiresDay || ev?.published;
  const c = tip.companyId ? company(g, tip.companyId) : null;

  return (
    <div className={`tipcard ${tip.direction > 0 ? 'pos' : 'neg'}`}>
      <div className="tip-head">
        <strong>Insider-Tipp</strong>
        <span>{tip.direction > 0 ? 'Kurs steigt' : 'Kurs fällt'}</span>
      </div>
      <div className="cred">
        <span>Glaubwürdigkeit</span>
        <span className="meter"><i style={{ width: `${tip.credibility}%` }} /></span>
        <b>{tip.credibility} %</b>
      </div>
      <p className="small">
        {over
          ? 'Die Nachricht ist inzwischen öffentlich oder der Tipp ist verfallen.'
          : `Gilt spätestens bis ${formatShortDate(tip.expiresDay)}. Danach weiß es jeder.`}
        {tip.paid && ' Bezahlt: Die Zahlung ist eine Spur.'}
      </p>
      <p className="small warn-text">Wer auf diesen Tipp handelt, begeht Insiderhandel. Große Trades kurz vor der Meldung fallen der Aufsicht auf.</p>
      {c && (
        <button className="btn small" onClick={() => { select(c.id); open('market'); }}>
          {c.name} in der Börse öffnen
        </button>
      )}
    </div>
  );
}

function ChoiceCard({ mail }: { mail: MailT }) {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const ch = mail.choice!;
  if (ch.chosen !== null) {
    return (
      <div className="choicecard done">
        <strong>Entschieden: {ch.options[ch.chosen]}</strong>
        {ch.result && <p className="small pre">{ch.result}</p>}
      </div>
    );
  }
  const left = ch.until - g.day;
  return (
    <div className="choicecard">
      <div className="tip-head">
        <strong>Deine Entscheidung</strong>
        <span className="muted small">{left > 0 ? `noch ${left} ${left === 1 ? 'Tag' : 'Tage'}` : 'heute'}, sonst gilt die letzte Möglichkeit</span>
      </div>
      <div className="choice-opts">
        {ch.options.map((o, i) => (
          <button
            key={i}
            className="btn small"
            onClick={() => {
              const r = act((g) => decide(g, mail.id, i));
              if (r) toast(r, true);
            }}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
