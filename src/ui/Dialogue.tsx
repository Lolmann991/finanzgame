import { useEffect, useRef } from 'react';
import { ANSWER_HINT, ANSWER_LABEL, answer, concludeDialogue, leaveDialogue, persona, stakes, startDialogue } from '../sim/dialogue';
import type { DialogueKind } from '../sim/types';
import { useGame, useStore } from '../store';
import { Portrait } from './art/Portrait';
import { useModal } from './useModal';

/** Startet ein Gespräch und meldet, wenn es nicht geht. */
export function useTalk() {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  return (kind: DialogueKind, id: string) => {
    const r = act((g) => startDialogue(g, kind, id))!;
    if (!r.ok) toast(r.msg, false);
  };
}

const KIND_TITLE: Record<DialogueKind, string> = {
  pitch: 'Pitch',
  hire: 'Bewerbungsgespräch',
  mandat: 'Honorarverhandlung',
};

export function DialogueView() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const d = g.dialogue!;
  const logRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, [d.round, d.result]);
  const p = persona(g, d);
  const done = d.result !== 'offen';

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' });
  }, [d.log.length]);

  function close() {
    const msg = d.log.filter((l) => l.who === 'note').at(-1)?.text;
    const ok = d.result === 'zusage';
    act(leaveDialogue);
    if (done && msg) toast(msg, ok);
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="dlg-name" ref={ref}>
      <div className="dialogue">
        <header className="dlg-head">
          <Portrait name={d.name} size={64} mood={d.result === 'zusage' ? 'smile' : d.result === 'absage' ? 'serious' : 'neutral'} />
          <div>
            <span className="muted small">{KIND_TITLE[d.kind]}</span>
            <h2 id="dlg-name">{d.name}</h2>
            <span className="muted small">{d.subtitle}</span>
          </div>
          <div className="dlg-round" aria-label={`Runde ${Math.min(d.round + 1, d.maxRounds)} von ${d.maxRounds}`}>
            {Array.from({ length: d.maxRounds }, (_, i) => (
              <i key={i} className={i < d.round ? 'done' : i === d.round && !done ? 'now' : ''} />
            ))}
          </div>
        </header>

        <div className="dlg-bar-wrap">
          <div className="dlg-bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(d.bar)} aria-label="Verhandlungsbalken">
            <i className={d.bar >= d.threshold ? 'ok' : ''} style={{ width: `${d.bar}%` }} />
            <b style={{ left: `${d.threshold}%` }} title="Ab hier gibt es eine Zusage" />
          </div>
          <div className="dlg-bar-labels small">
            <span>skeptisch</span>
            <span>{d.bar >= d.threshold ? 'überzeugt' : `Zusage ab ${d.threshold}`}</span>
          </div>
          <p className="small dlg-stakes">{stakes(g, d)}</p>
        </div>

        <div className="dlg-log" ref={logRef} aria-live="polite">
          {d.log.map((l, i) => (
            <p key={i} className={`say ${l.who}`}>{l.text}</p>
          ))}
        </div>

        {!done ? (
          <>
            <p className="muted small dlg-hint">Was du weißt: {p.hint}</p>
            <div className="answers">
              {d.options.map((o, i) => (
                <button key={o.answer} className={`answer ${o.answer}`} onClick={() => act((g) => answer(g, o.answer))} title={ANSWER_HINT[o.answer]} data-choice={i + 1}>
                  <span className="a-type"><kbd>{i + 1}</kbd> {ANSWER_LABEL[o.answer]}</span>
                  <span className="a-text">{o.text}</span>
                </button>
              ))}
            </div>
            <div className="row wrap dlg-actions">
              <button className="btn small" onClick={() => act((g) => concludeDialogue(g))}>Jetzt abschließen</button>
              <button className="btn small ghost" onClick={close}>Gespräch verlassen</button>
              <span className="muted small">Die Zeit steht, solange ihr redet.</span>
            </div>
          </>
        ) : (
          <div className="row dlg-actions">
            <span className={`dlg-result ${d.result}`}>{d.result === 'zusage' ? 'Zusage' : 'Absage'}</span>
            <button className="btn primary" onClick={close} data-autofocus>Schließen</button>
          </div>
        )}
      </div>
    </div>
  );
}
