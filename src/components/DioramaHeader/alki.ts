/**
 * "Alki" — two runners on the Alki Trail, with downtown, the Needle, and
 * Rainier across Elliott Bay. Dusk in dark mode, an early-morning run club
 * outing in light mode.
 *
 * Pixel art painted into a small buffer: every material is a short ramp of
 * dusty colours and the steps between them are dithered. The buffer is scaled
 * up with hard edges, then lit with a soft glow, a warm vignette, and grain.
 *
 * The camera runs with the runners, so they stay put and the world moves:
 * every ground point is placed with a perspective scale f(y), which makes the
 * path, wall, lamps and water slide past at the speed their depth implies, and
 * each foot stays planted on the ground it lands on.
 */

const W = 576;
const H = 180;
const HZ = 88; // horizon and far waterline
const FEET = 152; // ground row where the perspective scale is 1
const CX = 276; // camera centre, between the runners
const V = 44; // ground speed at f = 1, in buffer pixels per second
const TAU = Math.PI * 2;

const fy = (y: number) => (y - HZ) / (FEET - HZ);

/* ----------------------------------------------------------------- colour */

const pk = (r: number, g: number, b: number) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const C = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return pk((n >> 16) & 255, (n >> 8) & 255, n & 255);
};
const R = (a: string[]) => a.map(C);
function mixc(a: number, b: number, f: number): number {
  const fi = Math.max(0, Math.min(256, (f * 256 + 0.5) | 0));
  const gi = 256 - fi;
  const r = ((a & 255) * gi + (b & 255) * fi) >> 8;
  const g = (((a >>> 8) & 255) * gi + ((b >>> 8) & 255) * fi) >> 8;
  const bl = (((a >>> 16) & 255) * gi + ((b >>> 16) & 255) * fi) >> 8;
  return pk(r, g, bl);
}

/* ------------------------------------------------------------------ noise */

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let xf = x - xi;
  let yf = y - yi;
  xf = xf * xf * (3 - 2 * xf);
  yf = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return (a + (b - a) * xf) * (1 - yf) + (c + (d - c) * xf) * yf;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const thr = (x: number, y: number) => BAYER[((y & 3) << 2) | (x & 3)] * 0.75 + hash2(x, y) * 0.25;

/* ---------------------------------------------------------------- palette */

interface Kit {
  skin: number;
  skinShade: number;
  top: number;
  topShade: number;
  bottom: number;
  shoe: number;
  hair: number;
  hat: number;
  hatShade: number;
}

interface Pal {
  dusk: boolean;
  sky: number[];
  skyIdx: (x: number, y: number) => number;
  cloud: [number, number];
  orb: [number, number, number, number];
  snow: number[];
  rock: number[];
  hills: number;
  land: number[];
  city: [number, number];
  win: number;
  winRate: number;
  ring: number;
  crane: number;
  shore: number;
  sea: number[];
  glint: number;
  glintWarm: number;
  wallCap: number;
  wall: number[];
  path: number[];
  stripe: number;
  curb: number;
  verge: number[];
  pole: number;
  globe: number;
  shadow: number;
  ferry: [number, number, number, number];
  a: Kit;
  b: Kit;
  vignette: string;
  vigAmt: number;
  lift: string;
  grain: number;
  glow: [number, number];
}

const DUSK: Pal = {
  dusk: true,
  // Top of the sky down to the pink band of the Belt of Venus.
  sky: R(['#33354f', '#3d3e5b', '#494866', '#565270', '#665c7a', '#7a6683', '#93728b', '#ad8193', '#c4909a', '#d4a0a2']),
  // Above the band the sky brightens toward pink; below it the earth's shadow turns it blue again.
  skyIdx: (_x, y) => (y < 60 ? (y / 60) * 9 : 9 - ((y - 60) / 28) * 5.4),
  cloud: [C('#8a7290'), C('#cf9ba0')],
  orb: [92, 26, 3.4, C('#eadccb')],
  snow: R(['#7e7393', '#97849e', '#b192a4', '#c8a1aa', '#dab1b2', '#e8c4bd']),
  rock: R(['#4d4866', '#5a5372', '#685e7c']),
  hills: C('#4c4966'),
  land: R(['#2f2e44', '#37354d']),
  city: [C('#2c2b41'), C('#37354d')],
  win: C('#f1cd96'),
  winRate: 0.42,
  ring: C('#f0d3a6'),
  crane: C('#7b5466'),
  shore: C('#28273b'),
  sea: R(['#2f3049', '#383954', '#43435f', '#514d6a', '#625978', '#776785', '#8e7590']),
  glint: C('#a78aa0'),
  glintWarm: C('#e8bf91'),
  wallCap: C('#7d7184'),
  wall: R(['#3b3850', '#45415a', '#4f4a63']),
  path: R(['#3f3b51', '#48435a', '#524c64', '#5d566e', '#696079', '#776c84']),
  stripe: C('#9b8b98'),
  curb: C('#8a7d8d'),
  verge: R(['#232331', '#2c2c3c', '#363648', '#454357', '#5a5469']),
  pole: C('#25243a'),
  globe: C('#ffe3ad'),
  shadow: C('#36324a'),
  ferry: [C('#232235'), C('#d7c6bb'), C('#3e5f5c'), C('#ffd99b')],
  a: {
    skin: C('#b47c67'),
    skinShade: C('#8a5c52'),
    top: C('#b8665c'),
    topShade: C('#8d4b4d'),
    bottom: C('#262739'),
    shoe: C('#e6d7c6'),
    hair: C('#231f2b'),
    hat: C('#3c4463'),
    hatShade: C('#2b3049'),
  },
  b: {
    skin: C('#d2a28b'),
    skinShade: C('#a47a6e'),
    top: C('#9fae9f'),
    topShade: C('#77857c'),
    bottom: C('#2e2d40'),
    shoe: C('#d8c8b5'),
    hair: C('#3a2a2c'),
    hat: C('#3a2a2c'),
    hatShade: C('#2a1f22'),
  },
  vignette: '#8a7c98',
  vigAmt: 0.5,
  lift: '#0f0c15',
  grain: 0.07,
  glow: [0.55, 0.32],
};

const MORNING: Pal = {
  dusk: false,
  // Overcast blue at the top, warming to the haze where the sun comes up over the Cascades.
  sky: R(['#7b8ca3', '#8798ad', '#96a5b7', '#a7b3c0', '#bac1c7', '#cdcdca', '#ddd5cb', '#eadcc9', '#f2e3cd', '#f8ebd6']),
  skyIdx: (x, y) => (y / HZ) * 7 + 2.6 * Math.exp(-(((x - 376) / 92) ** 2 + ((y - 82) / 40) ** 2)),
  cloud: [C('#9fa9b6'), C('#efe2d0')],
  orb: [376, 80, 6.5, C('#fcf1dc')],
  snow: R(['#8e9db2', '#a3b0c2', '#b8c3d0', '#cdd5dd', '#e0e5e8', '#f1f2ef']),
  rock: R(['#7c899c', '#8794a6', '#95a1b1']),
  hills: C('#93a0b0'),
  land: R(['#61707c', '#6c7a85']),
  city: [C('#5d6a79'), C('#6c7887')],
  win: C('#d4dbe0'),
  winRate: 0.1,
  ring: C('#c7cfd4'),
  crane: C('#a97b72'),
  shore: C('#56636f'),
  sea: R(['#53677b', '#5f7387', '#6d8093', '#7d8f9f', '#90a0ad', '#a6b3bb', '#c0c8c9']),
  glint: C('#dfe2dc'),
  glintWarm: C('#fbf0da'),
  wallCap: C('#c4bcb3'),
  wall: R(['#86827f', '#928d89', '#9e9892']),
  path: R(['#958d88', '#a19893', '#ada49d', '#b9afa7', '#c4bab1', '#cfc5bb']),
  stripe: C('#e8e1d3'),
  curb: C('#ddd3c6'),
  verge: R(['#3e4b43', '#4b5a4d', '#5b6a58', '#6f7a63', '#8c8f75']),
  pole: C('#4a4b52'),
  globe: C('#ece9e0'),
  shadow: C('#8c837f'),
  ferry: [C('#3c4549'), C('#f6f3ea'), C('#2f6a57'), C('#6f8190')],
  a: {
    skin: C('#b98169'),
    skinShade: C('#93644f'),
    top: C('#c06e60'),
    topShade: C('#9a5650'),
    bottom: C('#2f3242'),
    shoe: C('#f1e8dc'),
    hair: C('#2b2630'),
    hat: C('#465070'),
    hatShade: C('#343b55'),
  },
  b: {
    skin: C('#d8aa91'),
    skinShade: C('#b08573'),
    top: C('#a9b9a7'),
    topShade: C('#829282'),
    bottom: C('#3a3a4e'),
    shoe: C('#e6dccd'),
    hair: C('#4a3434'),
    hat: C('#4a3434'),
    hatShade: C('#352526'),
  },
  vignette: '#c4b6a8',
  vigAmt: 0.42,
  lift: '#0e0c0b',
  grain: 0.06,
  glow: [0.4, 0.22],
};

/* ----------------------------------------------------------------- buffer */

const lo = typeof document !== 'undefined' ? document.createElement('canvas') : null;
let lctx: CanvasRenderingContext2D;
let img: ImageData;
let buf: Uint32Array;
let gl: Uint8Array;
let glc: HTMLCanvasElement;
let gctx: CanvasRenderingContext2D;
let gimg: ImageData;
let gbuf: Uint32Array;
const blurs: HTMLCanvasElement[] = [];
const grains: HTMLCanvasElement[] = [];

function init() {
  if (buf) return;
  lo!.width = W;
  lo!.height = H;
  lctx = lo!.getContext('2d')!;
  img = lctx.createImageData(W, H);
  buf = new Uint32Array(img.data.buffer);
  gl = new Uint8Array(W * H);
  glc = document.createElement('canvas');
  glc.width = W;
  glc.height = H;
  gctx = glc.getContext('2d')!;
  gimg = gctx.createImageData(W, H);
  gbuf = new Uint32Array(gimg.data.buffer);
  for (let i = 0; i < 2; i++) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    blurs.push(c);
  }
  let s = 13;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let k = 0; k < 6; k++) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d')!;
    const d = g.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = (rnd() * 255) | 0;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    grains.push(c);
  }
}

function put(x: number, y: number, c: number, g = 0) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = y * W + x;
  buf[i] = c;
  gl[i] = g;
}
function dith(x: number, y: number, v: number, ramp: number[]): number {
  const n = ramp.length - 1;
  v = clamp(v, 0, n);
  const i = Math.floor(v);
  return i < n && v - i > thr(x, y) ? ramp[i + 1] : ramp[i];
}
function line(x0: number, y0: number, x1: number, y1: number, c: number, g = 0) {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (let n = 0; n < 2000; n++) {
    put(x0, y0, c, g);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) {
      e += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      e += dx;
      y0 += sy;
    }
  }
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: number, g = 0) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) put(x, y, c, g);
    }
  }
}
function polygon(pts: Array<[number, number]>, c: number) {
  const ys = pts.map((p) => p[1]);
  const y0 = Math.ceil(Math.min(...ys));
  const y1 = Math.floor(Math.max(...ys));
  for (let y = y0; y <= y1; y++) {
    const hits: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) hits.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    }
    hits.sort((p, q) => p - q);
    for (let i = 0; i + 1 < hits.length; i += 2) for (let x = Math.ceil(hits[i]); x <= Math.floor(hits[i + 1]); x++) put(x, y, c);
  }
}
function limb(a: [number, number], b: [number, number], r: number, c: number) {
  const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    ellipse(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r, r, c);
  }
}

/* ------------------------------------------------------------------ scene */

const rainierH = (x: number) => {
  const u = (x - 452) / 132;
  const a = Math.abs(u);
  if (a >= 1) return 0;
  // Broad and heavy, with concave flanks rising to a rounded summit.
  let h = 50 * Math.pow(1 - Math.pow(a, 1.4), 2.2);
  h += 5 * Math.exp(-(((u - 0.34) / 0.05) ** 2)); // Little Tahoma
  h += (noise2(x * 0.12, 3) - 0.5) * 2.2 * Math.min(1, h / 20);
  return h;
};

// Downtown, west to east as seen from Alki: x, width, top.
const TOWERS: Array<[number, number, number]> = [
  [188, 7, 76], [195, 8, 71], [203, 7, 66], [210, 9, 60], [219, 6, 63], [225, 10, 54],
  [235, 8, 47], [243, 7, 56], [250, 6, 61], [256, 9, 55], [265, 7, 64], [272, 8, 69],
  [280, 6, 74], [286, 10, 77], [296, 9, 81],
];
const NEEDLE_X = 168;

interface Scene {
  base: Uint32Array;
  baseGl: Uint8Array;
  lights: Array<[number, number]>;
}
const scenes = new Map<boolean, Scene>();

function paintScene(P: Pal): Scene {
  buf.fill(0);
  gl.fill(0);

  // Sky, with long thin cloud banks dithered into it.
  for (let y = 0; y <= HZ; y++) {
    for (let x = 0; x < W; x++) {
      const v = P.skyIdx(x, y) + (noise2(x * 0.03, y * 0.06) - 0.5) * 0.6;
      let c = dith(x, y, v, P.sky);
      const cl = noise2(x * 0.011 + 4, y * 0.12) * noise2(x * 0.045, y * 0.07 + 2);
      if (cl > 0.34 && y > 14 && y < 66) c = mixc(c, y > 42 ? P.cloud[1] : P.cloud[0], clamp((cl - 0.34) * 2.6) * 0.8);
      put(x, y, c);
    }
  }
  const [ox, oy, orr, oc] = P.orb;
  ellipse(ox, oy, orr, orr, oc, 1);

  // Rainier, softened by the miles of air in front of it.
  for (let x = 330; x < 575; x++) {
    const h = rainierH(x);
    if (h <= 0) continue;
    const top = HZ - h;
    const snowTo = top + Math.max(0, (h - 9) * (0.72 + 0.2 * noise2(x * 0.06, 9)) - 6 * Math.pow(noise2(x * 0.22, 4), 3));
    for (let y = Math.ceil(top); y <= HZ; y++) {
      const side = (x - 452) / 132;
      const lit = P.dusk ? 3.6 - 1.7 * clamp(side * 1.6) : 3.2 - 1.6 * clamp(side * 1.2 + 0.25) + 0.9 * clamp(-side);
      // Glaciers and ridges run down and away from the summit.
      const streak = (noise2((x + (y - top) * 0.7 * Math.sign(side)) * 0.28, y * 0.2) - 0.5) * 1.1;
      let c =
        y < snowTo
          ? dith(x, y, lit - ((y - top) / h) * 0.9 + streak, P.snow)
          : dith(x, y, 1 + streak * 0.6 - (y - snowTo) * 0.05, P.rock);
      c = mixc(c, dith(x, y, P.skyIdx(x, y), P.sky), 0.22);
      put(x, y, c);
    }
  }

  // Cascade foothills behind the bay, and Queen Anne and Magnolia to the north.
  for (let x = 0; x < W; x++) {
    const ridge = 83 - 4 * noise2(x * 0.02, 1) - 2.5 * noise2(x * 0.08, 2);
    for (let y = Math.round(ridge); y <= HZ; y++) put(x, y, mixc(P.hills, dith(x, y, P.skyIdx(x, y), P.sky), 0.35));
    if (x < 205) {
      const qa = 84 - 9 * Math.exp(-(((x - 128) / 42) ** 2)) - 3 * Math.exp(-(((x - 44) / 30) ** 2)) - noise2(x * 0.15, 5) * 1.5;
      for (let y = Math.round(qa); y <= HZ; y++) put(x, y, dith(x, y, (y - qa) * 0.2, P.land));
      if (P.dusk && hash2(x, 41) > 0.84) put(x, qa + 2 + ((hash2(x, 7) * 4) | 0), P.win, 1);
    }
  }

  // Downtown, the Needle in front of Queen Anne, and the port cranes to the south.
  const lights: Scene['lights'] = [];
  for (const [bx, bw, top] of TOWERS) {
    for (let x = bx; x < bx + bw; x++) for (let y = top; y <= HZ; y++) put(x, y, x === (P.dusk ? bx : bx + bw - 1) ? P.city[1] : P.city[0]);
    if (bw >= 9) put(bx + (bw >> 1), top - 1, P.city[0]);
    for (let y = top + 3; y < HZ - 1; y += 3) {
      for (let x = bx + 1; x < bx + bw - 1; x += 2) {
        if (hash2(x * 3.1, y * 1.7) < P.winRate) {
          put(x, y, P.win, P.dusk ? 1 : 0);
          if (P.dusk && y > 72) lights.push([x, y]);
        }
      }
    }
  }
  const nx = NEEDLE_X;
  polygon([[nx - 3, HZ], [nx - 1, 58], [nx + 1, 58], [nx + 3, HZ]], P.city[0]);
  polygon([[nx - 8, 55], [nx + 8, 55], [nx + 5, 58], [nx - 5, 58]], P.city[0]);
  line(nx - 4, 53, nx + 4, 53, P.city[0]);
  line(nx - 5, 54, nx + 5, 54, P.city[0]);
  line(nx, 40, nx, 52, P.city[0]);
  for (let x = nx - 7; x <= nx + 7; x++) if ((x & 1) === 0) put(x, 56, P.ring, P.dusk ? 1 : 0);
  for (const cx of [318, 333, 346]) {
    line(cx - 3, HZ, cx, 72, P.crane);
    line(cx + 3, HZ, cx, 72, P.crane);
    line(cx - 9, 71, cx + 5, 71, P.crane);
    line(cx - 9, 71, cx - 2, 66, P.crane);
    line(cx, 66, cx, 71, P.crane);
  }
  line(0, HZ, W, HZ, P.shore);

  // The bay. Animated glints and reflections go on top each frame.
  for (let y = HZ + 1; y < 112; y++) {
    for (let x = 0; x < W; x++) {
      const v = 5.6 - ((y - HZ) / 23) * 4.4 + (noise2(x * 0.04, y * 0.5) - 0.5) * 1.4;
      put(x, y, dith(x, y, v, P.sea));
    }
  }

  // The seawall the path runs along.
  for (let x = 0; x < W; x++) {
    put(x, 112, P.wallCap);
    for (let y = 113; y <= 118; y++) put(x, y, dith(x, y, 2 - (y - 113) * 0.35 + (hash2(x, y) - 0.5), P.wall));
  }

  return { base: buf.slice(), baseGl: gl.slice(), lights };
}

/* ---------------------------------------------------------------- runners */

interface Runner {
  x: number;
  ground: number;
  period: number;
  phase: number;
  thigh: number;
  shin: number;
  torso: number;
  kit: 'a' | 'b';
}

const RUNNERS: Runner[] = [
  { x: 262, ground: 146, period: 0.68, phase: 0.31, thigh: 10, shin: 10.5, torso: 13, kit: 'b' },
  { x: 292, ground: 154, period: 0.64, phase: 0, thigh: 11, shin: 11.5, torso: 14, kit: 'a' },
];
const STANCE = 0.36;

/** Foot position relative to the hip's x and the ground, for leg phase p. */
function foot(p: number, d: number): [number, number] {
  if (p < STANCE) return [d / 2 - (d * p) / STANCE, 0];
  const q = (p - STANCE) / (1 - STANCE);
  // Toe-off, heel kicks up behind, knee drives through, foot reaches and lands.
  const keys: Array<[number, number, number]> = [
    [0, -d / 2, 0],
    [0.28, -d / 2 - 3, 7],
    [0.58, 2, 8],
    [0.84, d / 2 + 3, 2.5],
    [1, d / 2, 0],
  ];
  for (let i = 0; i < keys.length - 1; i++) {
    const [q0, x0, y0] = keys[i];
    const [q1, x1, y1] = keys[i + 1];
    if (q <= q1) {
      let t = (q - q0) / (q1 - q0);
      t = t * t * (3 - 2 * t);
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    }
  }
  return [d / 2, 0];
}

/** Two-bone IK with the knee pointing forward. */
function knee(h: [number, number], f: [number, number], a: number, b: number): [[number, number], [number, number]] {
  let dx = f[0] - h[0];
  let dy = f[1] - h[1];
  let d = Math.hypot(dx, dy);
  const max = a + b - 0.05;
  if (d > max) {
    dx *= max / d;
    dy *= max / d;
    d = max;
    f = [h[0] + dx, h[1] + dy];
  }
  const along = (a * a - b * b + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, a * a - along * along));
  const px = h[0] + (dx * along) / d;
  const py = h[1] + (dy * along) / d;
  const k1: [number, number] = [px - (dy * off) / d, py + (dx * off) / d];
  const k2: [number, number] = [px + (dy * off) / d, py - (dx * off) / d];
  return [k1[0] > k2[0] ? k1 : k2, f];
}

function drawRunner(r: Runner, t: number, P: Pal) {
  const K = P[r.kit];
  const p = (((t / r.period + r.phase) % 1) + 1) % 1;
  const d = V * fy(r.ground) * r.period * STANCE;
  const legLen = r.thigh + r.shin;
  const bob = Math.cos(TAU * 2 * (p - STANCE / 2));
  const hip: [number, number] = [r.x, r.ground - legLen + 1.6 + bob * 0.9];
  const lean = 0.17;
  const sh: [number, number] = [hip[0] + r.torso * Math.sin(lean), hip[1] - r.torso * Math.cos(lean)];
  const n: [number, number] = [Math.cos(lean), Math.sin(lean)];

  // Soft shadow on the path.
  for (let x = -6; x <= 7; x++) {
    for (let y = 0; y <= 1; y++) if (Math.abs(x) < 6 - y * 2 || hash2(x, y) > 0.5) put(r.x + x, r.ground + 1 + y, P.shadow);
  }

  const leg = (lp: number, near: boolean) => {
    const [fx, fyUp] = foot(lp, d);
    const [kn, ft] = knee(hip, [hip[0] + fx, r.ground - fyUp], r.thigh, r.shin);
    const skin = near ? K.skin : K.skinShade;
    limb(hip, kn, 2.1, r.kit === 'b' ? K.bottom : skin);
    limb(kn, ft, 1.6, r.kit === 'b' ? (near ? K.bottom : K.bottom) : skin);
    if (r.kit === 'b') limb([kn[0] + (ft[0] - kn[0]) * 0.6, kn[1] + (ft[1] - kn[1]) * 0.6], ft, 1.3, skin);
    // Shoe, flat on the ground in stance, toe down in the air.
    const toeDrop = lp < STANCE ? 0 : 1;
    line(ft[0] - 1, ft[1] + 0.5, ft[0] + 3, ft[1] + 0.5 + toeDrop, near ? K.shoe : mixc(K.shoe, P.shadow, 0.35));
    line(ft[0] - 1, ft[1] - 0.5, ft[0] + 1, ft[1] - 0.5, near ? K.shoe : mixc(K.shoe, P.shadow, 0.35));
    // Shorts over the top of the thigh.
    if (r.kit === 'a') limb(hip, [hip[0] + (kn[0] - hip[0]) * 0.45, hip[1] + (kn[1] - hip[1]) * 0.45], 2.6, K.bottom);
  };
  const arm = (ap: number, near: boolean) => {
    const th = -0.75 * Math.cos(TAU * ap);
    const s0: [number, number] = [sh[0] - 0.5, sh[1] + 1.5];
    const el: [number, number] = [s0[0] + 7.5 * Math.sin(th), s0[1] + 7.5 * Math.cos(th)];
    const th2 = th + 1.75;
    const hd: [number, number] = [el[0] + 6.5 * Math.sin(th2), el[1] + 6.5 * Math.cos(th2)];
    const skin = near ? K.skin : K.skinShade;
    limb(s0, el, 1.4, skin);
    limb(el, hd, 1.2, skin);
    if (r.kit === 'a') limb(s0, [s0[0] + (el[0] - s0[0]) * 0.4, s0[1] + (el[1] - s0[1]) * 0.4], 1.9, near ? K.top : K.topShade);
  };

  leg((p + 0.5) % 1, false);
  arm(p, false);

  // Torso: shirt with a shaded back edge.
  polygon(
    [
      [hip[0] - 2.8 * n[0], hip[1] - 2.8 * n[1] - 1],
      [sh[0] - 3.2 * n[0], sh[1] - 3.2 * n[1] + 1],
      [sh[0] + 3.0 * n[0], sh[1] + 3.0 * n[1] + 1],
      [hip[0] + 2.6 * n[0], hip[1] + 2.6 * n[1] - 1],
    ],
    K.top
  );
  line(hip[0] - 2.8, hip[1] - 2, sh[0] - 3.1, sh[1] + 1.5, K.topShade);
  limb([hip[0] - 0.5, hip[1]], [hip[0] + 0.5, hip[1]], 2.9, K.bottom);

  leg(p, true);

  // Head, neck, and hair or cap.
  const hd: [number, number] = [sh[0] + 2.2, sh[1] - 5.2];
  limb([sh[0] + 0.5, sh[1] + 0.5], [hd[0] - 0.4, hd[1] + 2], 1.2, K.skin);
  ellipse(hd[0], hd[1], 3.1, 3.5, K.skin);
  if (r.kit === 'a') {
    ellipse(hd[0] - 0.4, hd[1] - 1.7, 3.3, 2.1, K.hat);
    line(hd[0] + 1, hd[1] - 1.3, hd[0] + 4.5, hd[1] - 0.6, K.hatShade);
    put(hd[0] - 2.5, hd[1] + 1.4, K.hair);
  } else {
    ellipse(hd[0] - 0.7, hd[1] - 1.3, 3.3, 2.6, K.hair);
    // Ponytail, bouncing a beat behind the stride.
    const sway = Math.cos(TAU * 2 * (p - STANCE / 2) - 1.3);
    limb([hd[0] - 3, hd[1] - 1.8], [hd[0] - 5.8, hd[1] + 0.5 + sway * 1.4], 1.1, K.hair);
    put(hd[0] - 6.4, hd[1] + 1.8 + sway * 1.6, K.hair);
  }
  put(hd[0] + 1.8, hd[1] - 0.2, P.a.hair);
  put(hd[0] + 3.1, hd[1] + 0.8, K.skinShade);

  arm((p + 0.5) % 1, true);

  // A clip light on the back blinks at dusk.
  if (P.dusk && r.kit === 'b' && (t * 1.6) % 1 < 0.14) put(sh[0] - 3.4, sh[1] + 4, C('#ff8470'), 1);
}

/* ------------------------------------------------------------- animation */

function frame(t: number, P: Pal, S: Scene) {
  buf.set(S.base);
  gl.set(S.baseGl);
  const cam = V * t;
  const worldX = (x: number, f: number) => cam + (x - CX) / f;
  const screenX = (wx: number, f: number) => CX + (wx - cam) * f;

  // Gulls crossing high over the bay.
  for (let i = 0; i < 2; i++) {
    const gx = 620 - ((t * (11 + i * 3) + i * 380) % 760);
    const gy = 34 + i * 9 + Math.sin(t * 0.7 + i) * 3;
    const flap = Math.sin(t * 7 + i * 2) > 0 ? 1 : 0;
    const c = P.dusk ? C('#2c2a3e') : C('#57606e');
    line(gx - 3, gy - flap, gx - 1, gy, c);
    line(gx - 1, gy, gx + 1, gy, c);
    line(gx + 1, gy, gx + 3, gy - flap, c);
  }
  if (P.dusk && Math.sin(t * 3.2) > 0.6) put(NEEDLE_X, 40, C('#ff8a70'), 1);

  // Water: glints sit in the world, so the near water slides past faster than the far.
  for (let y = HZ + 1; y < 112; y++) {
    const f = fy(y);
    const near = (y - HZ) / 23;
    for (let x = 0; x < W; x++) {
      const wx = worldX(x, f);
      const wave = Math.sin(wx * 0.22 + y * 1.9 + t * 1.6) * Math.sin(wx * 0.031 - t * 0.4 + y);
      const lightPath = Math.abs(x - P.orb[0]) < 3 + (y - HZ) * (P.dusk ? 0.6 : 1.4);
      if (wave > (lightPath ? 0.45 : 0.9 - near * 0.08) && hash2(Math.floor(wx / 5), y) > (lightPath ? 0.3 : 0.62)) {
        put(x, y, lightPath ? P.glintWarm : P.glint, lightPath && y < 100 ? 1 : 0);
      }
    }
  }
  // City lights trembling in the water at dusk.
  if (P.dusk) {
    for (const [lx, ly] of S.lights) {
      for (let k = 0; k < 7; k++) {
        const y = HZ + 2 + k * 2 + ((HZ - ly) & 1);
        if (Math.sin(t * 2.4 + lx * 1.7 + k * 1.9) > 0.15) put(lx + Math.round(Math.sin(t * 1.3 + k + lx) * 0.8), y, P.glintWarm, k < 3 ? 1 : 0);
      }
    }
  }

  // The Bainbridge ferry, heading out.
  {
    const fxp = 640 - ((t * 7 + 300) % 820);
    const y = 98;
    const [hull, deck, trim, win] = P.ferry;
    line(fxp - 9, y + 2, fxp + 9, y + 2, hull);
    line(fxp - 8, y + 3, fxp + 8, y + 3, hull);
    line(fxp - 8, y + 1, fxp + 8, y + 1, trim);
    for (let x = -7; x <= 7; x++) put(fxp + x, y, deck);
    for (let x = -5; x <= 5; x++) put(fxp + x, y - 1, deck);
    for (let x = -6; x <= 6; x += 2) put(fxp + x, y, win, P.dusk ? 1 : 0);
    put(fxp, y - 2, trim);
    put(fxp, y - 3, trim);
    for (let k = 1; k < 9; k++) if (hash2(k, Math.floor(t * 4)) > 0.3) put(fxp + 9 + k * 2, y + 3 + (k & 1), P.glint);
  }

  // Joints in the seawall.
  {
    const f = fy(115);
    const k0 = Math.floor(worldX(0, f) / 26);
    const k1 = Math.ceil(worldX(W, f) / 26);
    for (let k = k0; k <= k1; k++) line(screenX(k * 26, f), 113, screenX(k * 26, f), 118, P.wall[0]);
  }

  // Lampposts along the wall.
  const lamps: number[] = [];
  {
    const f = fy(118);
    const k0 = Math.floor(worldX(-20, f) / 190);
    const k1 = Math.ceil(worldX(W + 20, f) / 190);
    for (let k = k0; k <= k1; k++) {
      const x = Math.round(screenX(k * 190 + 60, f));
      lamps.push(x);
      line(x, 118, x, 70, P.pole);
      line(x - 1, 118, x + 1, 118, P.pole);
      line(x - 1, 117, x + 1, 117, P.pole);
      put(x + 1, 116, P.pole);
      line(x - 2, 69, x + 2, 69, P.pole);
      put(x, 68, P.pole);
      ellipse(x, 72, 1.6, 2.2, P.globe, P.dusk ? 1 : 0);
      line(x - 1, 75, x + 1, 75, P.pole);
    }
  }

  // The path: perspective texture, expansion joints, and the painted centre line.
  for (let y = 119; y <= 169; y++) {
    const f = fy(y);
    const depth = (y - 119) / 50;
    for (let x = 0; x < W; x++) {
      const wx = worldX(x, f);
      let v = 2.4 + depth * 1.2 + (noise2(wx * 0.09, y * 0.45) - 0.5) * 1.1 + (hash2(Math.floor(wx * 1.4), y) - 0.5) * 0.7;
      const jd = Math.abs(wx - Math.round(wx / 34) * 34) * f;
      if (jd < 0.5) v -= 1.4;
      if (P.dusk) for (const lx of lamps) v += 1.3 * Math.exp(-((x - lx) ** 2) / (500 + (y - 119) * 40) - ((y - 121) ** 2) / 220);
      let c = dith(x, y, v, P.path);
      if (y >= 158 && y <= 159 && ((wx / 22) % 1 + 1) % 1 < 0.55) c = P.stripe;
      if (y === 119) c = mixc(c, P.wall[0], 0.6);
      if (y === 169) c = P.curb;
      put(x, y, c);
    }
  }

  // The grass verge on the street side.
  for (let y = 170; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const wx = worldX(x, fy(y));
      put(x, y, dith(x, y, 1.6 - (y - 170) * 0.12 + (noise2(wx * 0.15, y * 0.5) - 0.5) * 1.4, P.verge));
    }
  }

  // Benches against the wall, between the lamps.
  {
    const f = fy(122);
    const k0 = Math.floor(worldX(-30, f) / 190);
    const k1 = Math.ceil(worldX(W + 30, f) / 190);
    for (let k = k0; k <= k1; k++) {
      const x = Math.round(screenX(k * 190 + 155, f));
      line(x - 9, 116, x + 9, 116, P.pole);
      line(x - 9, 118, x + 9, 118, P.pole);
      line(x - 10, 121, x + 10, 121, P.wallCap);
      line(x - 10, 122, x + 10, 122, P.pole);
      for (const lx of [x - 8, x + 8]) line(lx, 116, lx, 125, P.pole);
    }
  }

  for (const r of RUNNERS) drawRunner(r, t, P);

  // Grass blades in front, nearest of all, so fastest.
  const fv = fy(176);
  for (let i = 0; i < 150; i++) {
    const bx = hash2(i, 3) * 700;
    const sx = CX + ((((bx - cam) % 700) + 700) % 700 - 350) * fv;
    if (sx < -6 || sx > W + 6) continue;
    const by = 172 + hash2(i, 5) * 9;
    const h = 3 + hash2(i, 7) * (hash2(i, 9) > 0.85 ? 13 : 6);
    const lean = (hash2(i, 11) - 0.5) * 4 + Math.sin(t * 1.4 + i) * 0.8;
    line(sx, by, sx + lean * 0.4, by - h * 0.55, P.verge[2]);
    line(sx + lean * 0.4, by - h * 0.55, sx + lean, by - h, P.verge[3]);
  }
}

/* --------------------------------------------------------------- present */

let clockBase = 0;
let lastT = -1;

/** Draws one frame of the Alki header onto ctx (cw by ch device pixels). */
export function drawAlki(ctx: CanvasRenderingContext2D, cw: number, ch: number, tSec: number, isLight: boolean): void {
  init();
  // The host's clock wraps every minute; keep ours running so nothing jumps.
  if (tSec < lastT - 1) clockBase += lastT - tSec + 1 / 30;
  lastT = tSec;
  const t = clockBase + tSec;

  const P = isLight ? MORNING : DUSK;
  let S = scenes.get(isLight);
  if (!S) {
    S = paintScene(P);
    scenes.set(isLight, S);
  }
  frame(t, P, S);

  lctx.putImageData(img, 0, 0);
  for (let i = 0; i < gbuf.length; i++) gbuf[i] = gl[i] ? buf[i] : 0;
  gctx.putImageData(gimg, 0, 0);
  [2.5, 8].forEach((r, i) => {
    const b = blurs[i].getContext('2d')!;
    b.clearRect(0, 0, W, H);
    b.filter = `blur(${r}px)`;
    b.drawImage(glc, 0, 0);
    b.filter = 'none';
  });

  // Cover the canvas, keeping the runners in view on narrow screens.
  const k = Math.max(cw / W, ch / H);
  const dw = W * k;
  const dh = H * k;
  const dx = Math.min(0, Math.max(cw - dw, cw / 2 - CX * k));
  const dy = (ch - dh) * 0.5;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(lo!, dx, dy, dw, dh);
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = P.glow[0];
  ctx.drawImage(blurs[0], dx, dy, dw, dh);
  ctx.globalAlpha = P.glow[1];
  ctx.drawImage(blurs[1], dx, dy, dw, dh);

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'multiply';
  const vig = ctx.createRadialGradient(cw / 2, ch * 0.46, Math.max(cw, ch) * 0.3, cw / 2, ch / 2, Math.hypot(cw, ch) * 0.6);
  vig.addColorStop(0, '#ffffff');
  const vc = C(P.vignette);
  const vm = mixc(C('#ffffff'), vc, P.vigAmt);
  vig.addColorStop(1, `rgb(${vm & 255}, ${(vm >>> 8) & 255}, ${(vm >>> 16) & 255})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, cw, ch);

  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = P.lift;
  ctx.fillRect(0, 0, cw, ch);

  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = P.grain;
  const pat = ctx.createPattern(grains[Math.floor(t * 30) % 6], 'repeat')!;
  pat.setTransform(new DOMMatrix([2, 0, 0, 2, 0, 0]));
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, cw, ch);
  ctx.restore();
}
