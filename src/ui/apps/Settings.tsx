import { engine, sfx, useSettings } from '../audio';

function Slider({ label, value, onChange, id }: { label: string; value: number; onChange: (v: number) => void; id: string }) {
  return (
    <div className="set-row">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(value * 100)}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        aria-valuetext={`${Math.round(value * 100)} %`}
      />
      <span className="set-val">{Math.round(value * 100)} %</span>
    </div>
  );
}

/** Einstellungen gelten für diesen Browser, nicht für den Spielstand. */
export function Settings() {
  const s = useSettings();
  return (
    <div className="pad settings">
      <h2>Einstellungen</h2>
      <p className="muted small">Diese Einstellungen gelten für diesen Browser und werden nicht mit dem Spielstand exportiert.</p>

      <h3>Ton</h3>
      <div className="set-row">
        <label htmlFor="set-mute">Ton</label>
        <button id="set-mute" className={`btn small ${s.muted ? '' : 'primary'}`} onClick={() => s.set({ muted: !s.muted })} aria-pressed={!s.muted}>
          {s.muted ? 'Aus' : 'An'}
        </button>
        <span className="set-val muted small">Taste U</span>
      </div>
      <Slider id="set-music" label="Musik" value={s.music} onChange={(v) => s.set({ music: v })} />
      <Slider
        id="set-sfx"
        label="Klänge"
        value={s.sfx}
        onChange={(v) => {
          s.set({ sfx: v });
          sfx('ok');
        }}
      />
      {!engine.ready && !s.muted && <p className="muted small">Der Browser spielt Ton erst nach dem ersten Klick oder Tastendruck ab.</p>}
      <p className="muted small">Die Musik entsteht live im Browser. Sie wird ruhiger, wenn das Spiel pausiert, und düsterer, wenn die Aufsicht ermittelt, ein Prozess läuft oder eine Krise die Märkte erschüttert.</p>

      <h3>Spielstart</h3>
      <div className="set-row">
        <span>Ansicht beim Laden</span>
        <div className="row">
          <button className={`chip ${s.startView === 'office' ? 'on' : ''}`} onClick={() => s.set({ startView: 'office' })} aria-pressed={s.startView === 'office'}>
            Büro
          </button>
          <button className={`chip ${s.startView === 'desktop' ? 'on' : ''}`} onClick={() => s.set({ startView: 'desktop' })} aria-pressed={s.startView === 'desktop'}>
            Bildschirm
          </button>
        </div>
      </div>
    </div>
  );
}
