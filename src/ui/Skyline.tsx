// Nächtliche Skyline von Manhattan als Hintergrund: Blick aus dem Bürofenster.
// Die Gebäude werden mit festem Startwert erzeugt, damit sie bei jedem Laden gleich aussehen.

interface Tower {
  x: number;
  w: number;
  h: number;
  layer: number;
  spire: boolean;
  lights: { x: number; y: number }[];
}

function build(): Tower[] {
  let s = 12345;
  const r = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const towers: Tower[] = [];
  for (let layer = 0; layer < 3; layer++) {
    let x = -20;
    while (x < 1600) {
      const w = 40 + r() * (layer === 2 ? 90 : 60);
      const h = (layer === 0 ? 260 : layer === 1 ? 200 : 140) + r() * (layer === 0 ? 300 : 220);
      const lights: { x: number; y: number }[] = [];
      if (layer > 0) {
        for (let ly = 900 - h + 14; ly < 890; ly += 14) {
          for (let lx = x + 6; lx < x + w - 6; lx += 10) if (r() < 0.16) lights.push({ x: lx, y: ly });
        }
      }
      towers.push({ x, w, h, layer, spire: r() < 0.12, lights });
      x += w + (layer === 2 ? 14 : 4) + r() * 20;
    }
  }
  return towers;
}

const TOWERS = build();
const FILL = ['#16233a', '#101a2c', '#0a1220'];

export function Skyline() {
  return (
    <svg className="skyline" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#060a14" />
          <stop offset="0.65" stopColor="#14233d" />
          <stop offset="1" stopColor="#2c3f5c" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sky)" />
      <circle cx="1260" cy="150" r="34" fill="#e8e2cf" opacity="0.85" />
      {TOWERS.map((t, i) => (
        <g key={i}>
          <rect x={t.x} y={900 - t.h} width={t.w} height={t.h} fill={FILL[t.layer]} />
          {t.spire && <path d={`M${t.x + t.w / 2 - 4} ${900 - t.h}l4 -60l4 60z`} fill={FILL[t.layer]} />}
          {t.lights.map((l, j) => (
            <rect key={j} x={l.x} y={l.y} width="4" height="6" fill="#f3d38a" opacity={t.layer === 2 ? 0.9 : 0.55} />
          ))}
        </g>
      ))}
    </svg>
  );
}
