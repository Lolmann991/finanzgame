import { STAGES } from '../../sim/firm';
import { money } from '../../sim/format';
import { DECOR, DEVICES, DEVICE_ORDER, FLOORS, STYLES, buyDecor, buyDevice, floorLabel, restyleCost, setStyle } from '../../sim/office';
import type { OfficeStyle } from '../../sim/types';
import { useGame, useStore } from '../../store';

/** Gerät, Einrichtung und Dekoration fürs Chefbüro. Bezahlt wird aus der Kanzleikasse. */
export function OfficePanel() {
  const g = useGame();
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const run = (fn: () => { ok: boolean; msg: string }) => {
    const r = act(fn)!;
    toast(r.msg, r.ok);
  };
  const cur = DEVICE_ORDER.indexOf(g.office.device);
  const next = STAGES[g.firm.stage + 1];

  return (
    <div className="office-shop">
      <h3>Dein Büro</h3>
      <p className="small muted">
        {floorLabel(g)}.{next ? ` Mit dem Aufstieg zum ${next.name} geht es in die ${FLOORS[g.firm.stage + 1]}. Etage.` : ' Höher geht es nicht.'}
      </p>

      <h4>Arbeitsgerät</h4>
      {DEVICE_ORDER.map((d, i) => {
        const def = DEVICES[d];
        const locked = g.firm.stage < def.minStage;
        return (
          <article key={d} className={`shop-item ${i <= cur ? 'owned' : ''}`}>
            <header>
              <strong>{def.name}</strong>
              <span className="muted small">{def.label}</span>
            </header>
            <p className="small">{def.text}</p>
            {i === cur ? (
              <span className="small up">Steht auf dem Schreibtisch</span>
            ) : i < cur ? (
              <span className="small muted">Ersetzt</span>
            ) : (
              <button className="btn small" disabled={locked} onClick={() => run(() => buyDevice(g, d))}>
                Kaufen ({money(def.price)}){locked ? ` · ab ${STAGES[def.minStage].name}` : ''}
              </button>
            )}
          </article>
        );
      })}

      <h4>Einrichtung</h4>
      <div className="row wrap" role="radiogroup" aria-label="Stil">
        {(Object.keys(STYLES) as OfficeStyle[]).map((s) => (
          <button
            key={s}
            role="radio"
            aria-checked={g.office.style === s}
            className={`chip ${g.office.style === s ? 'on' : ''}`}
            onClick={() => g.office.style !== s && run(() => setStyle(g, s))}
            title={STYLES[s].text}
          >
            {STYLES[s].label}
          </button>
        ))}
      </div>
      <p className="small muted">
        {STYLES[g.office.style].text} Umbauen kostet {money(restyleCost(g))}.
      </p>

      <h4>Dekoration</h4>
      {Object.entries(DECOR).map(([id, d]) => {
        const has = g.office.decor.includes(id);
        return (
          <div key={id} className="decor-row">
            <span>
              <strong>{d.label}</strong> <span className="small muted">{d.text} Weniger Stress.</span>
            </span>
            {has ? <span className="small up">Steht im Büro</span> : <button className="btn small" onClick={() => run(() => buyDecor(g, id))}>{money(d.price)}</button>}
          </div>
        );
      })}
    </div>
  );
}
