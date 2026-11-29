/**
 * The composed view of Elliott Bay shared by the print media: Rainier, the
 * hills, the city and the Needle, the water, the near shore and its firs, and
 * the figures that move through it. Everything is in a virtual print 1600 wide
 * by VH tall; each medium decides how to cut and ink these shapes.
 */

export type Pt = [number, number];

export interface FigureColors {
  dash: string;
  hull: string;
  deck: string;
  trim: string;
  ferryWin: string;
  glow: string;
  key: string;
}

export const TAU = Math.PI * 2;
export const VH = 490;
export const HORIZON = 318;
export const MTN_BASE = 306;
export const LEFT = -1000;
export const RIGHT = 2600;


/* ------------------------------------------------------------------ noise */

export function h1(i: number, seed: number): number {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul((seed | 0) + 0x9e37, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

export function n1(x: number, seed = 0): number {
  const i = Math.floor(x);
  let f = x - i;
  f = f * f * (3 - 2 * f);
  return h1(i, seed) * (1 - f) + h1(i + 1, seed) * f;
}

export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------------------------------------------- shapes */

export function poly(pts: Pt[], close = true): Path2D {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  if (close) p.closePath();
  return p;
}

/** A smooth curve through the midpoints, like a knife following a drawn line. */
export function curve(pts: Pt[], close = true): Path2D {
  const p = new Path2D();
  const n = pts.length;
  if (close) {
    p.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      p.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    p.closePath();
  } else {
    p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < n - 1; i++) {
      p.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    }
    p.lineTo(pts[n - 1][0], pts[n - 1][1]);
  }
  return p;
}

export function rainierH(x: number): number {
  const u = (x - 1110) / 340;
  const a = Math.abs(u);
  if (a >= 1) return 0;
  let h = 186 * Math.pow(1 - Math.pow(a, 1.75), 1.5);
  h += 5 * Math.exp(-(((u + 0.18) / 0.06) ** 2)); // Liberty Cap
  h += 12 * Math.exp(-(((u - 0.45) / 0.04) ** 2)); // Little Tahoma
  h += (n1(x * 0.07, 1) - 0.5) * 3 * Math.min(1, h / 60);
  return h;
}

export const mtnTop = (x: number) => MTN_BASE - rainierH(x);

export const CLEAVERS: Array<[number, number, number]> = [
  // x, half width, height of the rock spur pushing up into the snow
  [896, 26, 22], [968, 14, 40], [1022, 30, 26], [1088, 10, 18],
  [1176, 18, 44], [1262, 34, 30], [1334, 16, 20],
];

export function snowDepth(x: number): number {
  const h = rainierH(x);
  if (h < 30) return 0;
  // The snowline climbs on the outer shoulders and drops into the glacier valleys.
  let d = (h - 30) * (0.6 + 0.22 * n1(x * 0.016, 2));
  for (const [cx, hw, ch] of CLEAVERS) {
    const outward = Math.sign(cx - 1112) * (x - cx) > 0;
    const a = 1 - Math.abs(x - cx) / (outward ? hw * 2.2 : hw);
    if (a > 0) d -= ch * Math.pow(a, outward ? 1.6 : 0.6) * Math.min(1, h / 110);
  }
  d += (n1(x * 0.4, 3) - 0.5) * 5 + (n1(x * 1.3, 4) - 0.5) * 2.5;
  return Math.max(0, Math.min(d, h - 5));
}

/** The shadow side of the mountain, east of a terminator curving down from the summit. */
export function terminatorX(y: number): number {
  return 1124 + ((y - 120) / 186) * 168 + 7 * Math.sin(y * 0.09) + 4 * Math.sin(y * 0.23);
}

export const farHillY = (x: number) => 296 - 15 * n1(x * 0.007, 11) - 6 * n1(x * 0.03, 12);
export const nearHillY = (x: number) => 309 - 9 * n1(x * 0.011, 13) - 4 * n1(x * 0.045, 14);
export const shoreBandY = (x: number) => 313.5 - 2.5 * n1(x * 0.06, 15);
export const shoreY = (x: number) => 446 + 4 * Math.sin(x * 0.008 + 1) + 3 * (n1(x * 0.03, 16) - 0.5);

export function band(top: (x: number) => number, bottom: number, step = 8): Path2D {
  const pts: Pt[] = [];
  for (let x = LEFT; x <= RIGHT; x += step) pts.push([x, top(x)]);
  pts.push([RIGHT, bottom], [LEFT, bottom]);
  return poly(pts);
}

export function topLine(top: (x: number) => number, x0: number, x1: number, step = 8): Path2D {
  const pts: Pt[] = [];
  for (let x = x0; x <= x1; x += step) pts.push([x, top(x)]);
  return curve(pts, false);
}

export interface Fir {
  body: Path2D;
  lit: Path2D;
}

/** A Douglas fir as a printmaker carves it: one solid mass with a ragged,
 *  drooping edge that bulges where branches clump, and a few lit edges. */
export function fir(x: number, base: number, top: number, hw: number, seed: number): Fir {
  const r = rng(seed);
  const height = base - top;
  const lit = new Path2D();
  const edge = (side: number, nseed: number): Pt[] => {
    const pts: Pt[] = [];
    let y = top + height * 0.02;
    while (y < base) {
      const t = (y - top) / height;
      const clump = 0.7 + 0.6 * n1(t * 7, nseed);
      const env = hw * Math.pow(Math.min(1, t * 1.05), 0.8) * clump;
      const step = Math.max(2.5, height * 0.022 * (0.6 + 0.9 * r()));
      const droop = step * (1.3 + 0.9 * r());
      pts.push([x + side * env * (0.5 + 0.3 * r()), y]);
      pts.push([x + side * env * (0.9 + 0.15 * r()), y + droop]);
      if (side < 0 && t > 0.08 && r() < 0.22) {
        lit.moveTo(x - env * 0.35, y + droop * 0.1);
        lit.quadraticCurveTo(x - env * 0.65, y + droop * 0.1, x - env * 0.92, y + droop * 0.9);
      }
      y += step;
    }
    pts.push([x + side * 2.5, base + 30]);
    return pts;
  };
  const right = edge(1, seed * 3 + 1);
  const left = edge(-1, seed * 3 + 2);
  return { body: poly([[x, top - 7], ...right, ...left.reverse()]), lit };
}

export const BUILDINGS: Array<[number, number, number, string]> = [
  // x, width, top, profile
  [520, 16, 278, 'flat'],
  [536, 22, 262, 'flat'],
  [558, 14, 284, 'flat'],
  [572, 20, 248, 'slant'],
  [592, 26, 234, 'flat'],
  [618, 18, 212, 'crown'],
  [636, 30, 188, 'step'],
  [666, 22, 226, 'flat'],
  [688, 18, 242, 'spire'],
  [706, 26, 220, 'flat'],
  [732, 16, 256, 'flat'],
  [748, 24, 238, 'slant'],
  [772, 18, 266, 'flat'],
  [790, 28, 276, 'flat'],
  [818, 20, 288, 'flat'],
  [838, 24, 296, 'flat'],
];

export function buildingPath(x: number, w: number, top: number, kind: string): Path2D {
  const b = HORIZON + 1;
  switch (kind) {
    case 'step':
      return poly([
        [x, b],
        [x, top + 10],
        [x + w * 0.2, top + 10],
        [x + w * 0.2, top + 4],
        [x + w * 0.35, top],
        [x + w * 0.65, top],
        [x + w * 0.8, top + 4],
        [x + w * 0.8, top + 10],
        [x + w, top + 10],
        [x + w, b],
      ]);
    case 'crown': {
      const p = new Path2D();
      p.moveTo(x, b);
      p.lineTo(x, top + 6);
      p.quadraticCurveTo(x + w / 2, top - 6, x + w, top + 6);
      p.lineTo(x + w, b);
      p.closePath();
      return p;
    }
    case 'slant':
      return poly([
        [x, b],
        [x, top + 8],
        [x + w, top],
        [x + w, b],
      ]);
    case 'spire':
      return poly([
        [x, b],
        [x, top],
        [x + w * 0.5, top - 14],
        [x + w, top],
        [x + w, b],
      ]);
    default:
      return poly([
        [x, b],
        [x, top],
        [x + w, top],
        [x + w, b],
      ]);
  }
}

export const NEEDLE_X = 470;
export const NEEDLE: Pt[] = [
  [-10, 319],
  [-3, 262],
  [-5, 228],
  [-12, 226],
  [-22, 219],
  [-17, 214],
  [-8, 211],
  [-4, 206],
  [-0.8, 206],
  [-0.4, 178],
  [0.4, 178],
  [0.8, 206],
  [4, 206],
  [8, 211],
  [17, 214],
  [22, 219],
  [12, 226],
  [5, 228],
  [3, 262],
  [10, 319],
];

export const CLOUDS: Array<[number, number, number, number]> = [
  // center x, y, length, thickness
  [180, 150, 520, 24],
  [880, 46, 900, 10],
  [520, 96, 360, 7],
  [1560, 132, 460, 18],
  [-420, 70, 700, 8],
  [2050, 60, 640, 8],
  [1180, 84, 300, 4],
];


export function cloudPath(i: number): Path2D {
  const [cx, cy, len, th] = CLOUDS[i];
  const top: Pt[] = [];
  const bot: Pt[] = [];
  const N = 28;
  for (let j = 0; j <= N; j++) {
    const t = j / N;
    const x = cx - len / 2 + t * len;
    const env = Math.pow(Math.sin(Math.PI * t), 0.55);
    const lumps = th > 12 ? 0.35 + 0.85 * Math.pow(n1(t * 11 + i * 3, 20 + i), 1.5) : 0.6 + 0.5 * n1(t * 6, 20 + i);
    top.push([x, cy - th * env * lumps]);
    bot.push([x, cy + th * 0.35 * Math.pow(Math.sin(Math.PI * t), 0.4) + (n1(t * 5, 40 + i) - 0.5) * 2]);
  }
  return curve([...top, ...bot.reverse()]);
}

export function drawFerry(g: CanvasRenderingContext2D, x: number, y: number, P: FigureColors, isLight: boolean) {
  // Wake trailing east, behind the boat as it heads for Bainbridge.
  g.strokeStyle = P.dash;
  g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    g.globalAlpha = 0.5 - i * 0.12;
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(x + 26, y - 0.5 + i * 1.2);
    g.lineTo(x + 60 + i * 26, y + (i - 1) * 3.2);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.fillStyle = P.hull;
  g.beginPath();
  g.moveTo(x - 27, y - 4);
  g.lineTo(x + 27, y - 4);
  g.lineTo(x + 23, y + 1);
  g.lineTo(x - 23, y + 1);
  g.closePath();
  g.fill();
  g.fillStyle = P.trim;
  g.fillRect(x - 25, y - 6, 50, 2);
  g.fillStyle = P.deck;
  g.fillRect(x - 21, y - 12, 42, 6);
  g.fillRect(x - 12, y - 17, 24, 5);
  g.fillStyle = P.trim;
  g.fillRect(x - 1.8, y - 22, 3.6, 5);
  g.fillStyle = P.ferryWin;
  for (let wx = -18; wx <= 16; wx += 4.2) g.fillRect(x + wx, y - 10.6, 2.2, 2);
  if (!isLight) {
    g.fillStyle = `rgba(${P.glow}, 0.35)`;
    g.fillRect(x - 20, y + 2, 40, 1.6);
    g.fillRect(x - 13, y + 5, 26, 1.4);
  }
  g.strokeStyle = P.key;
  g.lineWidth = 0.8;
  g.strokeRect(x - 21, y - 12, 42, 6);
}

export function drawRunner(g: CanvasRenderingContext2D, x: number, y: number, phase: number, P: FigureColors, isLight: boolean) {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const bob = Math.abs(c) * 0.6;
  y -= bob;
  g.strokeStyle = P.key;
  g.fillStyle = P.key;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 2.3;
  g.beginPath();
  g.moveTo(x + 1.4, y - 10);
  g.lineTo(x, y - 5.4);
  g.stroke();
  g.beginPath();
  g.arc(x + 2, y - 12.6, 1.9, 0, TAU);
  g.fill();
  g.lineWidth = 1.3;
  for (const d of [1, -1]) {
    const k = s * d;
    g.beginPath();
    g.moveTo(x, y - 5.4);
    g.lineTo(x + 2.4 * k + 0.6, y - 2.6 + Math.max(0, -k) * 0.8);
    g.lineTo(x + 3.6 * k - (k < 0 ? 1.6 : 0), y + (k < 0 ? -1.2 : 0));
    g.stroke();
    g.beginPath();
    g.moveTo(x + 1.2, y - 9.2);
    g.lineTo(x + 1.2 - 2.2 * k, y - 7);
    g.lineTo(x + 2.4 - 2 * k, y - 8.6);
    g.stroke();
  }
  if (!isLight) {
    g.fillStyle = '#ffe2a8';
    g.fillRect(x + 3.4, y - 13.4, 1.3, 1.1);
  }
}

