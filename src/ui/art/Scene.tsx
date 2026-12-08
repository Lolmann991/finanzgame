import { memo, type ReactNode } from 'react';

// Standbilder für Ereignisse und Enden: flache Illustrationen als SVG, ohne Bilddateien.

export type SceneKind =
  | 'gericht'
  | 'gala'
  | 'yacht'
  | 'presse'
  | 'familie'
  | 'krise'
  | 'razzia'
  | 'ruhestand'
  | 'legende'
  | 'strippenzieher'
  | 'flucht'
  | 'absturz';

const W = 640;
const H = 220;

/** Silhouette von vorn oder hinten: Kopf und Schultern */
function Person({ x, y, s = 1, fill = '#14181d', glass }: { x: number; y: number; s?: number; fill?: string; glass?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill}>
      <circle cx="0" cy="-58" r="11" />
      <path d="M-22 0 Q-24 -36 -8 -44 L8 -44 Q24 -36 22 0 Z" />
      {glass && <path d="M18 -40 l6 -14 h-8 l6 14 v10 h-4 h8" stroke={fill} strokeWidth="1.5" fill="none" />}
    </g>
  );
}

function Grad({ id, stops, vertical = true }: { id: string; stops: [number, string][]; vertical?: boolean }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={vertical ? 0 : 1} y2={vertical ? 1 : 0}>
      {stops.map(([o, c]) => (
        <stop key={o} offset={o} stopColor={c} />
      ))}
    </linearGradient>
  );
}

function Skyline({ y, fill, lit, seed = 1 }: { y: number; fill: string; lit?: string; seed?: number }) {
  const out: ReactNode[] = [];
  let x = -10;
  let s = seed * 9301;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  while (x < W + 10) {
    const w = 22 + r() * 40;
    const h = 30 + r() * 90;
    out.push(<rect key={x} x={x} y={y - h} width={w - 3} height={h + 40} fill={fill} />);
    if (lit)
      for (let k = 0; k < 6; k++) {
        if (r() < 0.5) out.push(<rect key={`${x}-${k}`} x={x + 4 + r() * (w - 14)} y={y - h + 6 + r() * (h - 12)} width="3" height="4" fill={lit} />);
      }
    x += w;
  }
  return <g>{out}</g>;
}

function art(kind: SceneKind, id: string): ReactNode {
  const g = (n: string) => `${id}-${n}`;
  switch (kind) {
    case 'gericht':
      return (
        <>
          <defs>
            <Grad id={g('w')} stops={[[0, '#5a3a24'], [1, '#3a2416']]} />
          </defs>
          <rect width={W} height={H} fill={`url(#${g('w')})`} />
          {Array.from({ length: 16 }, (_, i) => (
            <rect key={i} x={i * 40} y="0" width="2" height="150" fill="#2a1a10" opacity="0.5" />
          ))}
          <circle cx="320" cy="44" r="26" fill="#b08d57" />
          <circle cx="320" cy="44" r="19" fill="#3a2416" />
          <path d="M310 44 l10 -10 l10 10 l-10 10 Z" fill="#b08d57" />
          <rect x="500" y="20" width="4" height="110" fill="#8a7a5a" />
          <path d="M504 22 h48 v34 h-48 Z" fill="#1f3a5f" />
          <path d="M504 40 h48 M504 48 h48" stroke="#e8e1d4" strokeWidth="3" />
          <rect x="170" y="84" width="300" height="70" fill="#4a2e1c" />
          <rect x="160" y="78" width="320" height="10" fill="#6b4426" />
          <Person x={320} y={82} s={0.8} fill="#14181d" />
          <rect x="0" y="150" width={W} height="70" fill="#2a1a10" />
          <rect x="60" y="160" width="200" height="12" fill="#6b4426" />
          <rect x="380" y="160" width="200" height="12" fill="#6b4426" />
          <Person x={120} y={222} s={1.1} fill="#0d0f12" />
          <Person x={190} y={222} s={1.1} fill="#0d0f12" />
          <Person x={450} y={222} s={1.1} fill="#0d0f12" />
          <Person x={520} y={222} s={1.1} fill="#0d0f12" />
        </>
      );
    case 'gala':
      return (
        <>
          <defs>
            <Grad id={g('b')} stops={[[0, '#1a1438'], [1, '#3a2a4a']]} />
            <radialGradient id={g('c')}>
              <stop offset="0" stopColor="#ffe6a8" stopOpacity="0.9" />
              <stop offset="1" stopColor="#ffe6a8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width={W} height={H} fill={`url(#${g('b')})`} />
          <circle cx="320" cy="40" r="90" fill={`url(#${g('c')})`} />
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} cx={260 + i * 15} cy={44 + Math.sin(i) * 6} r="5" fill="#fff4d6" />
          ))}
          {Array.from({ length: 22 }, (_, i) => (
            <circle key={`l${i}`} cx={i * 30 + 6} cy={14 + Math.sin(i * 1.3) * 6} r="2.2" fill="#ffd98a" />
          ))}
          {[110, 320, 530].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="186" rx="78" ry="18" fill="#f4f1ea" />
              <rect x={x - 78} y="186" width="156" height="40" fill="#e8e3d8" />
              <rect x={x - 2} y="150" width="4" height="30" fill="#c9a66b" />
              <circle cx={x} cy="146" r="9" fill="#e05a6a" />
            </g>
          ))}
          <Person x={200} y={180} s={1.2} fill="#0d0b1a" glass />
          <Person x={250} y={182} s={1.15} fill="#0d0b1a" />
          <Person x={420} y={180} s={1.2} fill="#0d0b1a" glass />
          <Person x={470} y={184} s={1.1} fill="#0d0b1a" />
        </>
      );
    case 'yacht':
      return (
        <>
          <defs>
            <Grad id={g('s')} stops={[[0, '#3f6db0'], [0.6, '#f2a46a'], [1, '#f6d28a']]} />
            <Grad id={g('m')} stops={[[0, '#2a5c7a'], [1, '#14304a']]} />
          </defs>
          <rect width={W} height="140" fill={`url(#${g('s')})`} />
          <circle cx="470" cy="128" r="34" fill="#ffe2a0" />
          <rect y="136" width={W} height="84" fill={`url(#${g('m')})`} />
          {Array.from({ length: 10 }, (_, i) => (
            <rect key={i} x={380 + (i % 3) * 30 - i * 4} y={142 + i * 7} width={60 - i * 3} height="2" fill="#ffd98a" opacity="0.6" />
          ))}
          <path d="M120 168 L470 168 L440 196 L150 196 Z" fill="#f6f6f4" />
          <path d="M160 168 L200 140 L380 140 L410 168 Z" fill="#e8e8e6" />
          <path d="M220 140 L250 122 L340 122 L360 140 Z" fill="#dcdcda" />
          {Array.from({ length: 7 }, (_, i) => (
            <rect key={`w${i}`} x={210 + i * 26} y="148" width="18" height="8" rx="2" fill="#2a3a4a" />
          ))}
          <rect x="296" y="96" width="3" height="28" fill="#c9c9c6" />
          <path d="M140 200 Q300 206 460 200" stroke="#fff" strokeOpacity="0.4" strokeWidth="3" fill="none" />
          <path d="M80 50 q8 -8 16 0 q8 -8 16 0 M130 70 q6 -6 12 0 q6 -6 12 0" stroke="#1a2230" strokeWidth="2" fill="none" />
        </>
      );
    case 'presse':
      return (
        <>
          <rect width={W} height={H} fill="#0f1420" />
          <path d="M120 0 L60 220 L240 220 Z" fill="#fff" opacity="0.06" />
          <path d="M520 0 L400 220 L580 220 Z" fill="#fff" opacity="0.06" />
          <rect x="230" y="26" width="180" height="100" rx="4" fill="#1d2a40" />
          <rect x="240" y="36" width="160" height="80" fill="#0b5d63" />
          <polyline points="250,100 280,90 300,96 330,70 360,78 390,50" stroke="#3ccf7d" strokeWidth="3" fill="none" />
          <rect x="248" y="42" width="40" height="14" rx="3" fill="#c0392b" />
          <text x="268" y="53" fontSize="10" fontWeight="700" fill="#fff" textAnchor="middle" fontFamily="Inter, sans-serif">LIVE</text>
          <rect x="200" y="150" width="240" height="70" fill="#2c3646" />
          <rect x="190" y="144" width="260" height="10" fill="#3d4a5e" />
          <Person x={280} y={146} s={0.9} fill="#05070b" />
          <Person x={360} y={146} s={0.9} fill="#05070b" />
          <g fill="#1c2230">
            <rect x="40" y="110" width="70" height="44" rx="4" />
            <rect x="104" y="120" width="26" height="24" />
            <rect x="72" y="154" width="6" height="60" />
            <path d="M75 160 L45 214 M75 160 L105 214" stroke="#1c2230" strokeWidth="5" />
          </g>
          <circle cx="58" cy="122" r="4" fill="#c0392b" />
          <g fill="#1c2230">
            <rect x="530" y="100" width="70" height="44" rx="4" />
            <rect x="510" y="110" width="26" height="24" />
            <rect x="562" y="144" width="6" height="70" />
          </g>
        </>
      );
    case 'familie':
      return (
        <>
          <defs>
            <Grad id={g('s')} stops={[[0, '#2a3a6a'], [1, '#e8946a']]} />
          </defs>
          <rect width={W} height={H} fill={`url(#${g('s')})`} />
          <circle cx="110" cy="50" r="18" fill="#fff4d6" opacity="0.8" />
          <path d="M360 120 L460 60 L560 120 L560 200 L360 200 Z" fill="#3a2a2a" />
          <path d="M350 124 L460 54 L570 124" stroke="#2a1a1a" strokeWidth="10" fill="none" />
          <rect x="390" y="136" width="44" height="36" fill="#ffd27a" />
          <rect x="486" y="136" width="44" height="36" fill="#ffd27a" />
          <rect x="446" y="150" width="28" height="50" fill="#2a1a1a" />
          <circle cx="250" cy="130" r="34" fill="#1f2a22" />
          <rect x="246" y="150" width="8" height="50" fill="#1f2a22" />
          <rect y="198" width={W} height="22" fill="#1a1a20" />
          <Person x={150} y={200} s={1.0} fill="#14181d" />
          <Person x={190} y={200} s={1.05} fill="#14181d" />
          <Person x={226} y={200} s={0.62} fill="#14181d" />
          <Person x={120} y={200} s={0.55} fill="#14181d" />
        </>
      );
    case 'krise':
      return (
        <>
          <rect width={W} height={H} fill="#140a0c" />
          <rect width={W} height={H} fill="#c0392b" opacity="0.08" />
          {Array.from({ length: 10 }, (_, i) => {
            const x = 14 + (i % 5) * 126;
            const y = 14 + Math.floor(i / 5) * 72;
            return (
              <g key={i}>
                <rect x={x} y={y} width="112" height="62" rx="3" fill="#22121a" stroke="#3a1a22" />
                <polyline
                  points={Array.from({ length: 8 }, (_, k) => `${x + 8 + k * 14},${y + 14 + k * 5 + ((i * 7 + k * 13) % 9)}`).join(' ')}
                  stroke="#ff4b3a"
                  strokeWidth="2.5"
                  fill="none"
                />
                <text x={x + 104} y={y + 14} fontSize="9" fill="#ff6b5b" textAnchor="end" fontFamily="Inter, sans-serif">−{((i * 37) % 9) + 3},{(i * 3) % 10} %</text>
              </g>
            );
          })}
          <rect y="168" width={W} height="52" fill="#0a0507" />
          <Person x={150} y={222} s={1.1} fill="#000" />
          <Person x={330} y={222} s={1.15} fill="#000" />
          <Person x={500} y={222} s={1.1} fill="#000" />
        </>
      );
    case 'razzia':
      return (
        <>
          <rect width={W} height={H} fill="#1a1f28" />
          <path d="M0 0 L640 0 L520 70 L120 70 Z" fill="#232a36" />
          <rect x="120" y="70" width="400" height="110" fill="#2a3240" />
          <circle cx="90" cy="40" r="60" fill="#3a6ad0" opacity="0.25" />
          <circle cx="560" cy="40" r="60" fill="#c0392b" opacity="0.22" />
          <path d="M240 110 L120 220 L200 220 Z" fill="#fff6c8" opacity="0.12" />
          <path d="M420 110 L520 220 L440 220 Z" fill="#fff6c8" opacity="0.12" />
          {[[170, 160], [222, 160], [196, 128], [430, 166], [482, 166]].map(([x, y]) => (
            <g key={`${x}${y}`}>
              <rect x={x} y={y} width="48" height="34" fill="#b08d57" />
              <rect x={x + 6} y={y + 12} width="36" height="8" fill="#f4f1ea" />
            </g>
          ))}
          <Person x={300} y={222} s={1.2} fill="#0a0d12" />
          <Person x={370} y={222} s={1.2} fill="#0a0d12" />
          <text x="300" y="196" fontSize="12" fontWeight="700" fill="#e0a526" textAnchor="middle" fontFamily="Inter, sans-serif">AUFSICHT</text>
        </>
      );
    case 'ruhestand':
      return (
        <>
          <defs>
            <Grad id={g('s')} stops={[[0, '#5b86c5'], [0.7, '#f3b57a'], [1, '#f9dca0']]} />
          </defs>
          <rect width={W} height="140" fill={`url(#${g('s')})`} />
          <circle cx="430" cy="128" r="30" fill="#fff0c0" />
          <rect y="134" width={W} height="40" fill="#3f7fa0" />
          <rect y="170" width={W} height="50" fill="#e8d3a6" />
          <rect x="0" y="150" width="240" height="70" fill="#8a5a3a" />
          {Array.from({ length: 8 }, (_, i) => (
            <rect key={i} x={i * 30} y="150" width="2" height="70" fill="#6a4228" />
          ))}
          <path d="M60 176 l60 -24 l10 6 l-56 24 Z" fill="#f4f1ea" />
          <path d="M64 178 l-6 20 M118 156 l8 34" stroke="#6a4228" strokeWidth="4" />
          <path d="M540 220 Q548 120 556 70" stroke="#4a3020" strokeWidth="8" fill="none" />
          {[0, 1, 2, 3, 4].map((k) => (
            <path key={k} d={`M556 70 q${-40 + k * 20} ${-10 + Math.abs(k - 2) * 8} ${-70 + k * 35} ${20 + Math.abs(k - 2) * 6}`} stroke="#2f6b35" strokeWidth="9" fill="none" strokeLinecap="round" />
          ))}
          <rect x="160" y="150" width="14" height="22" rx="3" fill="#e05a6a" />
        </>
      );
    case 'legende':
      return (
        <>
          <rect width={W} height={H} fill="#0e1422" />
          <path d="M320 0 L220 170 L420 170 Z" fill="#fff6dc" opacity="0.14" />
          <rect x="140" y="20" width="360" height="40" fill="#0b5d63" />
          <text x="320" y="46" fontSize="16" fontWeight="700" fill="#e3f0f0" textAnchor="middle" fontFamily="Inter, sans-serif">Wall Street Awards · Lebenswerk</text>
          <rect x="296" y="120" width="48" height="56" fill="#2c3646" />
          <rect x="288" y="114" width="64" height="10" fill="#3d4a5e" />
          <Person x={320} y={116} s={0.9} fill="#0a0d12" />
          <path d="M346 70 l6 -12 l6 12 Z" fill="#e0a526" />
          <rect y="176" width={W} height="44" fill="#0a0e18" />
          {Array.from({ length: 14 }, (_, i) => (
            <circle key={i} cx={20 + i * 46} cy={200 + (i % 2) * 6} r="13" fill="#05070c" />
          ))}
        </>
      );
    case 'strippenzieher':
      return (
        <>
          <rect width={W} height={H} fill="#0b0d12" />
          <rect x="360" y="20" width="250" height="150" fill="#121a2a" />
          <Skyline y={170} fill="#0a0f1a" lit="#ffd98a" seed={3} />
          <rect x="350" y="10" width="270" height="10" fill="#0b0d12" />
          <rect x="0" y="0" width="360" height={H} fill="#0b0d12" />
          <rect x="610" y="0" width="30" height={H} fill="#0b0d12" />
          <path d="M160 40 L90 170 L250 170 Z" fill="#ffd98a" opacity="0.12" />
          <rect x="60" y="170" width="300" height="50" fill="#2a1a12" />
          <rect x="150" y="30" width="20" height="14" fill="#1d6b3c" />
          {Array.from({ length: 5 }, (_, i) => (
            <g key={i}>
              <line x1={110 + i * 40} y1="0" x2={110 + i * 40} y2={120 + (i % 2) * 14} stroke="#b0a890" strokeWidth="1" opacity="0.5" />
              <rect x={102 + i * 40} y={120 + (i % 2) * 14} width="16" height="22" rx="3" fill="#3a3430" />
              <circle cx={110 + i * 40} cy={114 + (i % 2) * 14} r="6" fill="#3a3430" />
            </g>
          ))}
          <Person x={480} y={220} s={1.3} fill="#05060a" />
        </>
      );
    case 'flucht':
      return (
        <>
          <defs>
            <Grad id={g('s')} stops={[[0, '#2a4a8a'], [0.55, '#f0a46a'], [1, '#2a6a8a']]} />
            <clipPath id={g('win')}>
              <rect x="230" y="20" width="180" height="180" rx="80" />
            </clipPath>
          </defs>
          <rect width={W} height={H} fill="#d8d6d0" />
          <rect x="0" y="0" width={W} height="20" fill="#c8c6c0" />
          <rect x="222" y="12" width="196" height="196" rx="88" fill="#bdbbb5" />
          <g clipPath={`url(#${g('win')})`}>
            <rect x="230" y="20" width="180" height="180" fill={`url(#${g('s')})`} />
            <ellipse cx="300" cy="150" rx="40" ry="8" fill="#e8d3a6" />
            <ellipse cx="300" cy="148" rx="20" ry="5" fill="#2f6b35" />
            <ellipse cx="270" cy="70" rx="50" ry="10" fill="#fff" opacity="0.6" />
            <ellipse cx="370" cy="96" rx="40" ry="8" fill="#fff" opacity="0.5" />
          </g>
          <rect x="60" y="120" width="120" height="100" rx="12" fill="#3a3430" />
          <rect x="470" y="120" width="120" height="100" rx="12" fill="#3a3430" />
          <rect x="480" y="150" width="34" height="46" rx="3" fill="#0b5d63" />
          <text x="497" y="178" fontSize="9" fill="#e3f0f0" textAnchor="middle" fontFamily="Inter, sans-serif">PASS</text>
        </>
      );
    case 'absturz':
      return (
        <>
          <rect width={W} height={H} fill="#11151c" />
          <rect x="40" y="16" width="560" height="140" fill="#1a2230" />
          <Skyline y={156} fill="#0d121a" lit="#8a8f7a" seed={7} />
          {Array.from({ length: 60 }, (_, i) => (
            <line key={i} x1={(i * 53) % 600 + 40} y1={(i * 37) % 120 + 16} x2={(i * 53) % 600 + 36} y2={(i * 37) % 120 + 30} stroke="#9ab0c8" strokeOpacity="0.35" strokeWidth="1" />
          ))}
          <path d="M40 16 h560 v140 h-560 Z" stroke="#0a0d12" strokeWidth="8" fill="none" />
          <rect x="316" y="16" width="8" height="140" fill="#0a0d12" />
          <rect y="156" width={W} height="64" fill="#0c0f14" />
          <rect x="120" y="150" width="80" height="54" fill="#8a6a42" />
          <rect x="124" y="140" width="20" height="16" fill="#3a6ad0" opacity="0.7" />
          <path d="M150 150 l10 -18 l12 18" fill="#e8e1d4" />
          <g transform="translate(420 196) rotate(-70)">
            <rect x="-30" y="-6" width="60" height="10" fill="#2a2e36" />
            <rect x="-6" y="-40" width="10" height="36" fill="#2a2e36" />
          </g>
        </>
      );
  }
}

/** Standbild als breites Banner über einem Dialog oder einer Mail */
export const Scene = memo(function Scene({ kind, label }: { kind: SceneKind; label?: string }) {
  const id = `sc-${kind}`;
  return (
    <svg className="scene" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={label ?? ''}>
      {art(kind, id)}
    </svg>
  );
});

const INCIDENT_SCENES: Record<string, SceneKind> = {
  gala: 'gala',
  charity_auktion: 'gala',
  auszeichnung: 'legende',
  investor_dinner: 'gala',
  betriebsfeier: 'gala',
  konferenz: 'legende',
  uni_vortrag: 'legende',
  yacht_einladung: 'yacht',
  staatsfonds: 'yacht',
  journalist: 'presse',
  fernseh: 'presse',
  talkshow: 'presse',
  paparazzi: 'presse',
  redaktion_aufstand: 'presse',
  zeitung_lob: 'presse',
  medienpartner: 'presse',
  falscher_tipp_presse: 'presse',
  schulauffuehrung: 'familie',
  hochzeitstag: 'familie',
  familienurlaub: 'familie',
  vorladung: 'gericht',
  klage_kunde: 'gericht',
  durchsuchung: 'razzia',
  stromausfall: 'krise',
  hackerangriff: 'krise',
  wasserrohr: 'krise',
  bestechung_beamter: 'strippenzieher',
  schwarzgeld_kunde: 'strippenzieher',
  datenleck_angebot: 'strippenzieher',
  erpressung: 'strippenzieher',
};

export const incidentScene = (id: string): SceneKind | null => INCIDENT_SCENES[id] ?? null;
