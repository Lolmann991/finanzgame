import * as THREE from 'three';
import type { Device, OfficeStyle } from '../../sim/types';

// Das Chefbüro in 3D. Gerendert wird nur bei Bedarf: wenn sich etwas ändert, die Maus bewegt wird oder die Kamera fährt.
// Die Skyline ist ein einziges InstancedMesh; die Fenster der Hochhäuser entstehen im Shader aus der Weltposition.

export interface OfficeConfig {
  device: Device;
  style: OfficeStyle;
  decor: string[];
  /** Etage, bestimmt die Höhe über der Straße */
  floor: number;
}

export interface ScreenInfo {
  firm: string;
  capital: string;
  change: string;
  up: boolean;
  chartTitle: string;
  series: number[];
  quotes: { t: string; ch: string; up: boolean }[];
  headlines: string[];
  clock: string;
}

const FLOOR_HEIGHT = 3.6;
const SEAT = new THREE.Vector3(0, 1.2, 1.05);
const LOOK = new THREE.Vector3(0, 1.0, -3);
const FOV = 55;

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const col = (hex: number) => new THREE.Color(hex);

// ---------- Himmel und Stadt ----------

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSun;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
  if (h < 0.0) c = uHorizon * 0.7;
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  c += uSun * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.25);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const CITY_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(m) * normal);
  #ifdef USE_INSTANCING_COLOR
  vColor = instanceColor;
  #else
  vColor = vec3(0.5);
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const CITY_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSun;
uniform vec3 uAmbient;
uniform vec3 uFog;
uniform vec3 uGlass;
uniform float uNight;
uniform float uGroundY;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 n = normalize(vNormal);
  float diff = max(dot(n, normalize(uSunDir)), 0.0);
  vec3 base = vColor;
  vec3 c = base * (uAmbient + uSun * diff);
  float dist = distance(vWorld, cameraPosition);
  if (abs(n.y) < 0.5) {
    float u = abs(n.x) > 0.5 ? vWorld.z : vWorld.x;
    float y = vWorld.y - uGroundY;
    vec2 g = vec2(u / 3.2, y / 3.6);
    vec2 f = fract(g);
    vec2 cell = floor(g);
    float win = step(0.16, f.x) * step(f.x, 0.84) * step(0.22, f.y) * step(f.y, 0.86) * step(1.0, cell.y);
    // Farbe auf ganze Stufen runden: winzige Rundungsfehler würden sonst jedes Fenster flackern lassen
    float h = hash(cell + floor(vColor.rg * 255.0 + 0.5) * 1.37);
    float lit = step(1.0 - (0.12 + 0.6 * uNight), h);
    // Weit weg werden die Fenster zum Mittelwert, sonst flimmert es.
    float aa = 1.0 - smoothstep(0.25, 0.8, max(fwidth(g.x), fwidth(g.y)));
    win = mix(0.45, win, aa);
    lit = mix(0.12 + 0.6 * uNight, lit, aa);
    vec3 glass = mix(base * 0.35, uGlass, 0.55) * (uAmbient * 1.2 + uSun * diff * 0.6);
    c = mix(c, glass, win * 0.85);
    c += win * lit * vec3(1.0, 0.82, 0.52) * (0.18 + 1.1 * uNight);
  } else {
    c *= 0.85;
  }
  float fog = smoothstep(60.0, 2600.0, dist);
  c = mix(c, uFog, fog);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function buildCity(): THREE.InstancedMesh {
  const r = rng(20270104);
  const boxes: { x: number; z: number; w: number; d: number; h: number; tone: number }[] = [];
  const add = (x: number, z: number, w: number, d: number, h: number) => boxes.push({ x, z, w, d, h, tone: r() });

  // Gegenüber: eine Reihe Häuser direkt auf der anderen Straßenseite
  for (let x = -260; x < 260; ) {
    const w = 14 + r() * 26;
    add(x + w / 2, -34 - r() * 6, w - 1.5, 18 + r() * 8, 16 + r() * 38);
    x += w;
  }
  // Blöcke bis zum Fluss
  for (let bz = -70; bz > -1250; bz -= 52) {
    for (let bx = -1300; bx < 1300; bx += 78) {
      const n = 1 + Math.floor(r() * 3);
      const far = -bz / 1250;
      for (let i = 0; i < n; i++) {
        const w = 58 / n - 2;
        const x = bx + 2 + (i + 0.5) * (58 / n) + (r() - 0.5) * 4;
        const z = bz - 2 - r() * 6;
        const tower = r() < 0.07 + 0.05 * (1 - far);
        const h = tower ? 160 + r() ** 1.5 * 280 : 18 + r() ** 2.2 * (90 + 60 * (1 - far));
        add(x, z - 12, w, 22 + r() * 8, h);
      }
    }
  }
  // Wahrzeichen: ein paar sehr hohe Türme
  [
    [-180, -520, 34, 430],
    [240, -760, 30, 380],
    [-520, -980, 40, 360],
    [90, -1150, 26, 470],
  ].forEach(([x, z, w, h]) => add(x, z, w, w, h));
  // Am anderen Ufer: niedriger und weiter weg
  for (let bz = -1480; bz > -2600; bz -= 70) {
    for (let bx = -2200; bx < 2200; bx += 90) {
      if (r() < 0.25) continue;
      add(bx + r() * 30, bz - r() * 20, 30 + r() * 30, 30 + r() * 20, 12 + r() ** 2 * 70);
    }
  }

  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    vertexShader: CITY_VERT,
    fragmentShader: CITY_FRAG,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.3, 0.5, -0.6) },
      uSun: { value: new THREE.Color(1, 1, 1) },
      uAmbient: { value: new THREE.Color(0.5, 0.5, 0.6) },
      uFog: { value: new THREE.Color(0.8, 0.85, 0.9) },
      uGlass: { value: new THREE.Color(0.6, 0.7, 0.8) },
      uNight: { value: 0 },
      uGroundY: { value: 0 },
    },
  });
  const mesh = new THREE.InstancedMesh(geo, mat, boxes.length);
  const m = new THREE.Matrix4();
  const palette = [col(0x8d939b), col(0x9c8f80), col(0x6f7780), col(0xb5ada2), col(0x5c6670), col(0x7d6e62), col(0xa9b1b8)];
  boxes.forEach((b, i) => {
    m.makeScale(b.w, b.h, b.d);
    m.setPosition(b.x, 0, b.z);
    mesh.setMatrixAt(i, m);
    const c = palette[Math.floor(b.tone * palette.length)].clone();
    // Kleiner Versatz, damit der Shader pro Haus andere Fenster leuchten lässt
    c.r += (b.tone * 13.7) % 0.04;
    c.g += (b.tone * 7.3) % 0.04;
    mesh.setColorAt(i, c);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

// ---------- Texturen aus Canvas ----------

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

function parquet(): THREE.CanvasTexture {
  const r = rng(7);
  return canvasTexture(
    512,
    512,
    (c) => {
      for (let y = 0; y < 512; y += 32) {
        for (let x = -((y / 32) % 2) * 64; x < 512; x += 128) {
          const l = 30 + r() * 14;
          c.fillStyle = `hsl(24, 45%, ${l}%)`;
          c.fillRect(x, y, 127, 31);
          c.strokeStyle = 'rgba(0,0,0,0.25)';
          c.strokeRect(x + 0.5, y + 0.5, 127, 31);
          c.globalAlpha = 0.12;
          for (let k = 0; k < 6; k++) {
            c.fillStyle = r() < 0.5 ? '#000' : '#fff';
            c.fillRect(x, y + r() * 30, 127, 1);
          }
          c.globalAlpha = 1;
        }
      }
    },
    [4, 4],
  );
}

function stone(): THREE.CanvasTexture {
  const r = rng(11);
  return canvasTexture(
    512,
    512,
    (c) => {
      c.fillStyle = '#cfccc6';
      c.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 3000; i++) {
        c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.05})`;
        c.fillRect(r() * 512, r() * 512, 2 + r() * 4, 2 + r() * 4);
      }
      c.strokeStyle = 'rgba(0,0,0,0.12)';
      c.lineWidth = 2;
      for (let p = 0; p <= 512; p += 256) {
        c.beginPath();
        c.moveTo(p, 0);
        c.lineTo(p, 512);
        c.moveTo(0, p);
        c.lineTo(512, p);
        c.stroke();
      }
    },
    [3, 3],
  );
}

function painting(): THREE.CanvasTexture {
  const r = rng(99);
  return canvasTexture(512, 360, (c) => {
    c.fillStyle = '#efe9dc';
    c.fillRect(0, 0, 512, 360);
    const colors = ['#0b5d63', '#c0392b', '#e0a526', '#14181d', '#3d6db5', '#e8d9c0'];
    for (let i = 0; i < 9; i++) {
      c.fillStyle = colors[Math.floor(r() * colors.length)];
      c.globalAlpha = 0.85;
      c.fillRect(r() * 420, r() * 280, 60 + r() * 200, 40 + r() * 140);
    }
    c.globalAlpha = 1;
    c.strokeStyle = '#14181d';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(330, 170, 90, 0.3, 4.4);
    c.stroke();
  });
}

// ---------- Bildschirme ----------

type ScreenKind = 'main' | 'quotes' | 'ticker';

function drawScreen(c: CanvasRenderingContext2D, kind: ScreenKind, info: ScreenInfo | null) {
  const W = c.canvas.width;
  const H = c.canvas.height;
  c.fillStyle = '#0d1624';
  c.fillRect(0, 0, W, H);
  if (!info) return;
  const font = (px: number, w = 400) => `${w} ${px}px Inter, system-ui, sans-serif`;
  if (kind === 'ticker') {
    c.fillStyle = '#05080d';
    c.fillRect(0, 0, W, H);
    c.font = font(H * 0.42, 600);
    c.textBaseline = 'middle';
    let x = 12;
    for (const q of [...info.quotes, ...info.quotes]) {
      c.fillStyle = '#d6dde6';
      c.fillText(q.t, x, H / 2);
      x += c.measureText(q.t).width + 10;
      c.fillStyle = q.up ? '#3ccf7d' : '#ff6b5b';
      c.fillText(q.ch, x, H / 2);
      x += c.measureText(q.ch).width + 30;
      if (x > W) break;
    }
    return;
  }
  // Menüleiste
  c.fillStyle = '#111c2c';
  c.fillRect(0, 0, W, H * 0.07);
  c.fillStyle = '#9fb0c4';
  c.font = font(H * 0.04, 600);
  c.textBaseline = 'middle';
  c.fillText(info.firm, W * 0.02, H * 0.035);
  c.textAlign = 'right';
  c.fillText(info.clock, W * 0.98, H * 0.035);
  c.textAlign = 'left';

  if (kind === 'quotes') {
    c.font = font(H * 0.05, 600);
    c.fillStyle = '#d6dde6';
    c.fillText('Kurse', W * 0.05, H * 0.14);
    info.quotes.slice(0, 8).forEach((q, i) => {
      const y = H * (0.24 + i * 0.09);
      c.font = font(H * 0.045, 500);
      c.fillStyle = '#c4cfdb';
      c.fillText(q.t, W * 0.05, y);
      c.textAlign = 'right';
      c.fillStyle = q.up ? '#3ccf7d' : '#ff6b5b';
      c.fillText(q.ch, W * 0.95, y);
      c.textAlign = 'left';
    });
    return;
  }

  // Hauptbildschirm: Kapital, Kurve, Schlagzeilen
  c.fillStyle = '#8ea0b5';
  c.font = font(H * 0.035, 500);
  c.fillText('Kapital', W * 0.04, H * 0.13);
  c.fillStyle = '#eef3f8';
  c.font = font(H * 0.08, 700);
  c.fillText(info.capital, W * 0.04, H * 0.21);
  c.fillStyle = info.up ? '#3ccf7d' : '#ff6b5b';
  c.font = font(H * 0.045, 600);
  c.fillText(info.change, W * 0.04, H * 0.29);

  const s = info.series;
  const x0 = W * 0.04;
  const x1 = W * 0.62;
  const y0 = H * 0.36;
  const y1 = H * 0.9;
  c.strokeStyle = 'rgba(255,255,255,0.08)';
  c.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = y0 + ((y1 - y0) * i) / 4;
    c.beginPath();
    c.moveTo(x0, y);
    c.lineTo(x1, y);
    c.stroke();
  }
  if (s.length > 1) {
    const lo = Math.min(...s);
    const hi = Math.max(...s);
    const up = s[s.length - 1] >= s[0];
    const px = (i: number) => x0 + ((x1 - x0) * i) / (s.length - 1);
    const py = (v: number) => y1 - ((v - lo) / (hi - lo || 1)) * (y1 - y0);
    c.beginPath();
    s.forEach((v, i) => (i ? c.lineTo(px(i), py(v)) : c.moveTo(px(i), py(v))));
    c.strokeStyle = up ? '#3ccf7d' : '#ff6b5b';
    c.lineWidth = H * 0.008;
    c.stroke();
    c.lineTo(x1, y1);
    c.lineTo(x0, y1);
    c.closePath();
    c.fillStyle = up ? 'rgba(60,207,125,0.12)' : 'rgba(255,107,91,0.12)';
    c.fill();
  }
  c.fillStyle = '#8ea0b5';
  c.font = font(H * 0.035, 500);
  c.fillText(info.chartTitle, x0, H * 0.95);

  // rechte Spalte
  c.fillStyle = '#152236';
  c.fillRect(W * 0.66, H * 0.1, W * 0.31, H * 0.85);
  c.fillStyle = '#9fb0c4';
  c.font = font(H * 0.035, 600);
  c.fillText('Meldungen', W * 0.68, H * 0.15);
  c.font = font(H * 0.03, 400);
  c.fillStyle = '#c4cfdb';
  let y = H * 0.22;
  for (const line of info.headlines.slice(0, 5)) {
    const words = line.split(' ');
    let cur = '';
    let rows = 0;
    for (const w of words) {
      const t = cur ? `${cur} ${w}` : w;
      if (c.measureText(t).width > W * 0.27 && cur) {
        c.fillText(cur, W * 0.68, y);
        y += H * 0.04;
        cur = w;
        rows++;
        if (rows >= 2) break;
      } else cur = t;
    }
    if (rows < 2) {
      c.fillText(cur, W * 0.68, y);
      y += H * 0.04;
    }
    y += H * 0.03;
    if (y > H * 0.9) break;
  }
}

// ---------- Die Szene ----------

export class OfficeScene {
  private renderer: THREE.WebGLRenderer;
  // Zwei Durchgänge: erst Himmel und Stadt mit weitem Tiefenbereich, dann der Raum. So flimmert nichts in der Ferne.
  private scene = new THREE.Scene();
  private outside = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.04, 40);
  private farCam = new THREE.PerspectiveCamera(FOV, 16 / 9, 5, 6000);
  private room = new THREE.Group();
  private city: THREE.InstancedMesh;
  private ground: THREE.Mesh;
  private river: THREE.Mesh;
  private sky: THREE.Mesh;
  private hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1);
  private sun = new THREE.DirectionalLight(0xffffff, 1);
  private screens: { mesh: THREE.Mesh; kind: ScreenKind; tex: THREE.CanvasTexture }[] = [];
  private main: THREE.Mesh | null = null;
  private cfg: OfficeConfig | null = null;
  private info: ScreenInfo | null = null;
  private pos = SEAT.clone();
  private look = LOOK.clone();
  private mouse = new THREE.Vector2();
  private tween: { from: [THREE.Vector3, THREE.Vector3]; to: [THREE.Vector3, THREE.Vector3]; t0: number; ms: number; done?: () => void } | null = null;
  private raf = 0;
  private ray = new THREE.Raycaster();
  private disposables: { dispose: () => void }[] = [];
  /** Dauer der letzten Bilder in Millisekunden, für die Leistungsprüfung */
  frameTimes: number[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(5000, 32, 16),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uSun: { value: new THREE.Color() } },
      }),
    );
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.city = buildCity();
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.MeshBasicMaterial({ color: 0x3a3f46 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.river = new THREE.Mesh(new THREE.PlaneGeometry(8000, 200), new THREE.MeshBasicMaterial({ color: 0x4a6278 }));
    this.river.rotation.x = -Math.PI / 2;
    this.river.position.z = -1360;
    this.outside.fog = new THREE.Fog(0xcfd8e0, 60, 2600);
    this.outside.add(this.sky, this.city, this.ground, this.river);
    this.scene.add(this.hemi, this.sun, this.room);
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.disposables.push(this.sky.geometry, this.sky.material as THREE.Material, this.city.geometry, this.city.material as THREE.Material, this.ground.geometry, this.ground.material as THREE.Material, this.river.geometry, this.river.material as THREE.Material);
    this.place();
  }

  /** Aufbau des Raums nach Einrichtung, Gerät und Etage */
  configure(cfg: OfficeConfig) {
    const same = this.cfg && this.cfg.device === cfg.device && this.cfg.style === cfg.style && this.cfg.decor.join() === cfg.decor.join();
    this.cfg = cfg;
    const groundY = -cfg.floor * FLOOR_HEIGHT;
    this.city.position.y = groundY;
    this.ground.position.y = groundY - 0.05;
    this.river.position.y = groundY;
    (this.city.material as THREE.ShaderMaterial).uniforms.uGroundY.value = groundY;
    if (!same) this.buildRoom(cfg);
    this.invalidate();
  }

  /** Tageszeit: Stunde (dezimal) und Tag im Jahr */
  setTime(hour: number, doy: number) {
    const season = Math.cos((2 * Math.PI * (doy - 172)) / 365);
    const sunrise = 6.0 - 1.2 * season;
    const sunset = 18.6 + 1.9 * season;
    const maxElev = 0.78 + 0.4 * season;
    const p = (hour - sunrise) / (sunset - sunrise);
    const elev = Math.sin(Math.PI * Math.min(1.1, Math.max(-0.1, p))) * maxElev;
    const az = -1.2 + 2.4 * p;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(elev), Math.sin(elev), -Math.cos(az) * Math.cos(elev) * 0.8).normalize();
    const day = smooth(-0.08, 0.3, elev);
    const golden = (1 - smooth(0.08, 0.45, elev)) * smooth(-0.1, 0.02, elev);
    const night = 1 - smooth(-0.05, 0.22, elev);

    const mix = (a: number, b: number, t: number) => col(a).lerp(col(b), t);
    const top = mix(0x0c1730, 0x3f7fc4, day).lerp(col(0x5a6aa0), golden * 0.4);
    const horizon = mix(0x26375a, 0xcfe0ee, day).lerp(col(0xf0a96e), golden * 0.85);
    const sunC = mix(0x1a2238, 0xfff4e2, day).lerp(col(0xff9a55), golden * 0.8).multiplyScalar(0.4 + 1.2 * day);
    const ambient = mix(0x141a28, 0x8a94a3, day).lerp(col(0x9a7a70), golden * 0.3);

    const su = (this.sky.material as THREE.ShaderMaterial).uniforms;
    su.uTop.value.copy(top);
    su.uHorizon.value.copy(horizon);
    su.uSunDir.value.copy(dir);
    su.uSun.value.copy(sunC).multiplyScalar(elev > -0.05 ? 1 : 0);
    const cu = (this.city.material as THREE.ShaderMaterial).uniforms;
    cu.uSunDir.value.copy(dir);
    cu.uSun.value.copy(sunC);
    cu.uAmbient.value.copy(ambient);
    cu.uFog.value.copy(horizon);
    cu.uGlass.value.copy(horizon).lerp(top, 0.4);
    cu.uNight.value = night;
    (this.outside.fog as THREE.Fog).color.copy(horizon);
    (this.ground.material as THREE.MeshBasicMaterial).color.copy(col(0x3a3f46).multiply(ambient.clone().addScalar(0.3)));
    (this.river.material as THREE.MeshBasicMaterial).color.copy(top).lerp(horizon, 0.5).multiplyScalar(0.7);

    this.hemi.color.copy(horizon).lerp(col(0xffffff), 0.3);
    this.hemi.groundColor.copy(col(0x3a3530));
    this.hemi.intensity = 0.55 + 0.9 * day;
    this.sun.color.copy(sunC).multiplyScalar(1 / Math.max(0.4, 0.4 + 1.2 * day));
    this.sun.intensity = 0.3 + 1.6 * day;
    this.sun.position.copy(dir).multiplyScalar(20);
    this.invalidate();
  }

  setScreen(info: ScreenInfo) {
    this.info = info;
    for (const s of this.screens) {
      drawScreen((s.tex.image as HTMLCanvasElement).getContext('2d')!, s.kind, info);
      s.tex.needsUpdate = true;
    }
    this.invalidate();
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    for (const c of [this.camera, this.farCam]) {
      c.aspect = w / h;
      c.updateProjectionMatrix();
    }
    this.invalidate();
  }

  /** Maus in normierten Koordinaten (-1 bis 1). Gibt zurück, ob sie über einem Bildschirm steht. */
  pointer(x: number, y: number): boolean {
    this.mouse.set(x, y);
    if (!this.tween) this.invalidate();
    return this.hitScreen(x, y);
  }

  hitScreen(x: number, y: number): boolean {
    this.ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
    return this.ray.intersectObjects(this.screens.map((s) => s.mesh), false).length > 0;
  }

  /** Kamera fährt auf den Hauptbildschirm zu */
  zoomIn(done: () => void) {
    const t = this.screenPose();
    this.startTween(t, 750, done);
  }

  /** Kamera fährt vom Bildschirm zurück auf den Stuhl */
  zoomOut() {
    const t = this.screenPose();
    this.pos.copy(t[0]);
    this.look.copy(t[1]);
    this.startTween([SEAT.clone(), LOOK.clone()], 900);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.clearRoom();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
  }

  // ---------- intern ----------

  private startTween(to: [THREE.Vector3, THREE.Vector3], ms: number, done?: () => void) {
    this.tween = { from: [this.pos.clone(), this.currentLook()], to, t0: performance.now(), ms, done };
    this.mouse.set(0, 0);
    this.invalidate();
  }

  private currentLook(): THREE.Vector3 {
    return this.look.clone().add(new THREE.Vector3(this.mouse.x * 1.6, this.mouse.y * 0.8, 0));
  }

  private screenPose(): [THREE.Vector3, THREE.Vector3] {
    const m = this.main!;
    m.updateWorldMatrix(true, false);
    const center = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld);
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(m.matrixWorld);
    const g = m.geometry as THREE.PlaneGeometry;
    const s = new THREE.Vector3().setFromMatrixScale(m.matrixWorld);
    const w = g.parameters.width * s.x;
    const h = g.parameters.height * s.y;
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const dist = Math.max(h / 2 / tan, w / 2 / (tan * this.camera.aspect)) * 0.97;
    return [center.clone().addScaledVector(normal, dist), center];
  }

  private invalidate() {
    if (!this.raf) this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private frame(now: number) {
    this.raf = 0;
    const start = performance.now();
    if (this.tween) {
      const k = Math.min(1, (now - this.tween.t0) / this.tween.ms);
      const e = ease(k);
      this.pos.lerpVectors(this.tween.from[0], this.tween.to[0], e);
      this.look.lerpVectors(this.tween.from[1], this.tween.to[1], e);
      this.place(true);
      this.draw();
      if (k >= 1) {
        const done = this.tween.done;
        this.tween = null;
        if (done) done();
      } else this.invalidate();
    } else {
      this.place();
      this.draw();
    }
    this.frameTimes.push(performance.now() - start);
    if (this.frameTimes.length > 240) this.frameTimes.shift();
  }

  /** Draw-Calls und Dreiecke des letzten Bildes */
  stats() {
    const i = this.renderer.info.render;
    return { calls: i.calls, triangles: i.triangles };
  }

  private draw() {
    this.renderer.info.reset();
    this.farCam.position.copy(this.camera.position);
    this.farCam.quaternion.copy(this.camera.quaternion);
    this.renderer.clear();
    this.renderer.render(this.outside, this.farCam);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.camera);
  }

  private place(fixed = false) {
    this.camera.position.copy(this.pos);
    this.camera.lookAt(fixed ? this.look : this.currentLook());
  }

  private clearRoom() {
    this.room.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((x) => {
          (x as THREE.MeshStandardMaterial).map?.dispose();
          x.dispose();
        });
      }
    });
    this.room.clear();
    this.screens = [];
    this.main = null;
  }

  private buildRoom(cfg: OfficeConfig) {
    this.clearRoom();
    const R = this.room;
    const klass = cfg.style === 'klassisch';
    const std = (color: number, rough = 0.7, metal = 0, map?: THREE.Texture) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...(map ? { map } : {}) });
    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = R) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      b.position.set(x, y, z);
      parent.add(b);
      return b;
    };
    const cyl = (rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 24) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
      c.position.set(x, y, z);
      R.add(c);
      return c;
    };

    // Boden, Decke, Wände
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), klass ? std(0xffffff, 0.55, 0, parquet()) : std(0xffffff, 0.8, 0, stone()));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0.5);
    R.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), std(klass ? 0xe9e1d0 : 0xf4f4f2, 0.95));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, 3.2, 0.5);
    R.add(ceil);
    const wall = std(klass ? 0x2f4a3a : 0xecebe8, 0.9);
    box(0.1, 3.2, 7, wall, -3.55, 1.6, 0.5);
    box(0.1, 3.2, 7, wall, 3.55, 1.6, 0.5);
    box(7.2, 3.2, 0.1, wall, 0, 1.6, 4.05);

    // Fensterfront
    const frame = klass ? std(0x4a2e1c, 0.6) : std(0x2b2f34, 0.4, 0.6);
    const sill = klass ? 0.7 : 0.06;
    box(7.2, sill, 0.25, klass ? std(0x5a3a24, 0.6) : frame, 0, sill / 2, -3.05);
    box(7.2, 0.25, 0.25, frame, 0, 3.08, -3.05);
    const step = klass ? 1.17 : 1.4;
    for (let x = -3.5; x <= 3.51; x += step) box(klass ? 0.1 : 0.05, 3.2, 0.12, frame, x, 1.6, -3.05);
    if (klass) {
      box(7.2, 0.06, 0.1, frame, 0, 2.3, -3.05);
      const curtain = std(0x6b1f24, 0.95);
      box(0.6, 3.0, 0.12, curtain, -3.15, 1.55, -2.85);
      box(0.6, 3.0, 0.12, curtain, 3.15, 1.55, -2.85);
      // Holzvertäfelung
      const wood = std(0x4a2e1c, 0.6);
      box(0.04, 1.0, 7, wood, -3.48, 0.5, 0.5);
      box(0.04, 1.0, 7, wood, 3.48, 0.5, 0.5);
    }

    // Licht im Raum
    const lamp = new THREE.PointLight(klass ? 0xffd9a0 : 0xffffff, klass ? 3.5 : 2.5, 8, 1.5);
    lamp.position.set(0, 2.9, 0.4);
    R.add(lamp);
    if (!klass) {
      const panel = new THREE.MeshBasicMaterial({ color: 0xffffff });
      box(1.2, 0.02, 0.3, panel, -1.2, 3.18, 0.5);
      box(1.2, 0.02, 0.3, panel, 1.2, 3.18, 0.5);
    }

    // Schreibtisch
    const top = 0.74;
    // Die Lampe weicht dem breiten Handelsplatz aus.
    const lx = cfg.device === 'station' ? -1.0 : -0.75;
    const lz = cfg.device === 'station' ? -0.62 : -0.42;
    if (klass) {
      const wood = std(0x5b2f1c, 0.45);
      box(2.0, 0.06, 0.95, wood, 0, top - 0.03, -0.15);
      box(1.5, 0.005, 0.6, std(0x1f4a35, 0.8), 0, top + 0.003, -0.05);
      box(0.5, top - 0.06, 0.85, wood, -0.72, (top - 0.06) / 2, -0.15);
      box(0.5, top - 0.06, 0.85, wood, 0.72, (top - 0.06) / 2, -0.15);
      const brass = std(0xb08d57, 0.3, 0.9);
      for (const y of [0.18, 0.4, 0.6]) {
        cyl(0.012, 0.012, 0.08, brass, -0.72, y, 0.29).rotation.z = Math.PI / 2;
        cyl(0.012, 0.012, 0.08, brass, 0.72, y, 0.29).rotation.z = Math.PI / 2;
      }
      // Bankerlampe mit grünem Schirm
      cyl(0.07, 0.08, 0.03, brass, lx, top + 0.015, lz);
      cyl(0.01, 0.01, 0.3, brass, lx, top + 0.17, lz);
      const shade = cyl(0.05, 0.05, 0.24, new THREE.MeshStandardMaterial({ color: 0x1d6b3c, roughness: 0.3, emissive: 0x0a2a14 }), lx, top + 0.34, lz + 0.03);
      shade.rotation.z = Math.PI / 2;
      shade.scale.set(1, 1, 0.75);
      box(0.2, 0.004, 0.05, new THREE.MeshBasicMaterial({ color: 0xffe4b0 }), lx, top + 0.3, lz + 0.03);
      const bulb = new THREE.PointLight(0xffd39a, 0.8, 1.6, 2);
      bulb.position.set(lx, top + 0.26, lz + 0.05);
      R.add(bulb);
    } else {
      const white = std(0xf3f3f1, 0.35);
      box(1.9, 0.035, 0.85, white, 0, top - 0.018, -0.15);
      const chrome = std(0xc9ccd0, 0.25, 0.9);
      box(0.04, top - 0.035, 0.8, chrome, -0.88, (top - 0.035) / 2, -0.15);
      box(0.04, top - 0.035, 0.8, chrome, 0.88, (top - 0.035) / 2, -0.15);
      // Leuchte mit Arm
      cyl(0.06, 0.07, 0.02, chrome, lx, top + 0.01, lz);
      const arm = box(0.015, 0.45, 0.015, chrome, lx, top + 0.23, lz);
      arm.rotation.z = -0.25;
      box(0.22, 0.015, 0.05, new THREE.MeshBasicMaterial({ color: 0xfff8ea }), lx + 0.1, top + 0.45, lz);
    }
    // Tasse, Telefon, Block
    const mug = cyl(0.04, 0.035, 0.1, std(klass ? 0xf2efe8 : 0x0b5d63, 0.4), 0.62, top + 0.05, 0.05);
    mug.rotation.y = 0.4;
    box(0.08, 0.01, 0.16, std(0x14181d, 0.3, 0.3), 0.45, top + 0.005, 0.12).rotation.y = -0.3;
    box(0.21, 0.008, 0.29, std(0xf6f1df, 0.9), -0.42, top + 0.004, 0.08).rotation.y = 0.15;

    // Gerät
    this.buildDevice(cfg.device, top, std, box);

    // Möbel je nach Stil
    if (klass) {
      const wood = std(0x4a2a18, 0.6);
      const shelf = new THREE.Group();
      shelf.position.set(3.25, 0, 1.2);
      R.add(shelf);
      box(0.4, 2.6, 2.6, wood, 0, 1.3, 0, shelf).scale.x = 0.05 / 0.4;
      for (let y = 0.05; y < 2.6; y += 0.5) box(0.38, 0.04, 2.6, wood, -0.05, y, 0, shelf);
      const books = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std(0xffffff, 0.8), 160);
      const r = rng(3);
      const m = new THREE.Matrix4();
      const bc = [0x6b1f24, 0x1f3a5f, 0x2f4a2a, 0x7a5a2a, 0x3a2a4a, 0x8a7a5a];
      let i = 0;
      for (let y = 0.07; y < 2.5 && i < 160; y += 0.5) {
        for (let z = -1.25; z < 1.2 && i < 160; ) {
          const w = 0.03 + r() * 0.04;
          const h = 0.28 + r() * 0.12;
          m.makeScale(0.26, h, w);
          m.setPosition(-0.1, y + h / 2, z + w / 2);
          books.setMatrixAt(i, m);
          books.setColorAt(i, col(bc[Math.floor(r() * bc.length)]));
          i++;
          z += w + 0.004 + (r() < 0.06 ? 0.15 : 0);
        }
      }
      books.count = i;
      shelf.add(books);
    } else {
      box(0.45, 0.55, 2.2, std(0xf3f3f1, 0.4), 3.25, 0.275, 1.3);
      const sculpt = new THREE.Mesh(new THREE.TorusKnotGeometry(0.1, 0.03, 80, 10), std(0x0b5d63, 0.25, 0.7));
      sculpt.position.set(3.25, 0.7, 1.6);
      R.add(sculpt);
    }

    // Dekoration
    if (cfg.decor.includes('pflanze')) {
      cyl(0.22, 0.17, 0.45, std(klass ? 0x6b4a32 : 0xe8e6e1, 0.6), 2.6, 0.225, -2.3);
      const leaf = std(0x2f6b35, 0.7);
      const r = rng(5);
      for (let k = 0; k < 14; k++) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 6), leaf);
        const a = r() * Math.PI * 2;
        const rad = 0.05 + r() * 0.35;
        l.position.set(2.6 + Math.cos(a) * rad, 0.6 + r() * 1.0, -2.3 + Math.sin(a) * rad);
        l.scale.set(1, 0.18, 0.6);
        l.rotation.set(r() - 0.5, a, r() * 0.8 - 0.4);
        R.add(l);
      }
    }
    if (cfg.decor.includes('globus')) {
      const wood = std(0x5a3520, 0.5);
      cyl(0.04, 0.2, 0.55, wood, -2.5, 0.275, -2.1);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 16), std(0xc9a66b, 0.5));
      globe.position.set(-2.5, 0.88, -2.1);
      R.add(globe);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.012, 8, 48), std(0xb08d57, 0.3, 0.9));
      ring.position.copy(globe.position);
      ring.rotation.y = Math.PI / 2;
      ring.rotation.x = 0.4;
      R.add(ring);
    }
    if (cfg.decor.includes('gemaelde')) {
      box(0.05, 1.22, 1.72, std(klass ? 0xb08d57 : 0x14181d, 0.4, klass ? 0.8 : 0), -3.47, 1.75, 0.3);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), std(0xffffff, 0.9, 0, painting()));
      art.rotation.y = Math.PI / 2;
      art.position.set(-3.44, 1.75, 0.3);
      R.add(art);
    }
    if (this.info) this.setScreen(this.info);
  }

  private buildDevice(
    d: Device,
    top: number,
    std: (c: number, r?: number, m?: number) => THREE.MeshStandardMaterial,
    box: (w: number, h: number, dd: number, mat: THREE.Material, x: number, y: number, z: number, p?: THREE.Object3D) => THREE.Mesh,
  ) {
    const R = this.room;
    const alu = std(0xb9bcc0, 0.35, 0.8);
    const dark = std(0x1b1d20, 0.5, 0.3);
    const screen = (w: number, h: number, kind: ScreenKind, parent: THREE.Object3D, z = 0.006) => {
      const cv = document.createElement('canvas');
      cv.width = 1024;
      cv.height = Math.round((1024 * h) / w);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      mesh.position.z = z;
      parent.add(mesh);
      drawScreen(cv.getContext('2d')!, kind, this.info);
      tex.needsUpdate = true;
      this.screens.push({ mesh, kind, tex });
      return mesh;
    };
    const monitor = (w: number, h: number, x: number, y: number, z: number, ry: number, kind: ScreenKind, stand = true) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = ry;
      R.add(g);
      box(w + 0.03, h + 0.03, 0.025, dark, 0, 0, -0.01, g);
      const s = screen(w, h, kind, g, 0.004);
      if (stand) {
        box(0.05, y - top, 0.03, alu, 0, -(y - top) / 2, -0.05, g);
        box(0.24, 0.012, 0.18, alu, 0, -(y - top) + 0.006, -0.06, g);
      }
      return s;
    };

    if (d === 'laptop') {
      const g = new THREE.Group();
      g.position.set(0, top, -0.15);
      R.add(g);
      box(0.34, 0.012, 0.23, alu, 0, 0.006, 0, g);
      box(0.3, 0.002, 0.11, dark, 0, 0.013, -0.03, g);
      const lid = new THREE.Group();
      lid.position.set(0, 0.012, -0.115);
      lid.rotation.x = -0.28;
      g.add(lid);
      box(0.34, 0.225, 0.008, alu, 0, 0.1125, -0.004, lid);
      const inner = new THREE.Group();
      inner.position.set(0, 0.1125, 0.001);
      lid.add(inner);
      this.main = screen(0.31, 0.194, 'main', inner, 0.0005);
    } else if (d === 'studio') {
      this.main = monitor(0.72, 0.42, 0, top + 0.34, -0.38, 0, 'main');
      box(0.42, 0.012, 0.13, alu, 0, top + 0.006, 0.02);
      box(0.08, 0.01, 0.12, alu, 0.32, top + 0.005, 0.04);
    } else {
      this.main = monitor(0.6, 0.35, 0, top + 0.3, -0.42, 0, 'main');
      monitor(0.6, 0.35, -0.6, top + 0.3, -0.3, 0.42, 'quotes');
      monitor(0.6, 0.35, 0.6, top + 0.3, -0.3, -0.42, 'quotes');
      // Kursleiste darüber
      for (const [x, ry, z] of [[-0.6, 0.42, -0.32], [0, 0, -0.44], [0.6, -0.42, -0.32]] as const) {
        monitor(0.6, 0.1, x, top + 0.58, z, ry, 'ticker', false);
      }
      box(1.9, 0.04, 0.05, dark, 0, top + 0.5, -0.47);
      box(0.46, 0.012, 0.14, dark, 0, top + 0.006, 0.02);
      box(0.08, 0.01, 0.12, dark, 0.34, top + 0.005, 0.04);
    }
  }
}
