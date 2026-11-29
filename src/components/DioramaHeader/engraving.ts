/**
 * The Elliott Bay view as a steel or copperplate line engraving, the way
 * 19th-century survey views and banknotes were cut. Every region has its own
 * system of lines: the sky is ruled horizontally, Rainier is hachured with
 * lines falling from the summit, the water is broken ripple strokes, the towers
 * are ruled vertically, and the firs are cross-hatched almost solid. Tone comes
 * only from line weight. In dark mode the same plate is cut as scratchboard,
 * with cream lines scratched out of black.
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
  buildingPath,
  cloudPath,
  curve,
  drawFerry,
  drawRunner,
  farHillY,
  fir,
  mtnTop,
  nearHillY,
  poly,
  rng,
  shoreBandY,
  shoreY,
  snowDepth,
  terminatorX,
  type FigureColors,
  type Pt,
} from './scene';

const SUMMIT: Pt = [1112, 122];

interface Theme {
  dark: boolean;
  page: string;
  ground: string;
  line: string;
  plateShade: string;
  plateEdge: string;
  plateLight: string;
  border: string;
  caption: string;
  figures: FigureColors;
}

const PLATE: Theme = {
  dark: false,
  page: '#F6EFE6',
  ground: '#efe6d2',
  line: '#2a211d',
  plateShade: 'rgba(120, 98, 80, 0.07)',
  plateEdge: 'rgba(110, 88, 72, 0.38)',
  plateLight: 'rgba(255, 255, 255, 0.6)',
  border: 'rgba(42, 33, 29, 0.85)',
  caption: 'rgba(70, 55, 54, 0.92)',
  figures: { dash: '#efe6d2', hull: '#2a211d', deck: '#efe6d2', trim: '#2a211d', ferryWin: '#2a211d', glow: '239, 230, 210', key: '#2a211d' },
};

const SCRATCH: Theme = {
  dark: true,
  page: '#2D2424',
  ground: '#141219',
  line: '#ece1c9',
  plateShade: 'rgba(0, 0, 0, 0.2)',
  plateEdge: 'rgba(0, 0, 0, 0.55)',
  plateLight: 'rgba(156, 129, 129, 0.18)',
  border: 'rgba(236, 225, 201, 0.5)',
  caption: 'rgba(156, 129, 129, 0.95)',
  figures: { dash: '#ece1c9', hull: '#141219', deck: '#ece1c9', trim: '#141219', ferryWin: '#ffe2a8', glow: '236, 225, 201', key: '#0b0a0e' },
};

/** Brightness of the scene at a point, 0 black to 1 white, per region. */
type Tone = (x: number, y: number) => number;

interface Burin {
  g: CanvasRenderingContext2D;
  T: Theme;
  sp: number;
  seg: number;
  vx0: number;
  vx1: number;
}

interface HatchOpts {
  spacing?: number;
  wave?: (x: number, y: number) => number;
  /** Break each line into strokes: [frequency along the line, how much is cut away]. */
  dashes?: [number, number];
  seed?: number;
  /** Second, crossing set of lines that only appears in the darkest tones. */
  cross?: number;
  keepGround?: boolean;
}

const BUCKETS = 14;

function coverage(T: Theme, b: number): number {
  const c = T.dark ? b : 1 - b;
  return c < 0 ? 0 : c > 1 ? 1 : c;
}

function strokeBuckets(e: Burin, buckets: Path2D[], sp: number) {
  e.g.strokeStyle = e.T.line;
  e.g.lineCap = 'butt';
  for (let b = 1; b <= BUCKETS; b++) {
    e.g.lineWidth = sp * (b / BUCKETS) * 0.9;
    e.g.stroke(buckets[b]);
  }
}

/** Cuts parallel lines across a region. Line width follows the tone, point by point. */
function hatch(e: Burin, path: Path2D, box: [number, number, number, number], angle: number, tone: Tone, o: HatchOpts = {}) {
  const { g } = e;
  const x0 = Math.max(box[0], e.vx0);
  const x1 = Math.min(box[2], e.vx1);
  if (x1 <= x0) return;
  const y0 = box[1];
  const y1 = box[3];
  g.save();
  g.clip(path);
  if (!o.keepGround) {
    g.fillStyle = e.T.ground;
    g.fill(path);
  }
  const passes: Array<[number, number]> = [[angle, 0]];
  if (o.cross !== undefined && !e.T.dark) passes.push([angle + o.cross, 1]);
  for (const [ang, pass] of passes) {
    const sp = e.sp * (o.spacing ?? 1);
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const nx = -dy;
    const ny = dx;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const R = Math.hypot(x1 - x0, y1 - y0) / 2 + sp;
    const buckets = Array.from({ length: BUCKETS + 1 }, () => new Path2D());
    const r = rng((o.seed ?? 1) * 7919 + pass);
    for (let off = -R; off <= R; off += sp) {
      const lp = r() * 1000;
      const lf = o.dashes ? o.dashes[0] * (0.6 + 0.8 * r()) : 0;
      for (let s = -R; s < R; s += e.seg) {
        const ax = cx + nx * off + dx * s;
        const ay = cy + ny * off + dy * s;
        const bx = ax + dx * e.seg;
        const by = ay + dy * e.seg;
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2;
        if (mx < x0 - e.seg || mx > x1 + e.seg || my < y0 - e.seg || my > y1 + e.seg) continue;
        if (o.dashes && Math.sin(s * lf + lp) + 0.6 * Math.sin(s * lf * 2.7 + lp * 1.3) < -1.6 + o.dashes[1] * 3.2) continue;
        let c = coverage(e.T, tone(mx, my));
        if (pass === 1) c = (c - 0.55) / 0.45;
        if (c < 0.05) continue;
        const b = Math.min(BUCKETS, Math.max(1, Math.round(c * BUCKETS)));
        const wa = o.wave ? o.wave(ax, ay) : 0;
        const wb = o.wave ? o.wave(bx, by) : 0;
        buckets[b].moveTo(ax + nx * wa, ay + ny * wa);
        buckets[b].lineTo(bx + nx * wb, by + ny * wb);
      }
    }
    strokeBuckets(e, buckets, sp);
  }
  g.restore();
}

/** Hachures: lines falling from the summit down every slope of the mountain. */
function hachure(e: Burin, path: Path2D, tone: Tone) {
  const { g } = e;
  g.save();
  g.clip(path);
  g.fillStyle = e.T.ground;
  g.fill(path);
  const buckets = Array.from({ length: BUCKETS + 1 }, () => new Path2D());
  const r0 = 120;
  const dTheta = e.sp / r0;
  const [sx, sy] = SUMMIT;
  let ray = 0;
  for (let th = 0.02; th < Math.PI - 0.02; th += dTheta, ray++) {
    const dx = Math.cos(th);
    const dy = Math.sin(th);
    const level = ray === 0 ? 1 << 12 : ray & -ray;
    for (let s = 0; s < 420; s += e.seg) {
      const ax = sx + dx * s;
      const ay = sy - 6 + dy * s;
      if (ay > MTN_BASE + 6) break;
      const mx = ax + dx * e.seg * 0.5;
      const my = ay + dy * e.seg * 0.5;
      // Near the summit the rays crowd together. Like an engraver's lines they merge:
      // a ray only starts where there is room for it, and tapers in from a point.
      const start = e.sp / (dTheta * level);
      if (s < start) continue;
      const c = coverage(e.T, tone(mx, my)) * Math.min(1, (s - start) / (0.7 * start));
      if (c < 0.05) continue;
      const b = Math.min(BUCKETS, Math.max(1, Math.round(c * BUCKETS)));
      buckets[b].moveTo(ax, ay);
      buckets[b].lineTo(ax + dx * e.seg, ay + dy * e.seg);
    }
  }
  strokeBuckets(e, buckets, e.sp);
  g.restore();
}

interface Plate {
  key: string;
  canvas: HTMLCanvasElement;
  fg: HTMLCanvasElement;
  k: number;
  ox: number;
  oy: number;
  rect: [number, number, number, number];
  windows: Array<[number, number, number]>;
  glints: Array<[number, number, number, number]>;
  stars: Array<[number, number, number]>;
}

let cache: Plate | null = null;

function cutPlate(cw: number, ch: number, T: Theme, compact: boolean, dpr: number): Plate {
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d')!;
  g.fillStyle = T.page;
  g.fillRect(0, 0, cw, ch);

  // Plate on the page: margin, plate mark, and caption below.
  const m = Math.round((compact ? 10 : 18) * dpr);
  const cap = Math.round((compact ? 20 : 30) * dpr);
  const ix = m;
  const iy = m;
  const iw = cw - m * 2;
  const ih = ch - m - cap;
  const pm = Math.round(m * 0.5);
  g.fillStyle = T.plateShade;
  g.fillRect(ix - pm, iy - pm, iw + pm * 2, ih + pm * 2 + cap * 0.62);
  g.lineWidth = Math.max(1, dpr * 0.75);
  g.strokeStyle = T.plateEdge;
  g.strokeRect(ix - pm + 0.5, iy - pm + 0.5, iw + pm * 2 - 1, ih + pm * 2 + cap * 0.62 - 1);
  g.strokeStyle = T.plateLight;
  g.strokeRect(ix - pm + 0.5 + dpr, iy - pm + 0.5 + dpr, iw + pm * 2 - 1, ih + pm * 2 + cap * 0.62 - 1);

  const k = ih / VH;
  const ox = ix + iw / 2 - (compact ? 880 : 800) * k;
  const oy = iy;
  g.save();
  g.beginPath();
  g.rect(ix, iy, iw, ih);
  g.clip();
  g.setTransform(k, 0, 0, k, ox, oy);

  const e: Burin = {
    g,
    T,
    sp: Math.max(3.2, 2 * dpr) / k,
    seg: Math.max(3, 2.5 * dpr) / k,
    vx0: (ix - ox) / k - 10,
    vx1: (ix + iw - ox) / k + 10,
  };
  const D = T.dark;
  const r = rng(1889);

  // Sky, ruled horizontally, darkest at the top.
  hatch(e, poly([[LEFT, -10], [RIGHT, -10], [RIGHT, HORIZON + 2], [LEFT, HORIZON + 2]]), [LEFT, -10, RIGHT, HORIZON + 2], 0, (_x, y) => {
    const t = Math.max(0, y) / HORIZON;
    return D ? 0.1 + 0.78 * Math.pow(t, 2.1) : 0.5 + 0.46 * Math.pow(t, 1.4);
  });

  // Clouds, ruled finer and following their own curve.
  CLOUDS.forEach(([cx, cy, len, th], i) => {
    hatch(
      e,
      cloudPath(i),
      [cx - len / 2, cy - th * 1.3, cx + len / 2, cy + th],
      0,
      (_x, y) => {
        const t = Math.min(1, Math.max(0, (y - (cy - th)) / (th * 1.35)));
        return D ? 0.34 + 0.5 * t : 0.97 - 0.2 * t;
      },
      { spacing: 0.8, wave: (x) => Math.sin((x - cx) / len * Math.PI) * th * 0.18, seed: 10 + i }
    );
  });

  // Rainier: hachures from the summit, lighter on the snow, lightest where it catches the light.
  const mpts: Pt[] = [];
  for (let x = 760; x <= 1460; x += 3) mpts.push([x, mtnTop(x)]);
  const mountain = poly([...mpts, [1460, MTN_BASE + 4], [760, MTN_BASE + 4]]);
  hachure(e, mountain, (x, y) => {
    const snow = y < mtnTop(x) + snowDepth(x);
    const shade = x > terminatorX(y);
    if (snow) return shade ? (D ? 0.5 : 0.66) : D ? 0.86 : 0.9;
    return shade ? (D ? 0.16 : 0.26) : D ? 0.3 : 0.42;
  });

  // Foothills and the far shore, ruled horizontally.
  const band = (top: (x: number) => number) => {
    const pts: Pt[] = [];
    for (let x = LEFT; x <= RIGHT; x += 8) pts.push([x, top(x)]);
    pts.push([RIGHT, HORIZON + 2], [LEFT, HORIZON + 2]);
    return poly(pts);
  };
  hatch(e, band(farHillY), [LEFT, 270, RIGHT, HORIZON + 2], 0, () => (D ? 0.4 : 0.6), { seed: 3 });
  hatch(e, band(nearHillY), [LEFT, 290, RIGHT, HORIZON + 2], 0, () => (D ? 0.26 : 0.44), { seed: 4 });
  hatch(e, band(shoreBandY), [LEFT, 308, RIGHT, HORIZON + 2], 0, () => (D ? 0.12 : 0.2), { seed: 5 });

  // Water: broken ripple strokes, bright under the mountain and toward the horizon.
  const water = poly([[LEFT, HORIZON], [RIGHT, HORIZON], [RIGHT, VH], [LEFT, VH]]);
  hatch(
    e,
    water,
    [LEFT, HORIZON, RIGHT, 460],
    0,
    (x, y) => {
      const t = Math.min(1, (y - HORIZON) / 130);
      const refl = Math.exp(-(((x - 1110) / 190) ** 2)) * Math.max(0, 1 - (y - HORIZON) / 75);
      const base = D ? 0.6 - 0.42 * t : 0.84 - 0.42 * t;
      return Math.min(1, base + refl * (D ? 0.32 : 0.15));
    },
    { wave: (x, y) => Math.sin(x * 0.05 + y * 0.6) * 0.5, dashes: [0.045, D ? 0.14 : 0.2], seed: 6 }
  );

  // The city: vertical rules, the west faces lighter; the Needle in front.
  const windows: Plate['windows'] = [];
  for (const [bx, bw, top, kind] of BUILDINGS) {
    hatch(e, buildingPath(bx, bw, top, kind), [bx, top - 16, bx + bw, HORIZON + 1], Math.PI / 2, (x) => {
      const lit = x < bx + bw * 0.28 && bw > 15;
      return D ? (lit ? 0.24 : 0.1) : lit ? 0.4 : 0.2;
    }, { spacing: 0.85, seed: bx });
    for (let wy = top + 7; wy < HORIZON - 4; wy += 5.5) {
      for (let wx = bx + 3; wx < bx + bw - 3; wx += 4.6) {
        if (r() < (D ? 0.3 : 0.12)) windows.push([wx, wy, r() * TAU]);
      }
    }
  }
  const needle = poly(NEEDLE.map(([x, y]) => [NEEDLE_X + x, y] as Pt));
  hatch(e, needle, [NEEDLE_X - 24, 176, NEEDLE_X + 24, HORIZON + 1], Math.PI / 2, () => (D ? 0.12 : 0.2), { spacing: 0.7 });

  // Near shore: sand, then the dark bank.
  const shore: Pt[] = [];
  for (let x = LEFT; x <= RIGHT; x += 10) shore.push([x, shoreY(x)]);
  hatch(e, poly([...shore, [RIGHT, VH + 10], [LEFT, VH + 10]]), [LEFT, 430, RIGHT, VH + 10], -0.08, () => (D ? 0.3 : 0.6), { seed: 7, dashes: [0.02, 0.12] });
  const bank = shore.map(([x, y]) => [x, y + 8 + 3 * Math.sin(x * 0.02)] as Pt);
  hatch(e, poly([...bank, [RIGHT, VH + 10], [LEFT, VH + 10]]), [LEFT, 440, RIGHT, VH + 10], 0.35, () => (D ? 0.1 : 0.22), { seed: 8, cross: 1.1 });

  // Firs and the rocky point, cut nearly solid. They are cut twice: into the plate,
  // and onto their own layer printed over the ferry and the runner.
  const foreground = (e: Burin) => {
    const trees = (list: Array<[number, number, number, number]>, seed: number) => {
      list.forEach(([x, base, top, hw], i) => {
        const f = fir(x, base, top, hw, seed + i);
        hatch(e, f.body, [x - hw - 4, top - 10, x + hw + 4, base + 30], 1.2, () => (D ? 0.08 : 0.1), {
          cross: -1.0,
          spacing: 0.9,
          seed: seed + i,
        });
        e.g.strokeStyle = T.dark ? 'rgba(236, 225, 201, 0.55)' : T.ground;
        e.g.lineWidth = Math.max(0.8, dpr * 0.8) / k;
        e.g.stroke(f.lit);
      });
    };
    trees(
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
    const rock = curve([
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
    ]);
    hatch(e, rock, [1390, 326, RIGHT, 520], 0.9, (x, y) => {
      const lit = x < 1530 && y < 470 - (x - 1390) * 0.5;
      return D ? (lit ? 0.3 : 0.12) : lit ? 0.42 : 0.2;
    }, { cross: -1.2, seed: 40 });
    trees(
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

    // Lamppost on the shore path.
    const lb = shoreY(330) + 12;
    e.g.fillStyle = T.dark ? T.ground : T.line;
    e.g.fillRect(330 - 1, lb - 52, 2, 52);
    e.g.fillRect(330 - 3.5, lb - 59, 7, 8);
    e.g.fillStyle = T.dark ? '#ffe2a8' : T.ground;
    e.g.fillRect(330 - 2.2, lb - 57.5, 4.4, 5);
  };
  foreground(e);
  const fgCanvas = document.createElement('canvas');
  fgCanvas.width = cw;
  fgCanvas.height = ch;
  const fgc = fgCanvas.getContext('2d')!;
  fgc.beginPath();
  fgc.rect(ix, iy, iw, ih);
  fgc.clip();
  fgc.setTransform(k, 0, 0, k, ox, oy);
  foreground({ ...e, g: fgc });
  g.restore();

  g.strokeStyle = T.border;
  g.lineWidth = Math.max(1, dpr);
  g.strokeRect(ix + 0.5, iy + 0.5, iw - 1, ih - 1);

  // Caption, lettered like a survey plate.
  const ty = iy + ih + cap * 0.56;
  g.fillStyle = T.caption;
  g.textBaseline = 'middle';
  const serif = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
  g.textAlign = 'center';
  g.font = `italic ${Math.round((compact ? 10 : 12.5) * dpr)}px ${serif}`;
  g.fillText('Mount Rainier, from Elliott Bay.', cw / 2, ty);
  if (!compact) {
    g.font = `${Math.round(9.5 * dpr)}px ${serif}`;
    g.textAlign = 'left';
    g.fillText('DRAWN & ENGRAVED BY A. MAREK', ix, ty);
    g.textAlign = 'right';
    g.fillText('SEATTLE, WASH.', ix + iw, ty);
  }

  const glints: Plate['glints'] = [];
  for (let i = 0; i < 140; i++) {
    const t = Math.pow(r(), 1.4);
    glints.push([LEFT + r() * (RIGHT - LEFT), HORIZON + 4 + t * 120, (4 + t * 22) * (0.5 + r()), r() * TAU]);
  }
  const stars: Plate['stars'] = [];
  for (let i = 0; i < 60; i++) stars.push([LEFT + r() * (RIGHT - LEFT), 6 + Math.pow(r(), 1.4) * 140, r() * TAU]);

  return { key: '', canvas: c, fg: fgCanvas, k, ox, oy, rect: [ix, iy, iw, ih], windows, glints, stars };
}

/** Draws one frame of the engraving. u is the position in the 60s loop, 0..1. */
export function drawEngraving(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  u: number,
  isLight: boolean,
  compact: boolean,
  dpr: number
): void {
  const T = isLight ? PLATE : SCRATCH;
  const key = `${cw}x${ch}:${isLight}:${compact}:${dpr}`;
  if (!cache || cache.key !== key) {
    cache = cutPlate(cw, ch, T, compact, dpr);
    cache.key = key;
  }
  const p = cache;
  const g = ctx;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.drawImage(p.canvas, 0, 0);
  const [ix, iy, iw, ih] = p.rect;
  g.beginPath();
  g.rect(ix, iy, iw, ih);
  g.clip();
  g.setTransform(p.k, 0, 0, p.k, p.ox, p.oy);

  // Light catching the ripples: short burnished gaps that slide along the water.
  g.fillStyle = T.dark ? T.line : T.ground;
  for (const [x, y, len, ph] of p.glints) {
    const a = Math.sin(u * TAU * 3 + ph);
    if (a < 0.2) continue;
    g.globalAlpha = Math.min(1, (a - 0.2) * 1.6) * (T.dark ? 0.8 : 1);
    g.fillRect(x + Math.sin(u * TAU * 2 + ph) * 6, y, len * (0.6 + 0.4 * a), 1.1);
  }
  g.globalAlpha = 1;

  if (T.dark) {
    g.fillStyle = T.line;
    for (const [x, y, ph] of p.stars) {
      g.globalAlpha = (0.4 + 0.5 * (0.5 + 0.5 * Math.sin(u * TAU * 6 + ph))) * (1 - y / 160);
      g.fillRect(x, y, 1.4, 1.4);
    }
    g.globalAlpha = 1;
    g.fillStyle = '#ffe2a8';
    for (const [x, y, ph] of p.windows) {
      if (Math.sin(u * TAU * 4 + ph) < -0.85) continue;
      g.fillRect(x, y, 1.8, 2);
    }
  } else {
    g.fillStyle = T.ground;
    for (const [x, y] of p.windows) g.fillRect(x, y, 1.6, 1.8);
  }

  drawFerry(g, 1470 - ((u + 0.42) % 1) * 1380, 378, T.figures, !T.dark);
  const rx = -120 + ((u * 2) % 1) * 1900;
  drawRunner(g, rx, shoreY(rx) + 5.5, u * TAU * 140, T.figures, !T.dark);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(p.fg, 0, 0);
  g.restore();
}
