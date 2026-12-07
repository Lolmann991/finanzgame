import { useEffect, useRef, useState } from 'react';

interface Props {
  points: number[];
  /** gestrichelte Linien, z. B. Stop-Loss oder fairer Wert */
  marks?: { value: number; label: string; tone: 'stop' | 'limit' | 'fair' }[];
  height?: number;
  /** Beschriftung der Achse; Standard: Kurs mit zwei Nachkommastellen */
  format?: (v: number) => string;
}

/** Kurschart als SVG in echter Pixelgröße, damit Beschriftungen scharf bleiben. */
export function Chart({ points, marks = [], height = 220, format = (v) => v.toFixed(v < 10 ? 2 : 1) }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (points.length < 2) return <div ref={ref} className="chart empty" style={{ height }}>Noch keine Kurse</div>;

  const padR = 64;
  const padT = 12;
  const padB = 18;
  const values = [...points, ...marks.map((m) => m.value)];
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const span = hi - lo || hi * 0.01;
  lo -= span * 0.08;
  hi += span * 0.08;
  const X = (i: number) => (i / (points.length - 1)) * (w - padR);
  const Y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (height - padT - padB);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p).toFixed(1)}`).join('');
  const up = points[points.length - 1] >= points[0];
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => lo + (hi - lo) * t);
  const last = points[points.length - 1];

  return (
    <div ref={ref} className="chart" style={{ height }}>
      <svg width={w} height={height} role="img" aria-label={`Verlauf, zuletzt ${format(last)}`}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1="0" x2={w - padR} y1={Y(t)} y2={Y(t)} className="grid" />
            <text x={w - padR + 6} y={Y(t) + 4} className="axis">
              {format(t)}
            </text>
          </g>
        ))}
        <path d={`${line}L${X(points.length - 1)} ${height - padB}L0 ${height - padB}Z`} className={`area ${up ? 'up' : 'down'}`} />
        <path d={line} className={`line ${up ? 'up' : 'down'}`} />
        {marks.map((m, i) => (
          <g key={i}>
            <line x1="0" x2={w - padR} y1={Y(m.value)} y2={Y(m.value)} className={`mark ${m.tone}`} />
            <text x="6" y={Y(m.value) - 4} className={`mark-label ${m.tone}`}>
              {m.label} {format(m.value)}
            </text>
          </g>
        ))}
        <circle cx={X(points.length - 1)} cy={Y(last)} r="3.5" className={`dot ${up ? 'up' : 'down'}`} />
      </svg>
    </div>
  );
}
