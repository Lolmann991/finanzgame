import { useEffect, useMemo, useRef, useState } from 'react';
import { TICKS_PER_DAY, dateOf, formatClock } from '../../sim/calendar';
import { fundReturn } from '../../sim/firm';
import { bigMoney, pct } from '../../sim/format';
import { company, dayChange, stocks } from '../../sim/market';
import { DEVICES, floorLabel, floorOf } from '../../sim/office';
import { equity } from '../../sim/trading';
import type { GameState } from '../../sim/types';
import { useGame, useStore } from '../../store';
import { OfficePanel } from './OfficePanel';
import { OfficeScene, type ScreenInfo } from './scene';

function screenInfo(g: GameState, selected: string): ScreenInfo {
  const ch = fundReturn(g);
  const c = company(g, selected);
  return {
    firm: g.firm.name,
    capital: bigMoney(equity(g)),
    change: `${pct(ch)} seit Gründung`,
    up: ch >= 0,
    chartTitle: `${c.name} · 60 Tage`,
    series: [...c.closes.slice(-59), c.price],
    quotes: stocks(g)
      .slice(0, 10)
      .map((x) => {
        const d = dayChange(x);
        return { t: x.ticker, ch: pct(d), up: d >= 0 };
      }),
    headlines: g.news.slice(0, 5).map((n) => n.text),
    clock: formatClock(g.tick),
  };
}

const hourOf = (tick: number) => 9.5 + (tick / TICKS_PER_DAY) * 6.5;
const dayOfYear = (day: number) => {
  const d = dateOf(day);
  return Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000);
};

export default function Office3D() {
  const g = useGame();
  const rev = useStore((s) => s.rev);
  const setView = useStore((s) => s.setView);
  const toast = useStore((s) => s.toast);
  const selected = useStore((s) => s.selectedCompany);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<OfficeScene | null>(null);
  const [hover, setHover] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [panel, setPanel] = useState(false);
  const floor = floorOf(g);
  const decorKey = g.office.decor.join(',');

  useEffect(() => {
    const canvas = canvasRef.current!;
    let s: OfficeScene;
    try {
      s = new OfficeScene(canvas);
    } catch {
      toast('Das 3D-Büro braucht WebGL. Es geht direkt an den Schreibtisch.', false);
      setView('desktop');
      return;
    }
    sceneRef.current = s;
    (window as unknown as { __office?: OfficeScene }).__office = s;
    const fit = () => s.resize(canvas.clientWidth || 1, canvas.clientHeight || 1);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    const cur = useStore.getState().game!;
    s.configure({ device: cur.office.device, style: cur.office.style, decor: cur.office.decor, floor: floorOf(cur) });
    s.setTime(hourOf(cur.tick), dayOfYear(cur.day));
    s.setScreen(screenInfo(cur, useStore.getState().selectedCompany));
    s.zoomOut();
    return () => {
      ro.disconnect();
      s.dispose();
      sceneRef.current = null;
    };
  }, [setView, toast]);

  useEffect(() => {
    sceneRef.current?.configure({ device: g.office.device, style: g.office.style, decor: g.office.decor, floor });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.office.device, g.office.style, decorKey, floor]);

  // Bildschirm und Tageszeit folgen dem Spiel
  useEffect(() => {
    const s = sceneRef.current;
    if (!s) return;
    s.setTime(hourOf(g.tick), dayOfYear(g.day));
    s.setScreen(screenInfo(g, selected));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.tick, g.day, rev, selected]);

  function enter() {
    const s = sceneRef.current;
    if (!s || leaving) return;
    setLeaving(true);
    setPanel(false);
    s.zoomIn(() => setView('desktop'));
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'SELECT') return;
      if (e.key === 'Enter' || e.key === 'z' || e.key === 'Z' || e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === 'Escape' && panel) setPanel(false);
        else enter();
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const norm = (e: React.PointerEvent | React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1] as const;
  };
  const device = DEVICES[g.office.device];
  const hint = useMemo(() => (g.tutorial.active && !g.tutorial.finished ? 'Klick auf den Bildschirm, um mit der Arbeit anzufangen.' : ''), [g.tutorial.active, g.tutorial.finished]);

  return (
    <div className={`office3d ${leaving ? 'leaving' : ''}`}>
      <canvas
        ref={canvasRef}
        className={hover ? 'hover' : ''}
        onPointerMove={(e) => {
          if (leaving) return;
          const [x, y] = norm(e);
          setHover(sceneRef.current?.pointer(x, y) ?? false);
        }}
        onClick={(e) => {
          const [x, y] = norm(e);
          if (sceneRef.current?.hitScreen(x, y)) enter();
        }}
        aria-label="Dein Büro. Klick auf den Bildschirm, um zu arbeiten."
      />
      {!leaving && (
        <>
          {hint && <p className="office-hint">{hint}</p>}
          <div className="office-hud bottom">
            <button className="btn primary" onClick={enter}>
              An den Schreibtisch <kbd>Enter</kbd>
            </button>
            <button className={`btn ${panel ? 'on' : ''}`} onClick={() => setPanel(!panel)} aria-expanded={panel}>
              Büro einrichten
            </button>
            <span className="muted-light small">{device.name} · {floorLabel(g)}{g.paused ? ' · Pause' : ''}</span>
          </div>
          {panel && (
            <aside className="office-panel">
              <OfficePanel />
            </aside>
          )}
        </>
      )}
    </div>
  );
}
