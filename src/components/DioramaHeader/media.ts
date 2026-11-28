/**
 * Print and paint media for the Puget Dusk diorama. Each one takes the same
 * rendered scene and reinterprets it the way that medium would:
 *
 *   - 'woodblock'   Shin-hanga woodblock print after Kawase Hasui: a small set
 *                   of carved color blocks, each with its own wood grain, a sumi
 *                   keyblock outline, ichimonji bokashi across the top of the sky,
 *                   1px misregistration, washi fibers, and a red seal.
 *   - 'etching'     Copperplate line engraving on cream paper with plate tone, a
 *                   plate mark, and a caption. Dark theme is the same plate pulled
 *                   as a scratchboard: cream lines cut out of black.
 *   - 'pointillist' Divisionist painting after Paul Signac: rectangular dabs of
 *                   a few pure pigments placed side by side so the eye mixes them.
 */

export type MediaStyle = 'woodblock' | 'etching' | 'pointillist';
export const MEDIA_STYLES: MediaStyle[] = ['woodblock', 'etching', 'pointillist'];

export function isMediaStyle(style: string): style is MediaStyle {
  return (MEDIA_STYLES as string[]).indexOf(style) !== -1;
}

/** Work-canvas size each medium needs; line media need more pixels than paint. */
export const MEDIA_WORK_SIZE: Record<MediaStyle, [number, number]> = {
  woodblock: [1280, 459],
  etching: [1280, 459],
  pointillist: [640, 230],
};

/** Prints do not need 30fps; capping keeps the per-pixel passes cheap. */
export const MEDIA_FPS: Record<MediaStyle, number> = {
  woodblock: 15,
  etching: 15,
  pointillist: 12,
};

type RGB = [number, number, number];

function rgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function ihash(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function vnoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let xf = x - xi;
  let yf = y - yi;
  xf = xf * xf * (3 - 2 * xf);
  yf = yf * yf * (3 - 2 * yf);
  const a = ihash(xi, yi, seed);
  const b = ihash(xi + 1, yi, seed);
  const c = ihash(xi, yi + 1, seed);
  const d = ihash(xi + 1, yi + 1, seed);
  return (a + (b - a) * xf) * (1 - yf) + (c + (d - c) * xf) * yf;
}

function lumOf(c: RGB): number {
  return (c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114) / 255;
}

/** Nearest palette index for every 15-bit color, using the redmean metric. */
function buildIndexLUT(pal: RGB[]): Uint8Array {
  const lut = new Uint8Array(32768);
  for (let r5 = 0; r5 < 32; r5++) {
    const r = (r5 << 3) | (r5 >> 2);
    for (let g5 = 0; g5 < 32; g5++) {
      const g = (g5 << 3) | (g5 >> 2);
      for (let b5 = 0; b5 < 32; b5++) {
        const b = (b5 << 3) | (b5 >> 2);
        let best = 0;
        let bestD = Infinity;
        for (let i = 0; i < pal.length; i++) {
          const rm = (r + pal[i][0]) * 0.5;
          const dr = r - pal[i][0];
          const dg = g - pal[i][1];
          const db = b - pal[i][2];
          const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        lut[(r5 << 10) | (g5 << 5) | b5] = best;
      }
    }
  }
  return lut;
}

/* ------------------------------------------------------------------------ */
/* Woodblock                                                                 */
/* ------------------------------------------------------------------------ */

interface WoodTheme {
  pal: RGB[];
  palL: number[];
  key: RGB;
  bokashi: RGB;
  lut: Uint8Array | null;
}

function woodTheme(hexes: string[], key: string, bokashi: string): WoodTheme {
  const pal = hexes.map(rgb);
  return { pal, palL: pal.map(lumOf), key: rgb(key), bokashi: rgb(bokashi), lut: null };
}

// Evening: Prussian blues, sumi, and a band of peach where the sun went down.
const WOOD_DARK = woodTheme(
  ['#15182a', '#1d2a46', '#2a4168', '#3d5c8a', '#6680a8', '#9590b2', '#c39aa2', '#e2a583', '#f0c497', '#f5e2c0', '#fff0c8'],
  '#0f111b',
  '#121d38'
);
// Morning: pine, sage, Prussian blue, and pale washi.
const WOOD_LIGHT = woodTheme(
  ['#1c2925', '#2d4439', '#4b6a58', '#7f9b86', '#2c4a6c', '#4d7196', '#88a6c0', '#9ba7c2', '#b8cad5', '#dde2da', '#f1e9d7', '#e7c6a0', '#c7b498'],
  '#1b2220',
  '#2b4d76'
);

interface WoodCache {
  W: number;
  H: number;
  grain: Float32Array;
  fiber: Float32Array;
  idx: Uint8Array;
  lum: Float32Array;
}
let woodCache: WoodCache | null = null;

function getWoodCache(W: number, H: number): WoodCache {
  if (woodCache && woodCache.W === W && woodCache.H === H) return woodCache;
  const n = W * H;
  const grain = new Float32Array(n);
  const fiber = new Float32Array(n);
  const sc = W / 960;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      // Plank grain runs along x; rings wander with low-frequency noise.
      const warp = vnoise(x * 0.004 / sc, y * 0.03 / sc, 11) * 9 + vnoise(x * 0.025 / sc, y * 0.12 / sc, 12) * 1.6;
      const ring = Math.pow(0.5 + 0.5 * Math.sin((y / sc) * 0.41 + warp * 2.3), 14);
      const mottle = vnoise(x * 0.018 / sc, y * 0.05 / sc, 13);
      const fade = vnoise(x * 0.006 / sc, y * 0.02 / sc, 16);
      grain[i] = (1 - ring * 0.07 * fade) * (0.96 + mottle * 0.08);
      // Washi: long fibers mostly along x, plus a few across.
      fiber[i] =
        (vnoise(x * 0.9 / sc, y * 0.13 / sc, 14) - 0.5) * 0.9 + (vnoise(x * 0.12 / sc, y * 0.95 / sc, 15) - 0.5) * 0.45;
    }
  }
  woodCache = { W, H, grain, fiber, idx: new Uint8Array(n), lum: new Float32Array(n) };
  return woodCache;
}

export function applyWoodblock(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  W: number,
  H: number,
  horizonY: number,
  isLight: boolean
): void {
  const c = getWoodCache(W, H);
  const t = isLight ? WOOD_LIGHT : WOOD_DARK;
  if (!t.lut) t.lut = buildIndexLUT(t.pal);
  const lut = t.lut;
  const { idx, lum, grain, fiber } = c;
  const W4 = W * 4;

  // Pass 1: soften the scene, then carve it into color blocks.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const o = i << 2;
      const xm = x > 0 ? o - 4 : o;
      const xp = x < W - 1 ? o + 4 : o;
      const ym = y > 0 ? o - W4 : o;
      const yp = y < H - 1 ? o + W4 : o;
      const r = (src[o] * 2 + src[xm] + src[xp] + src[ym] + src[yp]) / 6;
      const g = (src[o + 1] * 2 + src[xm + 1] + src[xp + 1] + src[ym + 1] + src[yp + 1]) / 6;
      const b = (src[o + 2] * 2 + src[xm + 2] + src[xp + 2] + src[ym + 2] + src[yp + 2]) / 6;
      lum[i] = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      idx[i] = lut[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)];
    }
  }

  // Pass 2: print each block with its own grain, misregistered against the keyblock.
  const reg = Math.max(1, Math.round(W / 640));
  const bokashiEnd = horizonY * 0.52;
  const [kr, kg, kb] = t.key;
  const [pr, pg, pb] = t.bokashi;
  for (let y = 0; y < H; y++) {
    const yb = y < bokashiEnd ? 1 - y / bokashiEnd : 0;
    const bok = yb * yb * (isLight ? 0.5 : 0.62);
    const ys = Math.min(H - 1, y + 1);
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const k = idx[ys * W + (x >= reg ? x - reg : 0)];
      const p = t.pal[k];
      let shade = 1 + (lum[i] - t.palL[k]) * 0.85;
      shade = shade < 0.82 ? 0.82 : shade > 1.18 ? 1.18 : shade;
      const gm = grain[y * W + ((x + k * 173) % W)] * shade;
      let r = p[0] * gm;
      let g = p[1] * gm;
      let b = p[2] * gm;
      if (bok > 0) {
        r += (pr - r) * bok;
        g += (pg - g) * bok;
        b += (pb - b) * bok;
      }
      const f = fiber[i] * 14;
      r += f;
      g += f;
      b += f * 0.85;

      const ki = idx[i];
      const li = lum[i];
      let edge = 0;
      if (x < W - 1 && idx[i + 1] !== ki) edge = Math.abs(lum[i + 1] - li);
      if (y < H - 1 && idx[i + W] !== ki) edge = Math.max(edge, Math.abs(lum[i + W] - li));
      if (edge > 0.08) {
        const a = Math.min(0.9, (edge - 0.08) * 9);
        r += (kr - r) * a;
        g += (kg - g) * a;
        b += (kb - b) * a;
      }

      const o = i << 2;
      dst[o] = r;
      dst[o + 1] = g;
      dst[o + 2] = b;
      dst[o + 3] = 255;
    }
  }
}

/** Publisher-style red seal with an AM monogram, stamped onto the print. */
export function drawSeal(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.02);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgba(176, 46, 36, 0.92)';
  ctx.beginPath();
  const h = s * 1.35;
  const j = (n: number) => (ihash(n, 7, 3) - 0.5) * s * 0.06;
  ctx.moveTo(-s / 2 + j(1), -h / 2 + j(2));
  ctx.lineTo(s / 2 + j(3), -h / 2 + j(4));
  ctx.lineTo(s / 2 + j(5), h / 2 + j(6));
  ctx.lineTo(-s / 2 + j(7), h / 2 + j(8));
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = 'rgba(250, 236, 214, 0.85)';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.strokeRect(-s / 2 + s * 0.12, -h / 2 + s * 0.12, s - s * 0.24, h - s * 0.24);
  ctx.fillStyle = 'rgba(250, 236, 214, 0.92)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(s * 0.42)}px "Iowan Old Style", Palatino, Georgia, serif`;
  ctx.fillText('A', 0, -h * 0.17);
  ctx.fillText('M', 0, h * 0.19);
  ctx.restore();
}

/* ------------------------------------------------------------------------ */
/* Engraving / scratchboard                                                  */
/* ------------------------------------------------------------------------ */

interface EtchCache {
  W: number;
  H: number;
  horizonY: number;
  b1: Float32Array;
  b2: Float32Array;
  b3: Float32Array;
  plate: Float32Array;
  lum: Float32Array;
  s1: number;
  s2: number;
  s3: number;
}
let etchCache: EtchCache | null = null;

function getEtchCache(W: number, H: number, horizonY: number): EtchCache {
  if (etchCache && etchCache.W === W && etchCache.H === H && etchCache.horizonY === horizonY) return etchCache;
  const n = W * H;
  const sc = W / 1280;
  const s1 = 3.4 * sc;
  const s2 = 3.9 * sc;
  const s3 = 4.6 * sc;
  const b1 = new Float32Array(n);
  const b2 = new Float32Array(n);
  const b3 = new Float32Array(n);
  const plate = new Float32Array(n);
  for (let y = 0; y < H; y++) {
    const water = y > horizonY ? (y - horizonY) / (H - horizonY) : 0;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const xs = x / sc;
      const ysc = y / sc;
      // Sky lines drift gently; water lines ripple more the closer they get.
      const sky = (vnoise(xs * 0.0035, ysc * 0.012, 21) - 0.5) * 5;
      const ripple = water > 0 ? Math.sin(xs * 0.035 + ysc * 0.09) * (0.25 + water * 0.7) : 0;
      b1[i] = (y + (sky + ripple) * sc) / s1;
      b2[i] = (x * 0.5 + y * 0.866 + (vnoise(xs * 0.01, ysc * 0.01, 22) - 0.5) * 6 * sc) / s2;
      b3[i] = (x * 0.866 - y * 0.5) / s3;
      // Ink left in the plate after wiping: a faint, uneven film.
      const ex = Math.min(x, W - 1 - x) / W;
      const ey = Math.min(y, H - 1 - y) / H;
      const edge = Math.max(0, 1 - Math.min(ex * 9, ey * 4));
      plate[i] = 1 - 0.035 * vnoise(xs * 0.008, ysc * 0.02, 23) - 0.025 * edge - 0.012 * ihash(x, y, 24);
    }
  }
  etchCache = { W, H, horizonY, b1, b2, b3, plate, lum: new Float32Array(n), s1, s2, s3 };
  return etchCache;
}

const ETCH_PAPER = rgb('#efe6d2');
const ETCH_INK = rgb('#2a211d');
const SCRATCH_GROUND = rgb('#16141b');
const SCRATCH_LINE = rgb('#ece1c9');

function cover(e: number, w: number, s: number): number {
  // e: distance from line center in [0,1] of the period, w: half-width in the same units.
  return clamp01((w - e) * s * 0.5 + 0.5);
}

export function applyEtching(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  W: number,
  H: number,
  horizonY: number,
  isLight: boolean
): void {
  const c = getEtchCache(W, H, horizonY);
  const { lum, b1, b2, b3, plate, s1, s2, s3 } = c;
  const W4 = W * 4;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) << 2;
      const xm = x > 0 ? o - 4 : o;
      const xp = x < W - 1 ? o + 4 : o;
      const ym = y > 0 ? o - W4 : o;
      const yp = y < H - 1 ? o + W4 : o;
      const s =
        (src[o] + src[xm] + src[xp] + src[ym] + src[yp]) * 0.299 +
        (src[o + 1] + src[xm + 1] + src[xp + 1] + src[ym + 1] + src[yp + 1]) * 0.587 +
        (src[o + 2] + src[xm + 2] + src[xp + 2] + src[ym + 2] + src[yp + 2]) * 0.114;
      lum[y * W + x] = s / 1275;
    }
  }

  const paper = isLight ? ETCH_PAPER : SCRATCH_GROUND;
  const ink = isLight ? ETCH_INK : SCRATCH_LINE;
  for (let i = 0; i < W * H; i++) {
    const L = lum[i];
    const t = isLight ? clamp01((1 - L - 0.05) / 0.85) : clamp01(Math.pow(clamp01((L - 0.06) / 0.72), 0.85));
    // Lines swell with tone and bend where the image changes, like a burin following form.
    const p1 = b1[i] + L * 0.9;
    const d1 = Math.abs(p1 - Math.floor(p1) - 0.5) * 2;
    let cov = cover(d1, Math.max(0.05, Math.min(0.92, t * 1.08)), s1);
    // Scratchboard is cut in parallel strokes; only the paper plate gets crosshatching.
    if (isLight && t > 0.44) {
      const p2 = b2[i];
      const d2 = Math.abs(p2 - Math.floor(p2) - 0.5) * 2;
      const c2 = cover(d2, Math.min(0.8, (t - 0.44) * 1.4), s2);
      cov = 1 - (1 - cov) * (1 - c2);
    }
    if (isLight && t > 0.72) {
      const p3 = b3[i];
      const d3 = Math.abs(p3 - Math.floor(p3) - 0.5) * 2;
      const c3 = cover(d3, Math.min(0.7, (t - 0.72) * 1.7), s3);
      cov = 1 - (1 - cov) * (1 - c3);
    }
    const pt = plate[i];
    const o = i << 2;
    dst[o] = paper[0] * pt + (ink[0] - paper[0] * pt) * cov;
    dst[o + 1] = paper[1] * pt + (ink[1] - paper[1] * pt) * cov;
    dst[o + 2] = paper[2] * pt + (ink[2] - paper[2] * pt) * cov;
    dst[o + 3] = 255;
  }
}

/** Prints the plate on the page: margin, plate mark, image, and caption. */
export function drawEtchingPlate(
  ctx: CanvasRenderingContext2D,
  work: HTMLCanvasElement,
  cw: number,
  ch: number,
  dpr: number,
  isLight: boolean,
  focalX: number,
  focalY: number
): void {
  const page = isLight ? '#F6EFE6' : '#2D2424';
  ctx.fillStyle = page;
  ctx.fillRect(0, 0, cw, ch);

  const compact = cw / dpr < 640;
  const m = Math.round((compact ? 10 : 18) * dpr);
  const cap = Math.round((compact ? 20 : 30) * dpr);
  const ix = m;
  const iy = m;
  const iw = cw - m * 2;
  const ih = ch - m - cap;

  // Plate mark: the recess the copper plate pressed into the paper.
  const pm = Math.round(m * 0.5);
  ctx.fillStyle = isLight ? 'rgba(120, 98, 80, 0.06)' : 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(ix - pm, iy - pm, iw + pm * 2, ih + pm * 2 + cap * 0.62);
  ctx.lineWidth = Math.max(1, dpr * 0.75);
  ctx.strokeStyle = isLight ? 'rgba(110, 88, 72, 0.35)' : 'rgba(0, 0, 0, 0.5)';
  ctx.strokeRect(ix - pm + 0.5, iy - pm + 0.5, iw + pm * 2 - 1, ih + pm * 2 + cap * 0.62 - 1);
  ctx.strokeStyle = isLight ? 'rgba(255, 255, 255, 0.55)' : 'rgba(156, 129, 129, 0.16)';
  ctx.strokeRect(ix - pm + 0.5 + dpr, iy - pm + 0.5 + dpr, iw + pm * 2 - 1, ih + pm * 2 + cap * 0.62 - 1);

  const srcAspect = work.width / work.height;
  let dw = iw;
  let dh = iw / srcAspect;
  if (dh < ih) {
    dh = ih;
    dw = ih * srcAspect;
  }
  const dx = ix - (dw - iw) * (compact ? 0.45 : focalX);
  const dy = iy - (dh - ih) * focalY;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iw, ih);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(work, dx, dy, dw, dh);
  ctx.restore();
  ctx.strokeStyle = isLight ? 'rgba(42, 33, 29, 0.85)' : 'rgba(236, 225, 201, 0.55)';
  ctx.lineWidth = Math.max(1, dpr);
  ctx.strokeRect(ix + 0.5, iy + 0.5, iw - 1, ih - 1);

  const ink = isLight ? 'rgba(70, 55, 54, 0.9)' : 'rgba(156, 129, 129, 0.95)';
  const ty = iy + ih + cap * 0.56;
  ctx.fillStyle = ink;
  ctx.textBaseline = 'middle';
  const serif = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.font = `italic ${Math.round((compact ? 10 : 12.5) * dpr)}px ${serif}`;
  ctx.fillText('Mount Rainier, from Puget Sound.', cw / 2, ty);
  if (!compact) {
    ctx.font = `${Math.round(9.5 * dpr)}px ${serif}`;
    ctx.textAlign = 'left';
    ctx.fillText('DRAWN & ENGRAVED BY A. MAREK', ix, ty);
    ctx.textAlign = 'right';
    ctx.fillText('SEATTLE, W.T.', ix + iw, ty);
  }
}

/* ------------------------------------------------------------------------ */
/* Divisionism                                                               */
/* ------------------------------------------------------------------------ */

// Signac's pure pigments plus their tints; every mixed color is made from two of these.
const SIGNAC_HEX = [
  '#131531', '#202867', '#30439c', '#4b6cc2', '#86a8de', '#c4d4ef',
  '#45307a', '#744ca1', '#ab7bc4', '#d9a9d4', '#bf456a', '#e5725a',
  '#f29b4b', '#f5c75e', '#fae6a0', '#fff8e6', '#1d5a58', '#368b78', '#8cc6a6',
  '#2a1f36', '#8c5f8e', '#d48e7c',
];
const SIGNAC = SIGNAC_HEX.map(rgb);
let signacLut: Uint8Array | null = null;
let liftLut: Uint8Array | null = null;

interface DabGrid {
  cw: number;
  ch: number;
  n: number;
  x: Float32Array;
  y: Float32Array;
  w: Float32Array;
  h: Float32Array;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
  cos: Float32Array;
  sin: Float32Array;
  fine: boolean[];
}
let dabGrid: DabGrid | null = null;

function getDabGrid(cw: number, ch: number): DabGrid {
  if (dabGrid && dabGrid.cw === cw && dabGrid.ch === ch) return dabGrid;
  const xs: number[] = [];
  const ys: number[] = [];
  const ws: number[] = [];
  const hs: number[] = [];
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const as: number[] = [];
  const fine: boolean[] = [];
  const add = (cell: number, isFine: boolean, seed: number) => {
    const rowH = cell * 0.78;
    const rows = Math.ceil(ch / rowH) + 1;
    const cols = Math.ceil(cw / cell) + 1;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const h1 = ihash(i, j, seed);
        const h2 = ihash(i, j, seed + 1);
        const h3 = ihash(i, j, seed + 2);
        xs.push((i + (j & 1) * 0.5 + (h1 - 0.5) * 0.5) * cell);
        ys.push((j + (h2 - 0.5) * 0.45) * rowH);
        ws.push(cell * (0.95 + h3 * 0.35));
        hs.push(cell * (0.78 + h1 * 0.22));
        as.push((ihash(i, j, seed + 4) - 0.5) * 0.7);
        rs.push(ihash(i, j, seed + 3) - 0.5);
        gs.push(ihash(i, j, seed + 5) - 0.5);
        bs.push(ihash(i, j, seed + 6) - 0.5);
        fine.push(isFine);
      }
    }
  };
  const cell = Math.max(5, Math.round(cw / 190));
  add(cell, false, 31);
  add(Math.max(3, Math.round(cell * 0.5)), true, 41);
  dabGrid = {
    cw,
    ch,
    n: xs.length,
    x: Float32Array.from(xs),
    y: Float32Array.from(ys),
    w: Float32Array.from(ws),
    h: Float32Array.from(hs),
    r: Float32Array.from(rs),
    g: Float32Array.from(gs),
    b: Float32Array.from(bs),
    cos: Float32Array.from(as.map(Math.cos)),
    sin: Float32Array.from(as.map(Math.sin)),
    fine,
  };
  return dabGrid;
}

export function drawPointillist(
  ctx: CanvasRenderingContext2D,
  src: Uint8ClampedArray,
  W: number,
  H: number,
  drawX: number,
  drawY: number,
  drawW: number,
  drawH: number,
  cw: number,
  ch: number,
  isLight: boolean
): void {
  if (!signacLut) signacLut = buildIndexLUT(SIGNAC);
  if (!liftLut) {
    liftLut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) liftLut[v] = Math.round(255 * Math.pow(v / 255, 0.8));
  }
  const lut = signacLut;
  const lift = liftLut;
  const grid = getDabGrid(cw, ch);
  ctx.fillStyle = isLight ? '#efe7d6' : '#181630';
  ctx.fillRect(0, 0, cw, ch);

  const sx = W / drawW;
  const sy = H / drawH;
  const sat = isLight ? 1.3 : 1.35;
  // Each dab jitters its target color before picking the nearest pigment, so a
  // region becomes a mix of the few pigments around its color: optical mixing.
  const amp = isLight ? 70 : 50;
  for (let k = 0; k < grid.n; k++) {
    const px = grid.x[k];
    const py = grid.y[k];
    let ix = ((px - drawX) * sx) | 0;
    let iy = ((py - drawY) * sy) | 0;
    ix = ix < 0 ? 0 : ix >= W ? W - 1 : ix;
    iy = iy < 0 ? 0 : iy >= H ? H - 1 : iy;
    const o = (iy * W + ix) << 2;
    const ox = ix > 0 && ix < W - 1 ? 4 : 0;
    const oy = iy > 0 && iy < H - 1 ? W * 4 : 0;
    let r = (src[o] * 2 + src[o - ox] + src[o + ox] + src[o - oy] + src[o + oy]) / 6;
    let g = (src[o + 1] * 2 + src[o + 1 - ox] + src[o + 1 + ox] + src[o + 1 - oy] + src[o + 1 + oy]) / 6;
    let b = (src[o + 2] * 2 + src[o + 2 - ox] + src[o + 2 + ox] + src[o + 2 - oy] + src[o + 2 + oy]) / 6;
    const Y = r * 0.299 + g * 0.587 + b * 0.114;
    // The fine pass only adds detail where something bright needs it: lamps, windows, glints.
    if (grid.fine[k] && Y < 150) continue;
    r = Y + (r - Y) * sat;
    g = Y + (g - Y) * sat;
    b = Y + (b - Y) * sat;
    r = lift[r < 0 ? 0 : r > 255 ? 255 : r | 0] + grid.r[k] * amp;
    g = lift[g < 0 ? 0 : g > 255 ? 255 : g | 0] + grid.g[k] * amp;
    b = lift[b < 0 ? 0 : b > 255 ? 255 : b | 0] + grid.b[k] * amp;
    r = r < 0 ? 0 : r > 255 ? 255 : r;
    g = g < 0 ? 0 : g > 255 ? 255 : g;
    b = b < 0 ? 0 : b > 255 ? 255 : b;
    const pick = lut[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)];
    ctx.fillStyle = SIGNAC_HEX[pick];
    // A tilted rectangular tessera, as Signac laid them.
    const ax = grid.cos[k] * grid.w[k] * 0.5;
    const ay = grid.sin[k] * grid.w[k] * 0.5;
    const bx = -grid.sin[k] * grid.h[k] * 0.5;
    const by = grid.cos[k] * grid.h[k] * 0.5;
    ctx.beginPath();
    ctx.moveTo(px - ax - bx, py - ay - by);
    ctx.lineTo(px + ax - bx, py + ay - by);
    ctx.lineTo(px + ax + bx, py + ay + by);
    ctx.lineTo(px - ax + bx, py - ay + by);
    ctx.fill();
  }
}
