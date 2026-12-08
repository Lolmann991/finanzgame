import { useRef } from 'react';
import { useStore, type Win } from '../store';

interface Props {
  win: Win;
  title: string;
  width: number;
  height: number;
  deskWidth: number;
  children: React.ReactNode;
}

/** Ein verschiebbares Fenster im fiktiven Betriebssystem des Monitors. */
export function Window({ win, title, width, height, deskWidth, children }: Props) {
  const move = useStore((s) => s.move);
  const close = useStore((s) => s.close);
  const focus = useStore((s) => s.focus);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const w = Math.min(width, deskWidth - 16);
  const x = win.x < 0 ? Math.max(8, deskWidth - w - 24) : Math.min(win.x, Math.max(8, deskWidth - w - 8));

  function onDown(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest('button')) return;
    drag.current = { dx: e.clientX - x, dy: e.clientY - win.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onMove(e: React.PointerEvent) {
    if (!drag.current) return;
    move(win.id, Math.max(0, e.clientX - drag.current.dx), Math.max(0, e.clientY - drag.current.dy));
  }
  function onUp() {
    drag.current = null;
  }

  return (
    <section
      className="window"
      style={{ left: x, top: win.y, width: w, height: `min(${height}px, calc(100% - ${win.y + 8}px))`, zIndex: win.z }}
      onPointerDown={() => focus(win.id)}
      onFocus={() => focus(win.id)}
      aria-label={title}
      data-win={win.id}
      tabIndex={-1}
    >
      <div className="titlebar" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
        <button className="close" onClick={() => close(win.id)} aria-label={`${title} schließen`} />
        <span>{title}</span>
      </div>
      <div className="window-body">{children}</div>
    </section>
  );
}
