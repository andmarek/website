/**
 * "Alki" — Elliott Bay from Alki Beach: downtown, the Needle and Rainier
 * across the water, driftwood on the sand and a heron in the shallows. Dusk
 * with a beach fire in dark mode, an overcast morning in light mode.
 *
 * Pixel art painted into a small buffer: every material is a short ramp of
 * dusty colours and the steps between them are dithered. The buffer is scaled
 * up with hard edges, then lit with a soft glow, a warm vignette, and grain.
 */

const W = 576;
const H = 180;
const HZ = 88; // horizon and far waterline
const FOCUS_X = 250; // kept in view when narrow screens crop the sides
const TAU = Math.PI * 2;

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
  foam: number;
  sand: number[];
  wet: number;
  wood: number[];
  grass: number[];
  bird: number;
  heron: [number, number];
  ferry: [number, number, number, number];
  fire: number[];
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
  foam: C('#b8a2b0'),
  sand: R(['#2c2a3b', '#353244', '#3f3a4d', '#4a4357', '#574d61', '#66596c']),
  wet: C('#3a3850'),
  wood: R(['#1f1d2b', '#2b2836', '#3a3442', '#504452', '#6d5a63']),
  grass: R(['#1e1f2b', '#2a2c38', '#3b3c49']),
  bird: C('#2c2a3e'),
  heron: [C('#262535'), C('#4c4860')],
  ferry: [C('#232235'), C('#d7c6bb'), C('#3e5f5c'), C('#ffd99b')],
  fire: R(['#fff1c8', '#ffd38a', '#f29a5e', '#c75b4b', '#7e3b45']),
  vignette: '#8a7c98',
  vigAmt: 0.5,
  lift: '#0f0c15',
  grain: 0.07,
  glow: [0.6, 0.36],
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
  foam: C('#eef0ea'),
  sand: R(['#8d8479', '#9a9084', '#a89d8f', '#b6aa9b', '#c3b7a7', '#cfc3b3']),
  wet: C('#8c8f92'),
  wood: R(['#5f554e', '#72665c', '#877a6d', '#9d8f80', '#b6a796']),
  grass: R(['#56604f', '#69735c', '#808a6c']),
  bird: C('#57606e'),
  heron: [C('#5a6470'), C('#8792a0')],
  ferry: [C('#3c4549'), C('#f6f3ea'), C('#2f6a57'), C('#6f8190')],
  fire: [],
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

/** Where the bay meets the beach, before the surf runs up. */
const shoreY = (x: number) => 133 + 2.6 * Math.sin(x * 0.011 + 0.4) + 1.4 * Math.sin(x * 0.037 + 2) + (noise2(x * 0.08, 7) - 0.5) * 1.2;
const FIRE: [number, number] = [214, 160];
const HERON: [number, number] = [452, 129];

/** A driftwood log, lit from above, from (x0, y0) to (x1, y1). */
function log(x0: number, y0: number, x1: number, y1: number, r: number, P: Pal) {
  const steps = Math.ceil(Math.abs(x1 - x0));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;
    const rr = r * (0.82 + 0.18 * Math.sin(t * Math.PI)) + (noise2(i * 0.3, r) - 0.5) * 0.6;
    for (let dy = -rr; dy <= rr; dy += 0.5) {
      const x = Math.round(cx);
      const y = Math.round(cy + dy);
      const v = 2.6 - ((dy + rr) / (2 * rr)) * 2.6 + (noise2(x * 0.5, y * 1.8) - 0.5) * 1.1;
      put(x, y, dith(x, y, v, P.wood));
    }
  }
  // Sawn end, with a lighter face.
  ellipse(x1, y1, Math.max(1, r * 0.45), r, P.wood[3]);
  put(x1, y1, P.wood[2]);
}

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
  for (let x = 320; x < W; x++) {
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

  // The bay, darkening toward the shallows as it reflects higher sky.
  for (let x = 0; x < W; x++) {
    const sy = shoreY(x);
    for (let y = HZ + 1; y < sy; y++) {
      const v = 5.6 - ((y - HZ) / (sy - HZ)) * 4.6 + (noise2(x * 0.04, y * 0.5) - 0.5) * 1.4;
      put(x, y, dith(x, y, v, P.sea));
    }
  }

  // Alki Beach: wet sand at the waterline, then dry sand with wind ripples.
  for (let x = 0; x < W; x++) {
    const sy = shoreY(x);
    for (let y = Math.ceil(sy); y < H; y++) {
      const d = y - sy;
      const ripple = Math.sin(y * 1.25 + noise2(x * 0.05, y * 0.1) * 5) * 0.35;
      let v = 1.4 + Math.min(d, 40) * 0.07 + ripple + (noise2(x * 0.11, y * 0.4) - 0.5) * 0.9;
      if (P.dusk) v += 2.2 * Math.exp(-(((x - FIRE[0]) / 52) ** 2) - (((y - FIRE[1]) / 15) ** 2));
      let c = dith(x, y, v, P.sand);
      if (d < 9) c = mixc(c, P.wet, (1 - d / 9) * 0.7);
      if (P.dusk) c = mixc(c, P.fire[2], 0.28 * Math.exp(-(((x - FIRE[0]) / 34) ** 2) - (((y - FIRE[1]) / 9) ** 2)));
      put(x, y, c);
    }
  }

  // Driftwood above the tide line, one log close enough to sit on.
  log(96, 151, 158, 148, 2.2, P);
  log(234, 163, 268, 161, 1.8, P);
  log(318, 172, 402, 166, 4.2, P);
  log(522, 149, 556, 151, 1.6, P);

  // The wrack line the last high tide left: kelp, eelgrass and shell.
  for (let x = 0; x < W; x++) {
    const y = shoreY(x) + 11 + (noise2(x * 0.05, 11) - 0.5) * 4;
    if (noise2(x * 0.2, 13) > 0.5 && hash2(x, 17) > 0.35) put(x, y, hash2(x, 19) > 0.85 ? P.sand[5] : P.wood[1]);
  }

  // The fire ring, waiting for flames at dusk.
  if (P.dusk) {
    const [fx, fy] = FIRE;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      put(fx + Math.cos(a) * 6, fy + 1 + Math.sin(a) * 2, i % 3 ? P.wood[1] : P.wood[2]);
    }
    line(fx - 4, fy + 1, fx + 3, fy - 1, P.wood[0]);
    line(fx - 3, fy - 1, fx + 4, fy + 1, P.wood[1]);
  }

  return { base: buf.slice(), baseGl: gl.slice(), lights };
}

/* ------------------------------------------------------------- animation */

function frame(t: number, P: Pal, S: Scene) {
  buf.set(S.base);
  gl.set(S.baseGl);

  // Gulls crossing high over the bay.
  for (let i = 0; i < 2; i++) {
    const gx = 620 - ((t * (11 + i * 3) + i * 380) % 760);
    const gy = 34 + i * 9 + Math.sin(t * 0.7 + i) * 3;
    const flap = Math.sin(t * 7 + i * 2) > 0 ? 1 : 0;
    line(gx - 3, gy - flap, gx - 1, gy, P.bird);
    line(gx - 1, gy, gx + 1, gy, P.bird);
    line(gx + 1, gy, gx + 3, gy - flap, P.bird);
  }
  if (P.dusk && Math.sin(t * 3.2) > 0.6) put(NEEDLE_X, 40, C('#ff8a70'), 1);

  // Water: a few glints drifting, gathered into a path under the moon or sun.
  for (let x = 0; x < W; x++) {
    const sy = shoreY(x);
    for (let y = HZ + 1; y < sy - 1; y++) {
      const near = (y - HZ) / 40;
      const lightPath = Math.abs(x - P.orb[0]) < 3 + (y - HZ) * (P.dusk ? 0.5 : 1.2);
      const wx = x + t * (1 + near * 3);
      const wave = Math.sin(wx * 0.22 + y * 1.9 + t * 1.6) * Math.sin(wx * 0.031 - t * 0.4 + y);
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
    const y = 99;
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

  // Surf washing up the beach and sliding back, with a thin line of foam at its edge.
  const wash = 0.5 - 0.5 * Math.cos((TAU * t) / 9);
  for (let x = 0; x < W; x++) {
    const sy = shoreY(x);
    const edge = sy + wash * (4 + 2 * noise2(x * 0.03, 3)) + (noise2(x * 0.09, t * 0.3) - 0.5) * 1.5;
    for (let y = Math.floor(sy) - 1; y <= edge; y++) {
      const shallow = mixc(P.sea[4], P.wet, (y - sy + 1) / 8);
      put(x, y, mixc(buf[y * W + x], shallow, 0.65));
    }
    if (hash2(x, Math.floor(t * 3)) > 0.25) put(x, edge, P.foam);
    const back = sy - 3 - wash * 2;
    if (noise2(x * 0.12, t * 0.5) > 0.55) put(x, back, mixc(P.foam, P.sea[3], 0.45));
  }

  // A great blue heron in the shallows, now and then stabbing at the water.
  {
    const [hx, hy] = HERON;
    const [dark, light] = P.heron;
    const c = ((t / 11) % 1 + 1) % 1;
    const dip = c > 0.62 && c < 0.82 ? Math.sin(((c - 0.62) / 0.2) * Math.PI) : 0;
    line(hx, hy, hx, hy - 9, dark);
    line(hx + 2, hy, hx + 2, hy - 9, dark);
    polygon([[hx - 4, hy - 14], [hx + 3, hy - 15], [hx + 9, hy - 10], [hx + 6, hy - 9], [hx - 1, hy - 9], [hx - 4, hy - 11]], dark);
    line(hx - 2, hy - 13, hx + 4, hy - 13, light);
    const base: [number, number] = [hx - 3, hy - 13];
    const mid: [number, number] = [hx - 1 - dip * 5, hy - 19 + dip * 3];
    const head: [number, number] = [hx - 5 - dip * 6, hy - 25 + dip * 17];
    for (const o of [0, 1]) {
      line(base[0] + o, base[1], mid[0] + o, mid[1], dark);
      line(mid[0] + o, mid[1], head[0] + o, head[1], dark);
    }
    ellipse(head[0], head[1], 1.6, 1.1, dark);
    line(head[0] + 1, head[1] - 1, head[0] + 4, head[1], dark);
    line(head[0] - 2, head[1], head[0] - 6, head[1] + 1 + dip * 2, P.dusk ? C('#8f7d6c') : C('#b39c62'));
    if (dip > 0.7) for (const dx of [-9, -3]) put(head[0] + dx, head[1] + 5, P.foam);
    if (Math.sin(t * 1.3) > 0) {
      put(hx - 1, hy + 1, P.glint);
      put(hx + 3, hy + 1, P.glint);
    }
  }

  // The beach fire: flames, sparks drifting up, and light on everything near it.
  if (P.dusk) {
    const [fx, fy] = FIRE;
    for (let dx = -3; dx <= 3; dx++) {
      const h = (4.2 - Math.abs(dx)) * 2.1 * (0.6 + 0.7 * noise2(dx * 0.9 + 5, t * 7));
      for (let k = 0; k < h; k++) {
        const f = k / Math.max(1, h);
        const sway = Math.round(Math.sin(t * 5 + k * 0.6) * f * 1.2);
        put(fx + dx + sway, fy - k, dith(fx + dx, fy - k, f * 3.6 + (Math.abs(dx) > 1 ? 0.8 : 0), P.fire), 1);
      }
    }
    for (let k = 0; k < 5; k++) {
      const ph = (t * 0.45 + k * 0.23) % 1;
      if (ph > 0.85) continue;
      put(fx + Math.sin(ph * 7 + k * 2) * 3 + k - 2, fy - 7 - ph * 34, ph < 0.4 ? P.fire[1] : P.fire[3], 1);
    }
  }

  // Dune grass at the edges of the frame, leaning with the wind off the water.
  for (let i = 0; i < 70; i++) {
    const left = i < 35;
    const bx = left ? hash2(i, 3) * 70 - 6 : W - hash2(i, 3) * 80 + 4;
    const by = H - 1 - hash2(i, 5) * 8;
    const h = 7 + hash2(i, 7) * 15;
    const lean = -2 - hash2(i, 11) * 3 + Math.sin(t * 1.1 + bx * 0.05) * 1.6;
    const c = P.grass[(hash2(i, 13) * 3) | 0];
    line(bx, by, bx + lean * 0.35, by - h * 0.55, c);
    line(bx + lean * 0.35, by - h * 0.55, bx + lean, by - h, c);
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
  const dx = Math.min(0, Math.max(cw - dw, cw / 2 - FOCUS_X * k));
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
