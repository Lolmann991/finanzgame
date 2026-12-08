import { memo } from 'react';

// Gezeichnete Porträts, aus dem Namen abgeleitet: Derselbe Name ergibt immer dasselbe Gesicht.

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SKIN = ['#f3d2b8', '#e8b994', '#d49a6a', '#b97c4f', '#8d5a3a', '#5e3b26'];
const HAIR = ['#1c1410', '#3a2618', '#6b4426', '#a8763e', '#d9b36c', '#8a8580', '#c8c4be', '#7a2e1a'];
const SUIT = ['#1f2a3a', '#2c2f36', '#3b4652', '#4a3328', '#203b33', '#5a1f2a', '#6d6f73', '#14181d'];
const BG = ['#dfe9ea', '#e8e1d4', '#dfe3ea', '#e6dcdf', '#dde6dc', '#ece6d6'];
const TIE = ['#8a1f2b', '#0b5d63', '#b7791f', '#2c3e70', '#5a2a6a'];

export type Mood = 'neutral' | 'smile' | 'serious';

interface Props {
  name: string;
  size?: number;
  mood?: Mood;
  /** Rahmenfarbe, etwa für Rivalen */
  ring?: string;
  className?: string;
}

export const Portrait = memo(function Portrait({ name, size = 40, mood = 'neutral', ring, className }: Props) {
  const r = rng(hash(name));
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const skin = pick(SKIN);
  const old = r() < 0.25;
  const hair = old ? pick(HAIR.slice(5, 7)) : pick(HAIR.slice(0, 5).concat(HAIR[7]));
  const suit = pick(SUIT);
  const bg = pick(BG);
  const style = Math.floor(r() * 7);
  const rx = 19 + r() * 4;
  const ry = 24 + r() * 4;
  const glasses = r() < 0.28;
  const beard = r() < 0.16;
  const tie = r() < 0.5 ? pick(TIE) : null;
  const eyeY = 46 + r() * 2;
  const eyeDx = 7.5 + r() * 1.5;
  const brow = mood === 'serious' ? 0.18 : mood === 'smile' ? -0.08 : r() * 0.1 - 0.05;
  const id = `p${hash(name).toString(36)}`;
  const top = 46 - ry;

  const hairBack =
    style === 2 ? <path d={`M${50 - rx - 4} ${top + 14} Q50 ${top - 8} ${50 + rx + 4} ${top + 14} L${50 + rx + 6} 84 Q50 90 ${50 - rx - 6} 84 Z`} fill={hair} /> : null;
  let hairTop: React.ReactNode = null;
  if (style === 0) hairTop = <path d={`M${50 - rx} ${eyeY - 8} Q${50 - rx} ${top - 3} 50 ${top - 3} Q${50 + rx} ${top - 3} ${50 + rx} ${eyeY - 8} Q50 ${top + 8} ${50 - rx} ${eyeY - 8} Z`} fill={hair} />;
  if (style === 1)
    hairTop = <path d={`M${50 - rx - 1} ${eyeY - 4} Q${50 - rx} ${top - 4} ${54} ${top - 3} Q${50 + rx + 2} ${top} ${50 + rx} ${eyeY - 6} Q${58} ${top + 6} ${40} ${top + 9} Q${50 - rx + 3} ${top + 14} ${50 - rx - 1} ${eyeY - 4} Z`} fill={hair} />;
  if (style === 2) hairTop = <path d={`M${50 - rx - 1} ${eyeY} Q${50 - rx} ${top - 4} 50 ${top - 4} Q${50 + rx} ${top - 4} ${50 + rx + 1} ${eyeY} Q${50 + rx - 4} ${top + 10} 50 ${top + 8} Q${50 - rx + 4} ${top + 10} ${50 - rx - 1} ${eyeY} Z`} fill={hair} />;
  if (style === 3) hairTop = <path d={`M${50 - rx} ${eyeY} Q${50 - rx} ${eyeY - 12} ${50 - rx + 4} ${eyeY - 14} L${50 - rx + 3} ${eyeY + 2} Z M${50 + rx} ${eyeY} Q${50 + rx} ${eyeY - 12} ${50 + rx - 4} ${eyeY - 14} L${50 + rx - 3} ${eyeY + 2} Z`} fill={hair} />;
  if (style === 4)
    hairTop = (
      <>
        <circle cx="50" cy={top - 4} r="8" fill={hair} />
        <path d={`M${50 - rx} ${eyeY - 6} Q${50 - rx} ${top - 2} 50 ${top - 2} Q${50 + rx} ${top - 2} ${50 + rx} ${eyeY - 6} Q50 ${top + 6} ${50 - rx} ${eyeY - 6} Z`} fill={hair} />
      </>
    );
  if (style === 5)
    hairTop = (
      <g fill={hair}>
        {Array.from({ length: 9 }, (_, i) => {
          const a = Math.PI * (0.05 + (0.9 * i) / 8);
          return <circle key={i} cx={50 - Math.cos(a) * (rx + 1)} cy={top + 10 - Math.sin(a) * 12} r={6.5} />;
        })}
      </g>
    );
  if (style === 6) hairTop = <path d={`M${50 - rx + 1} ${eyeY - 9} Q50 ${top - 2} ${50 + rx - 1} ${eyeY - 9} Q50 ${top + 4} ${50 - rx + 1} ${eyeY - 9} Z`} fill={hair} opacity={0.75} />;

  const mouthY = 46 + ry * 0.55;
  const mouth =
    mood === 'smile' ? `M44 ${mouthY - 1} Q50 ${mouthY + 4} 56 ${mouthY - 1}` : mood === 'serious' ? `M44.5 ${mouthY + 1} Q50 ${mouthY - 1.5} 55.5 ${mouthY + 1}` : `M45 ${mouthY} Q50 ${mouthY + 1.5} 55 ${mouthY}`;

  return (
    <svg className={`portrait ${className ?? ''}`} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id={id}>
          <circle cx="50" cy="50" r="50" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="100" height="100" fill={bg} />
        {hairBack}
        <rect x="43" y={46 + ry - 6} width="14" height="16" fill={skin} />
        <rect x="43" y={46 + ry - 6} width="14" height="16" fill="#000" opacity="0.12" />
        <path d="M8 110 Q10 80 36 76 L50 92 L64 76 Q90 80 92 110 Z" fill={suit} />
        <path d="M40 76 L50 92 L60 76 L56 74 L50 84 L44 74 Z" fill="#f4f4f2" />
        {tie && <path d="M48 82 L52 82 L54 100 L50 104 L46 100 Z" fill={tie} />}
        <ellipse cx={50 - rx} cy={eyeY + 3} rx="3.2" ry="5" fill={skin} />
        <ellipse cx={50 + rx} cy={eyeY + 3} rx="3.2" ry="5" fill={skin} />
        <ellipse cx="50" cy="46" rx={rx} ry={ry} fill={skin} />
        {beard && <path d={`M${50 - rx + 1} ${eyeY + 6} Q${50 - rx + 2} ${46 + ry + 3} 50 ${46 + ry + 2} Q${50 + rx - 2} ${46 + ry + 3} ${50 + rx - 1} ${eyeY + 6} Q50 ${mouthY + 8} ${50 - rx + 1} ${eyeY + 6} Z`} fill={hair} opacity="0.85" />}
        {hairTop}
        <g stroke={old ? '#7a746e' : hair} strokeWidth="1.8" strokeLinecap="round" fill="none">
          <path d={`M${50 - eyeDx - 4} ${eyeY - 5 + brow * 10} L${50 - eyeDx + 4} ${eyeY - 5 - brow * 10}`} />
          <path d={`M${50 + eyeDx - 4} ${eyeY - 5 - brow * 10} L${50 + eyeDx + 4} ${eyeY - 5 + brow * 10}`} />
        </g>
        <ellipse cx={50 - eyeDx} cy={eyeY} rx="1.9" ry="2.2" fill="#1c1a18" />
        <ellipse cx={50 + eyeDx} cy={eyeY} rx="1.9" ry="2.2" fill="#1c1a18" />
        <path d={`M50 ${eyeY + 2} L48 ${eyeY + 10} L51 ${eyeY + 10.5}`} stroke="#000" strokeOpacity="0.25" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <path d={mouth} stroke="#7a3b30" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        {glasses && (
          <g stroke="#1c1a18" strokeWidth="1.4" fill="rgba(255,255,255,0.12)">
            <rect x={50 - eyeDx - 6} y={eyeY - 4.5} width="12" height="9" rx="3" />
            <rect x={50 + eyeDx - 6} y={eyeY - 4.5} width="12" height="9" rx="3" />
            <path d={`M${50 - eyeDx + 6} ${eyeY - 1} L${50 + eyeDx - 6} ${eyeY - 1}`} />
          </g>
        )}
      </g>
      {ring && <circle cx="50" cy="50" r="48.5" fill="none" stroke={ring} strokeWidth="3" />}
    </svg>
  );
});
