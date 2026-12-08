import { create } from 'zustand';

/**
 * Musik und Klänge, komplett im Browser erzeugt (WebAudio), ohne Audiodateien.
 * Die Einstellungen liegen getrennt vom Spielstand im localStorage.
 */

export type Mood = 'menu' | 'calm' | 'tense';
export type Sfx = 'open' | 'close' | 'ok' | 'bad' | 'mail' | 'alarm' | 'up' | 'down' | 'tick';

export interface Settings {
  music: number;
  sfx: number;
  muted: boolean;
  /** Womit ein Spiel beginnt: Blick ins Büro oder direkt auf den Bildschirm */
  startView: 'office' | 'desktop';
}

const KEY = 'finanzkanzlei.settings';
const DEFAULTS: Settings = { music: 0.5, sfx: 0.6, muted: false, startView: 'office' };

function load(): Settings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (!raw) return { ...DEFAULTS };
    const s = JSON.parse(raw) as Partial<Settings>;
    const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
    return {
      music: num(s.music, DEFAULTS.music),
      sfx: num(s.sfx, DEFAULTS.sfx),
      muted: s.muted === true,
      startView: s.startView === 'desktop' ? 'desktop' : 'office',
    };
  } catch {
    return { ...DEFAULTS };
  }
}

interface SettingsStore extends Settings {
  set: (p: Partial<Settings>) => void;
}

export const useSettings = create<SettingsStore>((set, get) => ({
  ...load(),
  set: (p) => {
    set(p);
    const { music, sfx, muted, startView } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ music, sfx, muted, startView }));
    } catch {
      /* privater Modus: dann eben nur für diese Sitzung */
    }
    engine.apply();
  },
}));

// ---------------------------------------------------------------------------
// Tonmaterial

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

interface Style {
  bpm: number;
  /** Akkorde als MIDI-Noten, je zwei Takte */
  chords: number[][];
  bass: number[];
  scale: number[];
  /** Wahrscheinlichkeit einer Melodienote je Achtel */
  density: number;
  cutoff: number;
  hats: number;
  /** Bass auf jedem Achtel statt auf 1 und 3 */
  pulse: boolean;
}

const STYLES: Record<Mood, Style> = {
  // Abendstimmung im Büro: weiche Septakkorde, gemächlich
  menu: {
    bpm: 72,
    chords: [[57, 60, 64, 67, 71], [53, 57, 60, 64, 67], [50, 53, 57, 60, 64], [52, 56, 59, 62, 64]],
    bass: [45, 41, 38, 40],
    scale: [69, 71, 72, 74, 76, 79, 81],
    density: 0.18,
    cutoff: 1400,
    hats: 0,
    pulse: false,
  },
  // Handelstag: ruhiger Groove in D-Dorisch
  calm: {
    bpm: 88,
    chords: [[50, 53, 57, 60, 64], [55, 59, 62, 64, 69], [48, 52, 55, 59, 62], [57, 60, 64, 67, 71]],
    bass: [38, 43, 36, 45],
    scale: [62, 64, 65, 67, 69, 71, 72, 74, 76],
    density: 0.3,
    cutoff: 2200,
    hats: 0.5,
    pulse: false,
  },
  // Verdacht, Prozess, Krise: c-Moll, tiefer, treibender
  tense: {
    bpm: 104,
    chords: [[48, 51, 55, 58, 62], [44, 48, 51, 55, 58], [41, 44, 48, 51, 55], [43, 47, 50, 53, 56]],
    bass: [36, 32, 29, 31],
    scale: [60, 62, 63, 65, 67, 68, 71, 72],
    density: 0.22,
    cutoff: 1100,
    hats: 0.8,
    pulse: true,
  },
};

// ---------------------------------------------------------------------------
// Klangerzeugung

class Engine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private noise!: AudioBuffer;
  private timer: number | null = null;
  private step = 0;
  private nextTime = 0;
  private mood: Mood = 'menu';
  private pending: Mood = 'menu';
  private paused = false;
  private section = 0;
  private lastSfx: Partial<Record<Sfx, number>> = {};

  /** Erst nach einer Nutzeraktion darf der Browser Töne abspielen. */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        return;
      }
      const c = this.ctx;
      this.master = c.createGain();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 3;
      this.master.connect(comp).connect(c.destination);
      this.musicBus = c.createGain();
      this.sfxBus = c.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.apply();
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.visibilityState === 'hidden') void this.ctx.suspend();
        else void this.ctx.resume();
      });
    }
    if (this.ctx.state === 'suspended' && document.visibilityState !== 'hidden') void this.ctx.resume();
    this.startLoop();
  }

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Lautstärken aus den Einstellungen übernehmen */
  apply(): void {
    if (!this.ctx) return;
    const s = useSettings.getState();
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.music * 0.55 * (this.paused ? 0.45 : 1), t, 0.3);
    this.sfxBus.gain.setTargetAtTime(s.sfx * 0.8, t, 0.05);
  }

  setMood(m: Mood): void {
    this.pending = m;
  }

  setPaused(p: boolean): void {
    if (this.paused === p) return;
    this.paused = p;
    this.apply();
  }

  private startLoop(): void {
    if (this.timer !== null || !this.ctx) return;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 40);
  }

  private schedule(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    // Nach langer Pause des Tabs nicht alle verpassten Noten nachholen
    if (this.nextTime < c.currentTime - 0.2) this.nextTime = c.currentTime + 0.05;
    while (this.nextTime < c.currentTime + 0.2) {
      this.playStep(this.nextTime);
      const st = STYLES[this.mood];
      this.nextTime += 60 / st.bpm / 4;
    }
  }

  /** Ein Sechzehntel: 16 je Takt, 2 Takte je Akkord, 4 Akkorde je Durchgang */
  private playStep(t: number): void {
    const s = useSettings.getState();
    if (this.step % 32 === 0 && this.pending !== this.mood) {
      // Stimmungswechsel nur am Akkordanfang
      this.mood = this.pending;
      this.step = 0;
    }
    const st = STYLES[this.mood];
    const pos = this.step % 128;
    const chordIdx = Math.floor(pos / 32);
    const inBar = pos % 16;
    if (pos === 0) this.section++;
    const silent = s.muted || s.music === 0;

    if (!silent) {
      const chord = st.chords[chordIdx];
      const beat = 60 / st.bpm;
      if (pos % 32 === 0) this.pad(t, chord, beat * 8, st.cutoff);
      // Bass
      if (st.pulse ? inBar % 2 === 0 : inBar === 0 || inBar === 8 || (inBar === 14 && Math.random() < 0.3)) {
        const root = st.bass[chordIdx];
        const note = !st.pulse && inBar === 8 && Math.random() < 0.4 ? root + 7 : root;
        this.bass(t, note, st.pulse ? beat * 0.45 : beat * 1.6);
      }
      // Hi-Hat auf den Achteln, Akzent auf den Offbeats
      if (st.hats > 0 && inBar % 2 === 0) this.hat(t, inBar % 4 === 2 ? 0.05 * st.hats : 0.022 * st.hats);
      if (this.mood === 'tense' && inBar === 8) this.hat(t, 0.06, 0.12);
      // Melodie: wenige Noten, wechselnde Dichte je Durchgang
      const density = st.density * (this.section % 3 === 2 ? 1.6 : this.section % 3 === 0 ? 0.6 : 1);
      if (inBar % 2 === 0 && Math.random() < density) {
        const n = st.scale[Math.floor(Math.random() * st.scale.length)];
        this.keys(t, n, beat * (Math.random() < 0.3 ? 1.5 : 0.7));
      }
    }
    this.step++;
  }

  private env(t: number, peak: number, attack: number, dur: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0, t + Math.max(attack, dur - 0.1), dur * 0.25 + 0.05);
    return g;
  }

  private osc(type: OscillatorType, freq: number, t: number, stop: number, out: AudioNode, detune = 0): void {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    o.connect(out);
    o.start(t);
    o.stop(stop);
  }

  private pad(t: number, chord: number[], dur: number, cutoff: number): void {
    const c = this.ctx!;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff * 0.5, t);
    f.frequency.linearRampToValueAtTime(cutoff, t + dur * 0.5);
    f.frequency.linearRampToValueAtTime(cutoff * 0.6, t + dur);
    const g = this.env(t, 0.05, 0.8, dur);
    f.connect(g).connect(this.musicBus);
    for (const n of chord) {
      this.osc('triangle', midi(n), t, t + dur + 1.5, f, -6);
      this.osc('sawtooth', midi(n), t, t + dur + 1.5, f, 7);
    }
  }

  private bass(t: number, n: number, dur: number): void {
    const c = this.ctx!;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 380;
    const g = this.env(t, 0.32, 0.012, dur);
    f.connect(g).connect(this.musicBus);
    this.osc('sine', midi(n), t, t + dur + 0.6, f);
    this.osc('triangle', midi(n + 12), t, t + dur + 0.6, f);
  }

  private keys(t: number, n: number, dur: number): void {
    const g = this.env(t, 0.07, 0.006, dur);
    const pan = this.ctx!.createStereoPanner();
    pan.pan.value = Math.random() * 0.8 - 0.4;
    g.connect(pan).connect(this.musicBus);
    this.osc('sine', midi(n), t, t + dur + 0.8, g);
    const h = this.ctx!.createGain();
    h.gain.setValueAtTime(0.25, t);
    h.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    h.connect(g);
    this.osc('sine', midi(n) * 3, t, t + 0.35, h);
  }

  private hat(t: number, vol: number, len = 0.04): void {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = len > 0.08 ? 1800 : 7000;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(this.musicBus);
    src.start(t, Math.random() * 0.5, len + 0.02);
  }

  /** Kurzer Ton für Ereignisse */
  sfx(kind: Sfx): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const s = useSettings.getState();
    if (s.muted || s.sfx === 0) return;
    // Nicht im Dauerfeuer, wenn viele Meldungen gleichzeitig kommen
    const now = performance.now();
    if (now - (this.lastSfx[kind] ?? 0) < 90) return;
    this.lastSfx[kind] = now;
    const t = c.currentTime + 0.01;
    const tone = (n: number, at: number, dur: number, vol: number, type: OscillatorType = 'sine') => {
      const g = c.createGain();
      g.gain.setValueAtTime(0, t + at);
      g.gain.linearRampToValueAtTime(vol, t + at + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      g.connect(this.sfxBus);
      this.osc(type, midi(n), t + at, t + at + dur + 0.05, g);
    };
    switch (kind) {
      case 'tick':
        tone(96, 0, 0.03, 0.05, 'square');
        break;
      case 'open':
        tone(84, 0, 0.06, 0.08);
        tone(91, 0.03, 0.08, 0.06);
        break;
      case 'close':
        tone(88, 0, 0.05, 0.06);
        tone(81, 0.03, 0.07, 0.05);
        break;
      case 'ok':
        tone(79, 0, 0.12, 0.09);
        tone(84, 0.07, 0.18, 0.08);
        break;
      case 'bad':
        tone(52, 0, 0.18, 0.12, 'square');
        tone(51, 0.09, 0.22, 0.1, 'square');
        break;
      case 'mail':
        tone(88, 0, 0.35, 0.09);
        tone(81, 0.12, 0.5, 0.08);
        break;
      case 'alarm':
        for (let i = 0; i < 3; i++) tone(70, i * 0.16, 0.12, 0.1, 'sawtooth');
        break;
      case 'up':
        [72, 76, 79, 84].forEach((n, i) => tone(n, i * 0.09, 0.5, 0.09, 'triangle'));
        break;
      case 'down':
        [60, 56, 53, 48].forEach((n, i) => tone(n, i * 0.18, 0.7, 0.1, 'triangle'));
        break;
    }
  }
}

export const engine = new Engine();

export const sfx = (k: Sfx) => engine.sfx(k);

/** Beim ersten Klick oder Tastendruck den Ton freischalten. */
export function installAudioUnlock(): void {
  if (typeof window === 'undefined') return;
  const go = () => engine.unlock();
  window.addEventListener('pointerdown', go, { capture: true });
  window.addEventListener('keydown', go, { capture: true });
}
