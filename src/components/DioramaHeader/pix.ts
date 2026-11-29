/**
 * A small pixel-art runtime shared by the pixel header scenes.
 *
 * Scenes paint into one low-resolution buffer (W by H) with dithered colour
 * ramps, mark glowing pixels in a mask, and then present() scales the buffer
 * up with hard edges and finishes it with bloom, a vignette, a lift and grain.
 */

export const W = 576;
export const H = 180;
export const TAU = Math.PI * 2;

/* ----------------------------------------------------------------- colour */

export const pk = (r: number, g: number, b: number) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
export const C = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return pk((n >> 16) & 255, (n >> 8) & 255, n & 255);
};
export const R = (a: string[]) => a.map(C);
export function mixc(a: number, b: number, f: number): number {
  const fi = Math.max(0, Math.min(256, (f * 256 + 0.5) | 0));
  const gi = 256 - fi;
  const r = ((a & 255) * gi + (b & 255) * fi) >> 8;
  const g = (((a >>> 8) & 255) * gi + ((b >>> 8) & 255) * fi) >> 8;
  const bl = (((a >>> 16) & 255) * gi + ((b >>> 16) & 255) * fi) >> 8;
  return pk(r, g, bl);
}

/* ------------------------------------------------------------------ noise */

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export function hash2(x: number, y: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
export function noise2(x: number, y: number): number {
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
export const thr = (x: number, y: number) => BAYER[((y & 3) << 2) | (x & 3)] * 0.75 + hash2(x, y) * 0.25;

/* ----------------------------------------------------------------- buffer */

const lo = typeof document !== 'undefined' ? document.createElement('canvas') : null;
let lctx: CanvasRenderingContext2D;
let img: ImageData;
export let buf: Uint32Array;
export let gl: Uint8Array;
let glc: HTMLCanvasElement;
let gctx: CanvasRenderingContext2D;
let gimg: ImageData;
let gbuf: Uint32Array;
const blurs: HTMLCanvasElement[] = [];
const grains: HTMLCanvasElement[] = [];

export function init() {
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

export function put(x: number, y: number, c: number, g = 0) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = y * W + x;
  buf[i] = c;
  gl[i] = g;
}
export function dith(x: number, y: number, v: number, ramp: number[]): number {
  const n = ramp.length - 1;
  v = clamp(v, 0, n);
  const i = Math.floor(v);
  return i < n && v - i > thr(x, y) ? ramp[i + 1] : ramp[i];
}
export function line(x0: number, y0: number, x1: number, y1: number, c: number, g = 0) {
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
export function ellipse(cx: number, cy: number, rx: number, ry: number, c: number, g = 0) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) put(x, y, c, g);
    }
  }
}
export function polygon(pts: Array<[number, number]>, c: number) {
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

/** Finishing passes a scene picks for each theme. */
export interface Post {
  vignette: string;
  vigAmt: number;
  lift: string;
  grain: number;
  glow: [number, number];
  /** The page colour under the header; the bottom edge fades into it so no crop leaves a seam. */
  page?: string;
}

/**
 * The host's clock wraps every minute; this keeps a scene's own time running
 * so long cycles never jump.
 */
export function continuousClock(): (tSec: number) => number {
  let base = 0;
  let last = -1;
  return (tSec) => {
    if (tSec < last - 1) base += last - tSec + 1 / 30;
    last = tSec;
    return base + tSec;
  };
}

/** Scales the buffer to cover ctx (cw by ch device pixels), keeping focusX in view, and finishes it. */
export function present(ctx: CanvasRenderingContext2D, cw: number, ch: number, t: number, P: Post, focusX: number): void {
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

  // Cover the canvas, keeping the focus in view on narrow screens.
  const k = Math.max(cw / W, ch / H);
  const dw = W * k;
  const dh = H * k;
  const dx = Math.min(0, Math.max(cw - dw, cw / 2 - focusX * k));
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

  if (P.page) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const fade = ctx.createLinearGradient(0, ch * 0.8, 0, ch);
    fade.addColorStop(0, `${P.page}00`);
    fade.addColorStop(0.7, `${P.page}99`);
    fade.addColorStop(1, P.page);
    ctx.fillStyle = fade;
    ctx.fillRect(0, ch * 0.8, cw, ch * 0.2);
  }
  ctx.restore();
}
