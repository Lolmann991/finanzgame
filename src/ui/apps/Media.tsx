import { useState } from 'react';
import { STAGES } from '../../sim/firm';
import { money } from '../../sim/format';
import { stocks } from '../../sim/market';
import { ACTIONS, MEDIA, actionCost, buyMedium, canBuy, mediaUnlocked, mediumNet, mediumValue, publish, reportPower, sellMedium, type MediaAction } from '../../sim/media';
import type { MediaKind, Medium } from '../../sim/types';
import { useGame, useStore } from '../../store';

export function Media() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);

  return (
    <div className="pad media">
      <h2>Medien</h2>
      <p className="muted small">
        Eigene Medien machen Stimmung und bewegen Kurse. Jeder gefärbte Bericht kostet Glaubwürdigkeit, und ohne Glaubwürdigkeit glaubt dir niemand mehr. Wer
        mit eigenen Berichten an der Börse verdient, betreibt Kursmanipulation.
      </p>
      {!mediaUnlocked(g) && <p className="warn-text small">Medien kann erst eine Kanzlei kaufen. Steig zuerst auf.</p>}

      {g.media.length > 0 && (
        <>
          <h3>Deine Medien</h3>
          {g.media.map((m) => <Owned key={m.id} m={m} />)}
        </>
      )}

      <h3>Zu kaufen</h3>
      <div className="shop">
        {(Object.keys(MEDIA) as MediaKind[]).map((k) => {
          const d = MEDIA[k];
          const owned = g.media.some((m) => m.kind === k);
          const check = canBuy(g, k);
          return (
            <article key={k} className={`shop-item ${owned ? 'owned' : ''}`}>
              <header>
                <strong>{d.name}</strong>
                <span className="muted small">{d.label}</span>
              </header>
              <p className="small">{d.text}</p>
              <p className="small muted">
                Reichweite {d.reach} · Glaubwürdigkeit {d.cred} · Kosten {money(d.upkeep)} am Tag, Werbung bringt einen Teil zurück
              </p>
              {owned ? (
                <span className="small up">Gehört dir</span>
              ) : (
                <button
                  className="btn small"
                  disabled={!check.ok}
                  title={check.ok ? '' : check.msg}
                  onClick={() => {
                    const r = act((g) => buyMedium(g, k))!;
                    toast(r.msg, r.ok);
                  }}
                >
                  Kaufen ({money(d.price)}){g.firm.stage < d.minStage ? ` · ab ${STAGES[d.minStage].name}` : ''}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function Owned({ m }: { m: Medium }) {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [action, setAction] = useState<MediaAction>('push');
  const list = stocks(g);
  const [company, setCompany] = useState(list[0].id);
  const alive = g.rivals.filter((r) => r.alive);
  const [rivalId, setRivalId] = useState(alive[0]?.id ?? '');
  const d = MEDIA[m.kind];
  const net = mediumNet(m);
  const wait = m.readyDay - g.day;
  const a = ACTIONS[action];
  const cost = actionCost(m, action);
  const effect = action === 'push' || action === 'attack' ? `Kurswirkung etwa ${(reportPower(m) * 70).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %` : '';

  function run() {
    const target = action === 'rival' ? rivalId : action === 'push' || action === 'attack' ? company : undefined;
    const r = act((g) => publish(g, m.id, action, target))!;
    toast(r.msg, r.ok);
  }

  return (
    <article className="mandate medium">
      <header>
        <strong>{m.name}</strong>
        <span className="muted small">{d.label} · Wert {money(mediumValue(m))}</span>
      </header>
      <div className="rival-meters">
        <span className="small">Reichweite</span>
        <span className="meter"><i style={{ width: `${m.reach}%` }} /></span>
        <span className="small">Glaubwürdigkeit</span>
        <span className={`meter ${m.cred < 35 ? 'low' : ''}`}><i style={{ width: `${m.cred}%` }} /></span>
      </div>
      <p className="small muted">
        {net > 0 ? `Kostet netto ${money(net)} am Tag.` : `Bringt netto ${money(-net)} am Tag.`} Gefärbte Berichte in 30 Tagen: {m.colored.filter((x) => g.day - x <= 30).length}
        {m.colored.filter((x) => g.day - x <= 30).length >= 4 && <span className="warn-text"> · Die Redaktion murrt.</span>}
      </p>
      <div className="media-form">
        <label className="small">
          Bericht{' '}
          <select value={action} onChange={(e) => setAction(e.target.value as MediaAction)}>
            {(Object.keys(ACTIONS) as MediaAction[]).map((k) => (
              <option key={k} value={k}>{ACTIONS[k].label}</option>
            ))}
          </select>
        </label>
        {(action === 'push' || action === 'attack') && (
          <label className="small">
            Firma{' '}
            <select value={company} onChange={(e) => setCompany(e.target.value)}>
              {list.map((c) => (
                <option key={c.id} value={c.id}>{c.name}{g.positions[c.id] ? (g.positions[c.id].qty > 0 ? ' (im Depot)' : ' (leerverkauft)') : ''}</option>
              ))}
            </select>
          </label>
        )}
        {action === 'rival' && (
          <label className="small">
            Rivale{' '}
            <select value={rivalId} onChange={(e) => setRivalId(e.target.value)}>
              {alive.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className={`small ${a.colored ? 'muted' : ''}`}>
        {a.text}
        {effect && ` ${effect}.`}
        {cost > 0 && ` Kosten ${money(cost)}.`}
      </p>
      <div className="row wrap">
        <button className="btn small primary" disabled={wait > 0} onClick={run}>
          {wait > 0 ? `Redaktion frei in ${wait} ${wait === 1 ? 'Tag' : 'Tagen'}` : 'Veröffentlichen'}
        </button>
        <button
          className="btn small ghost"
          onClick={() => {
            const r = act((g) => sellMedium(g, m.id))!;
            toast(r.msg, r.ok);
          }}
        >
          Verkaufen
        </button>
      </div>
    </article>
  );
}
