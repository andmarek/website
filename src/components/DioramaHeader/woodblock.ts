/**
 * A shin-hanga woodblock print of Elliott Bay, after Kawase Hasui and Yoshida
 * Hiroshi (whose 1925 "Mount Rainier" is the direct ancestor of this view).
 *
 * The scene is composed for the medium rather than filtered into it: every
 * shape is a carved color block with its own wood grain, gradients are bokashi
 * wiped onto the block (smooth, never banded), and the keyblock outline is
 * printed slightly out of register. Dusk in dark mode, morning in light mode.
 *
 * Coordinates are a virtual print 1600 wide by VH tall. The print is scaled to
 * the header's height, so wider screens see more of the shore on both sides.
 */

import {
  BUILDINGS,
  CLOUDS,
  HORIZON,
  LEFT,
  MTN_BASE,
  NEEDLE,
  NEEDLE_X,
  RIGHT,
  TAU,
  VH,
  band,
  buildingPath,
  cloudPath,
  curve,
  drawFerry,
  drawRunner,
  farHillY,
  fir,
  h1,
  mtnTop,
  n1,
  nearHillY,
  poly,
  rng,
  shoreBandY,
  shoreY,
  snowDepth,
  terminatorX,
  topLine,
  CLEAVERS,
  type Pt,
} from './scene';

interface Palette {
  sky: Array<[number, string]>;
  ichimonji: string;
  cloud: string;
  cloudUnder: string;
  rock: string;
  rockShadow: string;
  snow: string;
  snowShadow: string;
  snowLow: string;
  couloir: string;
  farHill: string;
  nearHill: string;
  shoreBand: string;
  city: string;
  cityLit: string;
  window: string;
  windowRate: number;
  waterTop: string;
  waterMid: string;
  waterBot: string;
  glow: string;
  dash: string;
  ground: string;
  sand: string;
  tree: string;
  treeLit: string;
  rock2: string;
  rock2Lit: string;
  key: string;
  hull: string;
  deck: string;
  trim: string;
  ferryWin: string;
  lamp: string | null;
  cartouche: string;
  ink: string;
  title: string;
}

const DUSK: Palette = {
  sky: [
    [0, '#131a37'],
    [0.34, '#22346a'],
    [0.62, '#55639c'],
    [0.83, '#c393a6'],
    [1, '#f0c3ab'],
  ],
  ichimonji: 'rgba(9, 13, 38, 0.9)',
  cloud: '#2a3a71',
  cloudUnder: '#d797a0',
  rock: '#4d5287',
  rockShadow: '#33386b',
  snow: '#f5cbbf',
  snowShadow: '#a89bc8',
  snowLow: '#e7a9ad',
  couloir: '#8a7fae',
  farHill: '#5a5f98',
  nearHill: '#3b4479',
  shoreBand: '#1f2752',
  city: '#151b3b',
  cityLit: '#252e5a',
  window: '#ffd28d',
  windowRate: 0.32,
  waterTop: '#a291b3',
  waterMid: '#33447a',
  waterBot: '#121835',
  glow: '242, 186, 168',
  dash: '#cfc6e4',
  ground: '#0c1028',
  sand: '#28305d',
  tree: '#0a0e23',
  treeLit: '#253061',
  rock2: '#11163a',
  rock2Lit: '#2a3466',
  key: '#080b1d',
  hull: '#0f142e',
  deck: '#e9dccb',
  trim: '#30584f',
  ferryWin: '#ffd28d',
  lamp: '#ffd894',
  cartouche: '#e4d4b6',
  ink: '#2a2232',
  title: 'Elliott Bay, Evening',
};

const MORNING: Palette = {
  sky: [
    [0, '#6a8fbd'],
    [0.42, '#9db9d6'],
    [0.78, '#dbe3e2'],
    [1, '#f5ecd9'],
  ],
  ichimonji: 'rgba(52, 86, 136, 0.85)',
  cloud: '#f7f3e9',
  cloudUnder: '#bccad8',
  rock: '#7d91b1',
  rockShadow: '#5d7197',
  snow: '#fbfaf4',
  snowShadow: '#b5c5dc',
  snowLow: '#e3ebf1',
  couloir: '#93a5c2',
  farHill: '#97aec2',
  nearHill: '#6f8ea1',
  shoreBand: '#4b6977',
  city: '#4f6479',
  cityLit: '#6f849a',
  window: '#e6ecee',
  windowRate: 0.08,
  waterTop: '#d3dde0',
  waterMid: '#7f9db3',
  waterBot: '#45647a',
  glow: '255, 252, 242',
  dash: '#f4f6f2',
  ground: '#21362f',
  sand: '#74867a',
  tree: '#1b382f',
  treeLit: '#41705a',
  rock2: '#293d37',
  rock2Lit: '#506e62',
  key: '#15231e',
  hull: '#2a393d',
  deck: '#fbf8f0',
  trim: '#2e6a55',
  ferryWin: '#5d7486',
  lamp: null,
  cartouche: '#f3ead6',
  ink: '#2a2620',
  title: 'Elliott Bay, Morning',
};

/* ---------------------------------------------------------------- texture */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d')!];
}

/** Tileable wood grain: long rings that wander, plus fine fibers and baren mottling. */
function grainTile(size: number): HTMLCanvasElement {
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * TAU;
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * TAU;
      const warp = 0.35 * Math.sin(fx + 1.5 * Math.sin(fy * 2)) + 0.15 * Math.sin(fx * 2 - fy + 1.3);
      const ring = Math.pow(0.5 + 0.5 * Math.sin(fy * 34 + warp * 6), 6);
      const fiber = 0.5 + 0.5 * Math.sin(fy * 140 + 2 * Math.sin(fx * 3 + fy * 7));
      const mottle = 0.5 + 0.25 * Math.sin(fx * 2 + fy) + 0.25 * Math.sin(fx - fy * 3 + 2);
      const v = 255 - ring * 13 - fiber * 6 - mottle * 10 - h1(x + y * size, 7) * 8;
      const o = (y * size + x) * 4;
      d[o] = v;
      d[o + 1] = v;
      d[o + 2] = v - 2;
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Washi: a warm sheet with long kozo fibers. */
function paperTile(size: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(size, size);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size, size);
  const r = rng(seed);
  for (let i = 0; i < 260; i++) {
    const x = r() * size;
    const y = r() * size;
    const len = 10 + r() * 50;
    const a = (r() - 0.5) * 0.9;
    g.strokeStyle = r() < 0.5 ? 'rgba(120, 100, 80, 0.10)' : 'rgba(255, 255, 255, 0.35)';
    g.lineWidth = 0.6 + r() * 0.8;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 + (r() - 0.5) * 6, x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (h1(i, seed) - 0.5) * 10;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n - 2;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/* ------------------------------------------------------------------ print */

interface Print {
  key: string;
  k: number;
  ox: number;
  back: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  ground: HTMLCanvasElement;
  fg: HTMLCanvasElement;
  clouds: Array<{ c: HTMLCanvasElement; x: number; y: number; amp: number; ph: number }>;
  paper: HTMLCanvasElement;
  dashes: Array<[number, number, number, number]>;
  windows: Array<[number, number, number, boolean]>;
  lights: Array<[number, number]>;
  stars: Array<[number, number, number]>;
}

// One print per size and theme; the divisionist paints from a small plain copy.
const prints = new Map<string, Print>();
let grain: HTMLCanvasElement | null = null;

interface Ctx {
  g: CanvasRenderingContext2D;
  k: number;
  ox: number;
  pat: CanvasPattern;
  reg: number;
}

function view(c: Ctx) {
  c.g.setTransform(c.k, 0, 0, c.k, c.ox, 0);
}

/** Prints one block: the pigment, then the grain of that block pressed into it. */
function block(c: Ctx, path: Path2D, fill: string | CanvasGradient, seed: number, strength = 0.6) {
  const { g } = c;
  g.fillStyle = fill;
  g.fill(path);
  g.save();
  g.clip(path);
  g.setTransform(1, 0, 0, 1, (seed * 173) % 512, (seed * 89) % 512);
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = strength;
  g.fillStyle = c.pat;
  g.fillRect(-1024, -1024, g.canvas.width + 2048, g.canvas.height + 2048);
  g.restore();
}

/** The keyblock line, printed a hair out of register with the color blocks. */
function keyline(c: Ctx, path: Path2D, color: string, w: number) {
  const { g } = c;
  g.save();
  g.translate(c.reg, c.reg * 0.6);
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.stroke(path);
  g.restore();
}

function vgrad(g: CanvasRenderingContext2D, y0: number, y1: number, stops: Array<[number, string]>) {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  return gr;
}

function buildPrint(cw: number, ch: number, P: Palette, compact: boolean, dpr: number, plain: boolean): Print {
  if (!grain) grain = grainTile(512);
  const k = ch / VH;
  const ox = cw / 2 - (compact ? 880 : 800) * k;
  const reg = 0.8 / k + 0.35;
  const mk = (): Ctx => {
    const [, g] = canvas(cw, ch);
    const c: Ctx = { g, k, ox, pat: g.createPattern(grain!, 'repeat')!, reg };
    view(c);
    return c;
  };
  const keyW = Math.max(0.9, 1.1 * dpr) / k;
  const r = rng(20261128);

  /* Sky, with ichimonji bokashi wiped across the top edge. */
  const back = mk();
  block(back, poly([[LEFT, -10], [RIGHT, -10], [RIGHT, HORIZON + 2], [LEFT, HORIZON + 2]]), vgrad(back.g, 0, HORIZON, P.sky), 1, 0.45);
  back.g.fillStyle = vgrad(back.g, 0, 86, [
    [0, P.ichimonji],
    [1, P.ichimonji.replace(/[\d.]+\)$/, '0)')],
  ]);
  back.g.fillRect(LEFT, -10, RIGHT - LEFT, 96);

  /* Clouds are separate blocks so they can drift. */
  const clouds: Print['clouds'] = [];
  for (let i = 0; i < CLOUDS.length; i++) {
    const [cx, cy, len, th] = CLOUDS[i];
    const pad = 12;
    const x0 = cx - len / 2 - pad;
    const y0 = cy - th * 1.3 - pad;
    const [cc, cg] = canvas((len + pad * 2) * k, (th * 2.2 + pad * 2) * k);
    const c: Ctx = { g: cg, k, ox: -x0 * k, pat: cg.createPattern(grain, 'repeat')!, reg };
    cg.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    const path = cloudPath(i);
    block(c, path, vgrad(cg, cy - th, cy + th * 0.35, [[0, P.cloud], [0.45, P.cloud], [1, P.cloudUnder]]), 30 + i, 0.5);
    clouds.push({ c: cc, x: x0, y: y0, amp: 14 + r() * 22, ph: r() * TAU });
  }

  /* Rainier, the hills, the far shore, the water, and the city. */
  const mid = mk();
  const g = mid.g;
  const mpts: Pt[] = [];
  for (let x = 760; x <= 1460; x += 3) mpts.push([x, mtnTop(x)]);
  const mountain = poly([...mpts, [1460, MTN_BASE + 4], [760, MTN_BASE + 4]]);
  const shadow: Pt[] = [];
  for (let y = 112; y <= MTN_BASE + 6; y += 4) shadow.push([terminatorX(y), y]);
  shadow.push([1500, MTN_BASE + 6], [1500, 100]);
  const shadowPath = poly(shadow);
  const spts: Pt[] = [];
  const sbot: Pt[] = [];
  for (let x = 760; x <= 1460; x += 3) {
    const d = snowDepth(x);
    if (d <= 0) continue;
    spts.push([x, mtnTop(x) - 0.5]);
    sbot.push([x, mtnTop(x) + d]);
  }
  const snow = poly([...spts, ...sbot.reverse()]);

  block(mid, mountain, vgrad(g, 150, MTN_BASE, [[0, P.rock], [1, P.rockShadow]]), 3, 0.5);
  g.save();
  g.clip(mountain);
  block(mid, shadowPath, P.rockShadow, 4, 0.5);
  g.restore();
  block(mid, snow, vgrad(g, 118, 290, [[0, P.snow], [1, P.snowLow]]), 5, 0.35);
  g.save();
  g.clip(snow);
  block(mid, shadowPath, P.snowShadow, 6, 0.35);
  // Ridges between the glaciers, cut as thin lines down the snowfield.
  g.strokeStyle = P.couloir;
  g.lineCap = 'round';
  for (const [cx, , ch] of CLEAVERS) {
    // each cleaver continues up the snow as a faint ridge toward the summit
    const yb = mtnTop(cx) + snowDepth(cx);
    const len = ch * (0.9 + r() * 0.8);
    const ang = Math.atan2(-(yb - 124), 1112 - cx);
    const ex = cx + Math.cos(ang) * len;
    const ey = yb - Math.abs(Math.sin(ang)) * len;
    g.lineWidth = 0.7 + r() * 0.7;
    g.globalAlpha = 0.75;
    g.beginPath();
    g.moveTo(cx, yb);
    g.quadraticCurveTo((cx + ex) / 2 + (r() - 0.5) * 8, (yb + ey) / 2, ex, Math.max(ey, mtnTop(ex) + 6));
    g.stroke();
  }
  g.globalAlpha = 1;
  g.restore();
  keyline(mid, topLine(mtnTop, 776, 1444, 4), P.key, keyW * 1.15);

  block(mid, band(farHillY, HORIZON + 2), P.farHill, 7, 0.45);
  keyline(mid, topLine(farHillY, LEFT, RIGHT), P.key, keyW * 0.7);
  block(mid, band(nearHillY, HORIZON + 2), P.nearHill, 8, 0.45);
  keyline(mid, topLine(nearHillY, LEFT, RIGHT), P.key, keyW * 0.7);

  /* Water: bokashi from the lit sky down to the dark near shore, with goma speckle. */
  const water = poly([[LEFT, HORIZON], [RIGHT, HORIZON], [RIGHT, VH], [LEFT, VH]]);
  block(mid, water, vgrad(g, HORIZON, 452, [[0, P.waterTop], [0.28, P.waterMid], [1, P.waterBot]]), 9, 0.4);
  // The mountain's light lies on the water as a stack of carved bars.
  for (let i = 0; i < 11; i++) {
    const y = HORIZON + 3 + i * 5.2 + i * i * 0.18;
    const w = 380 * (1 - i / 12) * (0.75 + 0.4 * r());
    const x = 1110 + (r() - 0.5) * 60 - w / 2;
    g.fillStyle = `rgba(${P.glow}, ${(0.55 - i * 0.04).toFixed(2)})`;
    g.beginPath();
    g.roundRect(x, y, w, 2.6, 1.3);
    g.fill();
  }

  block(mid, band(shoreBandY, HORIZON + 1.5, 6), P.shoreBand, 10, 0.4);

  const windows: Print['windows'] = [];
  const lights: Print['lights'] = [];
  for (const [bx, bw, top, kind] of BUILDINGS) {
    const p = buildingPath(bx, bw, top, kind);
    block(mid, p, P.city, 11, 0.3);
    if (bw > 15) {
      g.save();
      g.clip(p);
      g.fillStyle = P.cityLit;
      g.fillRect(bx, top - 20, bw * 0.28, HORIZON - top + 20);
      g.restore();
    }
    keyline(mid, p, P.key, keyW * 0.7);
    let lit = 0;
    for (let wy = top + 7; wy < HORIZON - 4; wy += 5.5) {
      for (let wx = bx + 3; wx < bx + bw - 3; wx += 4.6) {
        if (r() < P.windowRate) {
          windows.push([wx, wy, r() * TAU, r() < 0.06]);
          lit++;
        }
      }
    }
    if (lit > 6) lights.push([bx + bw / 2, bw]);
  }
  const needle = poly(NEEDLE.map(([x, y]) => [NEEDLE_X + x, y] as Pt));
  block(mid, needle, P.city, 12, 0.3);
  keyline(mid, needle, P.key, keyW * 0.7);

  /* Near shore, where the runner goes. */
  const gr = mk();
  const shore: Pt[] = [];
  for (let x = LEFT; x <= RIGHT; x += 10) shore.push([x, shoreY(x)]);
  block(gr, poly([...shore, [RIGHT, VH + 10], [LEFT, VH + 10]]), P.sand, 13, 0.45);
  block(gr, poly([...shore.map(([x, y]) => [x, y + 8 + 3 * n1(x * 0.02, 17)] as Pt), [RIGHT, VH + 10], [LEFT, VH + 10]]), P.ground, 14, 0.4);
  keyline(gr, curve(shore, false), P.key, keyW);
  for (const [x, len, ang] of [[612, 46, -0.05], [668, 22, 0.12], [1180, 58, 0.04], [1236, 18, -0.2], [1712, 40, 0.06]] as Array<[number, number, number]>) {
    const y = shoreY(x) + 13;
    gr.g.save();
    gr.g.translate(x, y);
    gr.g.rotate(ang);
    const log = new Path2D();
    log.roundRect(-len / 2, -2.2, len, 4.4, 2.2);
    block(gr, log, P.sand, 60, 0.3);
    keyline(gr, log, P.key, keyW * 0.8);
    gr.g.restore();
  }

  /* Foreground firs and the rocky point, framing the view like a Hasui print. */
  const fg = mk();
  const firs = (list: Array<[number, number, number, number]>, seed: number) => {
    list.forEach(([x, base, top, hw], i) => {
      const f = fir(x, base, top, hw, seed + i);
      block(fg, f.body, P.tree, 15 + i, 0.3);
      fg.g.strokeStyle = P.treeLit;
      fg.g.lineWidth = Math.max(1, 1.2 * dpr) / k;
      fg.g.lineCap = 'round';
      fg.g.stroke(f.lit);
    });
  };
  firs(
    [
      [-560, 500, 20, 90],
      [-430, 520, -30, 110],
      [-300, 505, 60, 80],
      [-180, 520, -20, 100],
      [-60, 512, 40, 92],
      [70, 525, -40, 104],
      [180, 505, 80, 66],
      [262, 486, 236, 26],
    ],
    100
  );
  const rock: Pt[] = [
    [1392, 520],
    [1398, 452],
    [1416, 428],
    [1440, 404],
    [1478, 384],
    [1520, 368],
    [1566, 354],
    [1620, 344],
    [1700, 336],
    [RIGHT, 330],
    [RIGHT, 520],
  ];
  const rockPath = curve(rock);
  block(fg, rockPath, P.rock2, 40, 0.4);
  fg.g.save();
  fg.g.clip(rockPath);
  const facets: Pt[][] = [
    [[1398, 452], [1416, 428], [1440, 404], [1446, 430], [1424, 470]],
    [[1440, 404], [1478, 384], [1490, 402], [1462, 424]],
    [[1478, 384], [1520, 368], [1526, 386], [1494, 398]],
  ];
  facets.forEach((f, i) => block(fg, curve(f), P.rock2Lit, 41 + i, 0.35));
  fg.g.restore();
  keyline(fg, rockPath, P.key, keyW);
  firs(
    [
      [1446, 410, 300, 22],
      [1494, 386, 150, 44],
      [1566, 362, 40, 66],
      [1650, 352, -20, 80],
      [1760, 350, 30, 90],
      [1880, 352, -30, 100],
      [2000, 350, 20, 90],
      [2120, 352, -20, 100],
    ],
    200
  );

  // A lamppost on the shore path.
  const lx = 330;
  const lb = shoreY(lx) + 12;
  fg.g.fillStyle = P.key;
  fg.g.fillRect(lx - 0.9, lb - 50, 1.8, 50);
  fg.g.fillRect(lx - 3.5, lb - 51, 7, 1.6);
  fg.g.fillStyle = P.lamp ?? P.ground;
  fg.g.fillRect(lx - 2.6, lb - 58, 5.2, 7);
  fg.g.fillStyle = P.key;
  fg.g.beginPath();
  fg.g.moveTo(lx - 4, lb - 58);
  fg.g.lineTo(lx, lb - 63);
  fg.g.lineTo(lx + 4, lb - 58);
  fg.g.fill();

  /* Title cartouche and seal, as on a publisher's print. */
  if (!compact && !plain) {
    const fs = Math.max(11 * dpr, 11 * k);
    fg.g.setTransform(1, 0, 0, 1, 0, 0);
    const serif = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
    fg.g.font = `italic ${fs}px ${serif}`;
    const tw = fg.g.measureText(P.title).width;
    const bw = tw + fs * 1.6;
    const bh = fs * 2;
    const bx = Math.min(cw - bw - fs * 2, ox + 1350 * k);
    const by = Math.max(fs * 1.4, 26 * k);
    const cpath = new Path2D();
    cpath.rect(bx, by, bw, bh);
    const c2: Ctx = { g: fg.g, k: 1, ox: 0, pat: fg.pat, reg: 0 };
    block(c2, cpath, P.cartouche, 50, 0.25);
    fg.g.strokeStyle = P.ink;
    fg.g.lineWidth = Math.max(1, dpr * 0.8);
    fg.g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    fg.g.lineWidth = Math.max(1, dpr * 0.5);
    fg.g.strokeRect(bx + fs * 0.22, by + fs * 0.22, bw - fs * 0.44, bh - fs * 0.44);
    fg.g.fillStyle = P.ink;
    fg.g.textBaseline = 'middle';
    fg.g.textAlign = 'center';
    fg.g.fillText(P.title, bx + bw / 2, by + bh / 2 + fs * 0.05);
    // Seal
    const s = fs * 1.7;
    const sx = bx - s - fs * 0.45;
    const sy = by + (bh - s) / 2;
    fg.g.save();
    fg.g.translate(sx + s / 2, sy + s / 2);
    fg.g.rotate(0.015);
    fg.g.fillStyle = '#b4372b';
    fg.g.globalAlpha = 0.9;
    fg.g.beginPath();
    fg.g.roundRect(-s / 2, -s / 2, s, s, s * 0.08);
    fg.g.fill();
    fg.g.globalAlpha = 1;
    fg.g.fillStyle = P.cartouche;
    fg.g.font = `600 ${s * 0.44}px ${serif}`;
    fg.g.fillText('AM', 0, s * 0.03);
    fg.g.strokeStyle = P.cartouche;
    fg.g.lineWidth = Math.max(1, s * 0.05);
    fg.g.strokeRect(-s / 2 + s * 0.1, -s / 2 + s * 0.1, s * 0.8, s * 0.8);
    fg.g.restore();
  }

  /* Animated pieces, positioned in print coordinates. */
  const dashes: Print['dashes'] = [];
  for (let i = 0; i < 260; i++) {
    const t = Math.pow(r(), 1.5);
    const y = HORIZON + 5 + t * (440 - HORIZON - 8);
    const len = (5 + t * 34) * (0.5 + r());
    dashes.push([LEFT + r() * (RIGHT - LEFT), y, len, r() * TAU]);
  }
  const stars: Print['stars'] = [];
  for (let i = 0; i < 70; i++) stars.push([LEFT + r() * (RIGHT - LEFT), 6 + Math.pow(r(), 1.4) * 150, r() * TAU]);

  return {
    key: '',
    k,
    ox,
    back: back.g.canvas,
    mid: mid.g.canvas,
    ground: gr.g.canvas,
    fg: fg.g.canvas,
    clouds,
    paper: paperTile(384, 9),
    dashes,
    windows,
    lights,
    stars,
  };
}

/** Draws one frame of the print. u is the position in the 60s loop, 0..1. */
export function drawWoodblock(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  u: number,
  isLight: boolean,
  compact: boolean,
  dpr: number,
  plain = false
): void {
  const P = isLight ? MORNING : DUSK;
  const key = `${cw}x${ch}:${isLight}:${compact}:${dpr}:${plain}`;
  let p = prints.get(key);
  if (!p) {
    if (prints.size > 3) prints.clear();
    p = buildPrint(cw, ch, P, compact, dpr, plain);
    p.key = key;
    prints.set(key, p);
  }
  const { k, ox } = p;
  const g = ctx;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.imageSmoothingEnabled = true;
  g.drawImage(p.back, 0, 0);

  g.setTransform(k, 0, 0, k, ox, 0);
  if (!isLight) {
    g.fillStyle = '#f3e4c4';
    for (const [x, y, ph] of p.stars) {
      const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(u * TAU * 6 + ph));
      g.globalAlpha = a * (1 - y / 170);
      g.fillRect(x, y, 1.3, 1.3);
    }
    g.globalAlpha = 1;
  }

  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const c of p.clouds) {
    const dx = Math.sin(u * TAU + c.ph) * c.amp;
    g.drawImage(c.c, ox + (c.x + dx) * k, c.y * k);
  }
  g.drawImage(p.mid, 0, 0);

  g.setTransform(k, 0, 0, k, ox, 0);
  // Ripples: short carved strokes that slide and catch the light in turn.
  g.fillStyle = P.dash;
  for (const [x, y, len, ph] of p.dashes) {
    const a = 0.5 + 0.5 * Math.sin(u * TAU * 3 + ph);
    if (a < 0.15) continue;
    g.globalAlpha = a * (0.25 + ((y - HORIZON) / 130) * 0.25);
    g.fillRect(x + Math.sin(u * TAU * 2 + ph) * 6, y, len * (0.7 + 0.3 * a), 1.3);
  }
  g.globalAlpha = 1;

  // City lights, and their reflections broken up by the water.
  g.fillStyle = P.window;
  for (const [x, y, ph, tw] of p.windows) {
    if (tw && Math.sin(u * TAU * 5 + ph) < -0.2) continue;
    g.fillRect(x, y, 2, 2.2);
  }
  if (!isLight) {
    for (let i = 0; i < p.lights.length; i++) {
      const [x, w] = p.lights[i];
      for (let j = 0; j < 7; j++) {
        const ww = w * 0.55 * (1 - j / 8) * (0.55 + 0.45 * Math.sin(u * TAU * 9 + i * 1.7 + j * 2.1));
        g.fillStyle = `rgba(255, 210, 141, ${(0.55 - j * 0.07).toFixed(2)})`;
        g.fillRect(x - ww / 2, HORIZON + 3 + j * 4.6, ww, 1.6);
      }
    }
    const beacon = Math.pow(0.5 + 0.5 * Math.sin(u * TAU * 24), 4);
    g.fillStyle = `rgba(255, 120, 96, ${beacon.toFixed(2)})`;
    g.beginPath();
    g.arc(NEEDLE_X, 178, 1.5, 0, TAU);
    g.fill();
  }

  drawFerry(g, 1470 - ((u + 0.42) % 1) * 1380, 378, P, isLight);

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(p.ground, 0, 0);
  g.setTransform(k, 0, 0, k, ox, 0);
  const rx = -120 + ((u * 2) % 1) * 1900;
  drawRunner(g, rx, shoreY(rx) + 5.5, u * TAU * 140, P, isLight);

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(p.fg, 0, 0);

  if (P.lamp) {
    g.setTransform(k, 0, 0, k, ox, 0);
    const lb = shoreY(330) + 12;
    const f = 0.9 + 0.1 * Math.sin(u * TAU * 7);
    const halo = g.createRadialGradient(330, lb - 55, 0, 330, lb - 55, 34);
    halo.addColorStop(0, `rgba(255, 216, 148, ${(0.45 * f).toFixed(2)})`);
    halo.addColorStop(1, 'rgba(255, 216, 148, 0)');
    g.globalCompositeOperation = 'screen';
    g.fillStyle = halo;
    g.fillRect(290, lb - 95, 80, 80);
    g.globalCompositeOperation = 'source-over';
  }

  // The washi the whole thing is printed on.
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (plain) {
    g.restore();
    return;
  }
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = isLight ? 0.7 : 0.45;
  g.fillStyle = g.createPattern(p.paper, 'repeat')!;
  g.fillRect(0, 0, cw, ch);
  g.restore();
}
