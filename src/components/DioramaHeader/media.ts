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
  woodblock: [640, 230],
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
  const cell = Math.max(4, Math.round(cw / 230));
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
  const sat = isLight ? 1.2 : 1.25;
  // Each dab jitters its target color before picking the nearest pigment, so a
  // region becomes a mix of the few pigments around its color: optical mixing.
  const amp = isLight ? 30 : 22;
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
