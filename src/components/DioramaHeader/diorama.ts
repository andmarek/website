/**
 * Puget Dusk / Puget Morning — Procedural Atmospheric Diorama Engine for andmarek.com
 *
 * Zero-dependency 2D Canvas diorama supporting both Dark ('dark' — Puget Dusk)
 * and Light ('light' — Puget Morning) themes, plus 5 artistic styles:
 *   - 'oil'        : Oil on woven linen canvas (edge-preserving Kuwahara + impasto brushwork)
 *   - 'watercolor' : Wet-on-wet watercolor washes on cold-press cotton paper
 *   - 'riso'       : Posterized woodblock / risograph (harmonic 22-color LUT + stipple)
 *   - 'pixel'      : Crisp 4x4 Bayer-dithered pixel art
 *   - 'mist'       : Smooth atmospheric continuous-tone painting
 */

import {
  MEDIA_FPS,
  MEDIA_WORK_SIZE,
  drawPointillist,
  isMediaStyle,
  type MediaStyle,
} from './media';
import { drawWoodblock } from './woodblock';
import { drawAlki } from './alki';
import { drawKerryPark } from './rain';
import { drawEngraving } from './engraving';
import { drawPanorama } from './panorama';

export type DioramaStyle = 'panorama' | 'kerry' | 'alki' | 'oil' | 'watercolor' | 'riso' | 'pixel' | 'mist' | MediaStyle;
export type DioramaWeather = 'twilight' | 'drizzle';
export type DioramaTheme = 'dark' | 'light';

export interface DioramaOptions {
  style?: DioramaStyle;
  weather?: DioramaWeather;
  theme?: DioramaTheme;
  fps?: number;
  focalX?: number;
  focalY?: number;
  paused?: boolean;
}

export interface DioramaController {
  setStyle: (nextStyle: DioramaStyle) => void;
  setWeather: (nextWeather: DioramaWeather) => void;
  setTheme: (nextTheme: DioramaTheme) => void;
  setPaused: (paused: boolean) => void;
  renderOnce: () => void;
  destroy: () => void;
}

export const ANDMAREK_TOKENS = {
  raisinBlack: '#2D2424',
  lightParchment: '#F6EFE6',
  vanDyke: '#453636',
  wenge: '#725A5A',
  cinereous: '#9C8181',
  chineseViolet: '#756D94',
  champagnePink: '#DCC9BC',
  papayaWhip: '#FFE9C7',
} as const;

const RISO_DARK_PALETTE_HEX = [
  '#1F191C', '#2D2424', '#372B2E', '#453636',
  '#2E293B', '#3E3750', '#524A69', '#645B7E', '#756D94',
  '#594649', '#725A5A', '#876C6E', '#9C8181',
  '#A5796D', '#BA8064', '#C9967D', '#D4AE9B', '#DCC9BC',
  '#E7BC96', '#F4D3AC', '#FFE9C7', '#FFF6E8',
];

const RISO_LIGHT_PALETTE_HEX = [
  '#26332E', '#33443D', '#43574E', '#576C62', '#708479',
  '#4E5D6D', '#62758A', '#7A90A6', '#95A9BC', '#B3C1CC',
  '#6E574D', '#8C7266', '#A99080', '#C4AF9C',
  '#D4C8BA', '#DFD8CC', '#E8DFD1', '#F0E6D7',
  '#F6EFE6', '#F9EBD6', '#FDF5E6', '#FFFBF2',
];

const TAU = Math.PI * 2;
const LOOP_DURATION = 60;

const BAYER4 = new Float32Array(
  [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5)
);

interface PaperTile {
  canvas: HTMLCanvasElement;
  size: number;
  heightField: Float32Array;
}

interface OilDab {
  x: number;
  y: number;
  xi: number;
  yi: number;
  x1i: number;
  y1i: number;
  x2i: number;
  y2i: number;
  angle: number;
  len: number;
  thick: number;
  highlight: boolean;
  alpha: number;
}

interface SceneAssets {
  W: number;
  H: number;
  theme: DioramaTheme;
  horizonY: number;
  waterBottomY: number;
  sunX: number;
  sunY: number;
  scaleW: number;
  scaleH: number;
  skyCanvas: HTMLCanvasElement;
  mountainCanvas: HTMLCanvasElement;
  landCanvas: HTMLCanvasElement;
  workCanvas: HTMLCanvasElement;
  workCtx: CanvasRenderingContext2D;
  scratchImage: ImageData;
  glowCanvas: HTMLCanvasElement;
  glowCtx: CanvasRenderingContext2D;
  stars: Array<{ x: number; y: number; size: number; phase: number; speed: number; alpha: number }>;
  skylineWindows: Array<{ x: number; y: number; phase: number; warmth: number }>;
  houseWindows: Array<{ x: number; y: number; w: number; h: number; phase: number }>;
  spaceNeedleBeacon: { x: number; y: number; saucerY: number };
  lamps: Array<{ x: number; y: number; baseY: number }>;
  clouds: Array<{ x0: number; y: number; w: number; h: number; speed: number; puffs: number }>;
  mistBands: Array<{ x0: number; y: number; w: number; h: number; speed: number; alpha: number }>;
  motes: Array<{ x0: number; y0: number; ampX: number; ampY: number; phase: number; freq: number }>;
  rain: Array<{ x0: number; y0: number; len: number; speed: number; alpha: number }>;
  grass: Array<{ x: number; y: number; h: number; lean: number; phase: number }>;
  oilDabs: OilDab[];
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function hash2(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function noise1D(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = smoothstep(x - i);
  return hash1(i + seed * 97.3) * (1 - f) + hash1(i + 1 + seed * 97.3) * f;
}

function fbm1D(x: number, octaves = 4, seed = 0): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    val += noise1D(x * freq, seed + o * 13.7) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return val / norm;
}

function noise2D(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = smoothstep(x - xi);
  const yf = smoothstep(y - yi);
  const v00 = hash2(xi, yi);
  const v10 = hash2(xi + 1, yi);
  const v01 = hash2(xi, yi + 1);
  const v11 = hash2(xi + 1, yi + 1);
  return (v00 * (1 - xf) + v10 * xf) * (1 - yf) + (v01 * (1 - xf) + v11 * xf) * yf;
}

function buildPaletteLUT(hexColors: string[]): Uint32Array {
  const palette = hexColors.map(hexToRgb);
  const lut = new Uint32Array(32 * 32 * 32);

  for (let r5 = 0; r5 < 32; r5++) {
    const r = (r5 << 3) | (r5 >> 2);
    for (let g5 = 0; g5 < 32; g5++) {
      const g = (g5 << 3) | (g5 >> 2);
      for (let b5 = 0; b5 < 32; b5++) {
        const b = (b5 << 3) | (b5 >> 2);
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < palette.length; i++) {
          const pr = palette[i][0];
          const pg = palette[i][1];
          const pb = palette[i][2];
          const rm = (r + pr) * 0.5;
          const dr = r - pr;
          const dg = g - pg;
          const db = b - pb;
          const dist = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
        const cr = palette[bestIdx][0];
        const cg = palette[bestIdx][1];
        const cb = palette[bestIdx][2];
        lut[(r5 << 10) | (g5 << 5) | b5] = (255 << 24) | (cb << 16) | (cg << 8) | cr;
      }
    }
  }
  return lut;
}

function buildGrainFrames(w: number, h: number, count = 6): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  for (let f = 0; f < count; f++) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    const data = img.data;
    for (let i = 0; i < w * h; i++) {
      const n = hash1(i * 0.713 + f * 9187.3);
      const v = n > 0.5 ? 255 : 0;
      const a = Math.floor(Math.abs(n - 0.5) * 2 * 40);
      const idx = i * 4;
      data[idx] = v;
      data[idx + 1] = Math.max(0, v - 8);
      data[idx + 2] = Math.max(0, v - 18);
      data[idx + 3] = a;
    }
    ctx.putImageData(img, 0, 0);
    frames.push(c);
  }
  return frames;
}

function buildLinenCanvasTile(size = 192): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const pitch = 6;

  for (let y = 0; y < size; y++) {
    const ty = Math.floor(y / pitch);
    const weftSlub = 0.82 + 0.36 * hash1(ty * 3.17 + 7);
    const weftPhase = ((y % pitch) / pitch) * TAU;
    for (let x = 0; x < size; x++) {
      const tx = Math.floor(x / pitch);
      const warpSlub = 0.82 + 0.36 * hash1(tx * 2.91 + 13);
      const warpPhase = ((x % pitch) / pitch) * TAU;

      const cell = (tx + ty) & 1;
      const warpH = (0.5 + 0.5 * Math.sin(warpPhase)) * warpSlub;
      const weftH = (0.5 + 0.5 * Math.sin(weftPhase)) * weftSlub;
      const thread = cell ? warpH * 0.78 + weftH * 0.22 : weftH * 0.78 + warpH * 0.22;

      const bevel = Math.cos(warpPhase - 0.8) * 0.14 + Math.cos(weftPhase - 0.8) * 0.14;
      const fiber = (hash2(x * 0.5, y * 0.5) - 0.5) * 0.16;
      const val = clampByte(128 + (thread - 0.5) * 112 + bevel * 48 + fiber * 42);
      const idx = (y * size + x) * 4;
      d[idx] = val;
      d[idx + 1] = clampByte(val - 3);
      d[idx + 2] = clampByte(val - 8);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildColdPressPaperTile(size = 160): PaperTile {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n1 = noise2D(x * 0.16, y * 0.16);
      const n2 = noise2D(x * 0.42 + 19, y * 0.42 + 11);
      const n3 = hash2(x, y);
      const tooth = n1 * 0.52 + n2 * 0.34 + n3 * 0.14;
      heightField[y * size + x] = tooth;

      const v = clampByte(142 + (tooth - 0.5) * 95);
      const idx = (y * size + x) * 4;
      d[idx] = clampByte(v + 6);
      d[idx + 1] = clampByte(v + 2);
      d[idx + 2] = clampByte(v - 6);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas: c, size, heightField };
}

function buildOilBrushField(W: number, H: number, horizonY: number): OilDab[] {
  const dabs: OilDab[] = [];
  const count = 1650;
  for (let i = 0; i < count; i++) {
    const nx = hash1(i * 19.73 + 3.1);
    const ny = hash1(i * 41.29 + 7.7);
    if (Math.hypot(nx - 0.195, ny - 0.215) < 0.045) continue;

    const x = nx * W;
    const y = ny * H;

    let angle = (hash1(i * 7.31) - 0.5) * 0.16;
    let len = 5 + hash1(i * 13.17) * 8;
    let thick = 1.5 + hash1(i * 29.11) * 2.2;

    if (y < horizonY) {
      const dxR = nx - 0.67;
      if (Math.abs(dxR) < 0.18 && y > horizonY - H * 0.35) {
        angle = (dxR < 0 ? -0.58 : 0.58) + (hash1(i * 5.3) - 0.5) * 0.22;
        len = 4.5 + hash1(i * 17.9) * 7.0;
        thick = 1.5 + hash1(i * 23.3) * 1.9;
      } else {
        angle = (hash1(i * 11.7) - 0.5) * 0.10;
        len = 9 + hash1(i * 31.3) * 14;
        thick = 1.9 + hash1(i * 37.7) * 2.8;
      }
    } else if (y < H * 0.80) {
      angle = (hash1(i * 3.91) - 0.5) * 0.05;
      len = 7 + hash1(i * 21.1) * 12;
      thick = 1.3 + hash1(i * 15.7) * 1.8;
    } else {
      angle = (hash1(i * 9.13) - 0.5) * 0.65;
      len = 4 + hash1(i * 19.3) * 6.0;
      thick = 1.4 + hash1(i * 27.1) * 1.9;
    }

    if (nx > 0.20 && nx < 0.44 && ny > 0.36 && ny < 0.60) {
      len *= 0.45;
      thick *= 0.6;
    }

    const dxEnd = Math.cos(angle) * len * 0.48;
    const dyEnd = Math.sin(angle) * len * 0.48;

    dabs.push({
      x,
      y,
      xi: Math.min(W - 1, Math.max(0, Math.round(x))),
      yi: Math.min(H - 1, Math.max(0, Math.round(y))),
      x1i: Math.min(W - 1, Math.max(0, Math.round(x - dxEnd))),
      y1i: Math.min(H - 1, Math.max(0, Math.round(y - dyEnd))),
      x2i: Math.min(W - 1, Math.max(0, Math.round(x + dxEnd))),
      y2i: Math.min(H - 1, Math.max(0, Math.round(y + dyEnd))),
      angle,
      len,
      thick,
      highlight: hash1(i * 53.7) > 0.35,
      alpha: 0.44 + hash1(i * 67.3) * 0.32,
    });
  }
  return dabs;
}

function applyOilFilter(
  srcData: Uint8ClampedArray,
  dstData: Uint8ClampedArray,
  W: number,
  H: number,
  isLight: boolean
): void {
  const pivot = isLight ? 148 : 118;
  const sat = isLight ? 1.09 : 1.14;
  const contrast = isLight ? 1.04 : 1.07;

  for (let y = 0; y < H; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < H - 1 ? y + 1 : H - 1;
    const rowM = ym * W;
    const row0 = y * W;
    const rowP = yp * W;

    for (let x = 0; x < W; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < W - 1 ? x + 1 : W - 1;

      let bestVar = 1e12;
      let maxVar = 0;
      let bestR = 0;
      let bestG = 0;
      let bestB = 0;

      for (let q = 0; q < 4; q++) {
        const xa = (q & 1) === 0 ? xm : x;
        const xb = (q & 1) === 0 ? x : xp;
        const ra = q < 2 ? rowM : row0;
        const rb = q < 2 ? row0 : rowP;

        let p = (ra + xa) << 2;
        const r0 = srcData[p], g0 = srcData[p + 1], b0 = srcData[p + 2];
        const l0 = r0 * 0.299 + g0 * 0.587 + b0 * 0.114;

        p = (ra + xb) << 2;
        const r1 = srcData[p], g1 = srcData[p + 1], b1 = srcData[p + 2];
        const l1 = r1 * 0.299 + g1 * 0.587 + b1 * 0.114;

        p = (rb + xa) << 2;
        const r2 = srcData[p], g2 = srcData[p + 1], b2 = srcData[p + 2];
        const l2 = r2 * 0.299 + g2 * 0.587 + b2 * 0.114;

        p = (rb + xb) << 2;
        const r3 = srcData[p], g3 = srcData[p + 1], b3 = srcData[p + 2];
        const l3 = r3 * 0.299 + g3 * 0.587 + b3 * 0.114;

        const meanL = (l0 + l1 + l2 + l3) * 0.25;
        const variance = (l0 * l0 + l1 * l1 + l2 * l2 + l3 * l3) * 0.25 - meanL * meanL;
        if (variance > maxVar) maxVar = variance;
        if (variance < bestVar) {
          bestVar = variance;
          bestR = (r0 + r1 + r2 + r3) * 0.25;
          bestG = (g0 + g1 + g2 + g3) * 0.25;
          bestB = (b0 + b1 + b2 + b3) * 0.25;
        }
      }

      const cIdx = (row0 + x) << 2;
      const keepDetail = Math.min(0.62, maxVar / 1800);
      const mr = bestR * (1 - keepDetail) + srcData[cIdx] * keepDetail;
      const mg = bestG * (1 - keepDetail) + srcData[cIdx + 1] * keepDetail;
      const mb = bestB * (1 - keepDetail) + srcData[cIdx + 2] * keepDetail;

      const lum = mr * 0.299 + mg * 0.587 + mb * 0.114;
      dstData[cIdx] = clampByte(((lum + (mr - lum) * sat) - pivot) * contrast + pivot + 2);
      dstData[cIdx + 1] = clampByte(((lum + (mg - lum) * sat) - pivot) * contrast + pivot + 1);
      dstData[cIdx + 2] = clampByte(((lum + (mb - lum) * sat) - pivot) * contrast + pivot - 1);
      dstData[cIdx + 3] = 255;
    }
  }
}

function applyWatercolorFilter(
  srcData: Uint8ClampedArray,
  dstData: Uint8ClampedArray,
  W: number,
  H: number,
  paper: PaperTile,
  isLight: boolean
): void {
  const pSize = paper.size;
  const pHeight = paper.heightField;

  for (let y = 0; y < H; y++) {
    const py = y % pSize;
    for (let x = 0; x < W; x++) {
      const px = x % pSize;
      const tooth = pHeight[py * pSize + px];

      const ox = tooth > 0.62 ? 1 : tooth < 0.38 ? -1 : 0;
      const oy = pHeight[((py + 37) % pSize) * pSize + ((px + 53) % pSize)] > 0.62 ? 1 : 0;
      const sx = Math.min(W - 1, Math.max(0, x + ox));
      const sy = Math.min(H - 1, Math.max(0, y + oy));

      const xm = sx > 0 ? sx - 1 : 0;
      const xp = sx < W - 1 ? sx + 1 : W - 1;
      const sym = sy > 0 ? sy - 1 : 0;
      const syp = sy < H - 1 ? sy + 1 : H - 1;

      const cIdx = (sy * W + sx) << 2;
      const lIdx = (sy * W + xm) << 2;
      const rIdx = (sy * W + xp) << 2;
      const uIdx = (sym * W + sx) << 2;
      const dIdx = (syp * W + sx) << 2;

      let r = srcData[cIdx] * 0.44 + (srcData[lIdx] + srcData[rIdx] + srcData[uIdx] + srcData[dIdx]) * 0.14;
      let g = srcData[cIdx + 1] * 0.44 + (srcData[lIdx + 1] + srcData[rIdx + 1] + srcData[uIdx + 1] + srcData[dIdx + 1]) * 0.14;
      let b = srcData[cIdx + 2] * 0.44 + (srcData[lIdx + 2] + srcData[rIdx + 2] + srcData[uIdx + 2] + srcData[dIdx + 2]) * 0.14;

      const lumL = srcData[lIdx] * 0.3 + srcData[lIdx + 1] * 0.59 + srcData[lIdx + 2] * 0.11;
      const lumR = srcData[rIdx] * 0.3 + srcData[rIdx + 1] * 0.59 + srcData[rIdx + 2] * 0.11;
      const lumU = srcData[uIdx] * 0.3 + srcData[uIdx + 1] * 0.59 + srcData[uIdx + 2] * 0.11;
      const lumD = srcData[dIdx] * 0.3 + srcData[dIdx + 1] * 0.59 + srcData[dIdx + 2] * 0.11;
      const edge = Math.min(1, (Math.abs(lumR - lumL) + Math.abs(lumD - lumU)) / 68);

      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const paperShow = Math.pow(lum, 1.3) * (isLight ? 0.22 : 0.14);
      r = r * (1 - paperShow) + 250 * paperShow;
      g = g * (1 - paperShow) + 240 * paperShow;
      b = b * (1 - paperShow) + 225 * paperShow;

      const gran = (tooth - 0.5) * (isLight ? 16 + (1 - lum) * 18 : 18 + (1 - lum) * 16);
      const pool = edge * (isLight ? 20 : 24);

      const outIdx = (y * W + x) << 2;
      dstData[outIdx] = clampByte(r + gran - pool * 0.95);
      dstData[outIdx + 1] = clampByte(g + gran * 0.94 - pool * 1.0);
      dstData[outIdx + 2] = clampByte(b + gran * 0.88 - pool * 0.84);
      dstData[outIdx + 3] = 255;
    }
  }
}

function drawConifer(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  width: number,
  color: string,
  rimColor: string | null,
  rimSide = 1,
  seed = 0
): void {
  const tiers = Math.max(5, Math.floor(height / 3.8));
  ctx.fillStyle = color;

  const trunkW = Math.max(1, width * 0.14);
  ctx.fillRect(x - trunkW * 0.5, baseY - height * 0.25, trunkW, height * 0.3);

  ctx.beginPath();
  ctx.moveTo(x, baseY - height);
  ctx.lineTo(x - width * 0.16, baseY - height * 0.82);
  ctx.lineTo(x + width * 0.16, baseY - height * 0.82);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const yTop = baseY - height * (0.9 - t * 0.72);
    const yBot = yTop + height * (0.14 + t * 0.08);
    const sway = (hash1(seed + i * 3.1) - 0.5) * width * 0.16;
    const wL = width * (0.16 + Math.pow(t, 0.82) * 0.52) * (0.82 + hash1(seed + i * 7.3) * 0.36);
    const wR = width * (0.16 + Math.pow(t, 0.82) * 0.52) * (0.82 + hash1(seed + i * 11.9) * 0.36);
    const droop = height * (0.015 + t * 0.025);

    ctx.beginPath();
    ctx.moveTo(x + sway * 0.4, yTop);
    ctx.lineTo(x - wL, yBot + droop * 0.5);
    ctx.lineTo(x - wL * 0.45, yBot - droop * 0.25);
    ctx.lineTo(x, yBot + droop * 0.35);
    ctx.lineTo(x + wR * 0.45, yBot - droop * 0.25);
    ctx.lineTo(x + wR, yBot + droop * 0.5);
    ctx.closePath();
    ctx.fill();

    if (rimColor && i % 2 === 0 && t < 0.85) {
      ctx.fillStyle = rimColor;
      ctx.beginPath();
      if (rimSide > 0) {
        ctx.moveTo(x + sway * 0.4, yTop);
        ctx.lineTo(x + wR * 0.92, yBot + droop * 0.35);
        ctx.lineTo(x + wR * 0.42, yBot - droop * 0.1);
      } else {
        ctx.moveTo(x + sway * 0.4, yTop);
        ctx.lineTo(x - wL * 0.92, yBot + droop * 0.35);
        ctx.lineTo(x - wL * 0.42, yBot - droop * 0.1);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = color;
    }
  }
}

function rainierElevation(nx: number): number {
  const dx = nx - 0.67;
  if (Math.abs(dx) > 0.24) return 0;

  const apron = Math.exp(-Math.pow(dx / 0.125, 2)) * 0.155;
  const dome = Math.exp(-Math.pow((dx + 0.002) / 0.052, 2)) * 0.140;
  const liberty = Math.exp(-Math.pow((dx + 0.044) / 0.024, 2)) * 0.042;
  const tahoma = Math.exp(-Math.pow((dx - 0.058) / 0.018, 2)) * 0.050;

  const ridgeNoise = (fbm1D(nx * 58, 3, 41) - 0.5) * 0.015 * Math.exp(-Math.pow(dx / 0.115, 2));
  return Math.max(0, apron + dome + liberty + tahoma + ridgeNoise);
}

function createSceneAssets(W: number, H: number, theme: DioramaTheme): SceneAssets {
  const isLight = theme === 'light';
  const horizonY = Math.round(H * 0.58);
  const waterBottomY = Math.round(H * 0.805);
  const sunX = W * 0.575;
  const sunY = horizonY - H * (isLight ? 0.12 : 0.012);
  const scaleH = H / 230;
  const scaleW = W / 640;

  // 1. Sky
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = W;
  skyCanvas.height = H;
  const sctx = skyCanvas.getContext('2d')!;

  const skyGrad = sctx.createLinearGradient(0, 0, 0, horizonY + 10);
  if (isLight) {
    skyGrad.addColorStop(0.0, '#6B829E');
    skyGrad.addColorStop(0.26, '#8CA2B7');
    skyGrad.addColorStop(0.52, '#BAC6CC');
    skyGrad.addColorStop(0.76, '#E2DDD1');
    skyGrad.addColorStop(0.92, '#F5E7D2');
    skyGrad.addColorStop(1.0, '#FFF6E6');
  } else {
    skyGrad.addColorStop(0.0, '#221D2C');
    skyGrad.addColorStop(0.26, '#362F47');
    skyGrad.addColorStop(0.50, '#554B6B');
    skyGrad.addColorStop(0.70, '#7F6A7C');
    skyGrad.addColorStop(0.85, '#B5897C');
    skyGrad.addColorStop(0.95, '#E4B896');
    skyGrad.addColorStop(1.0, '#FFE4BE');
  }
  sctx.fillStyle = skyGrad;
  sctx.fillRect(0, 0, W, horizonY + 12);

  const glowGrad = sctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, W * 0.44);
  if (isLight) {
    glowGrad.addColorStop(0.0, 'rgba(255, 250, 236, 0.96)');
    glowGrad.addColorStop(0.16, 'rgba(252, 232, 200, 0.68)');
    glowGrad.addColorStop(0.45, 'rgba(235, 212, 186, 0.25)');
    glowGrad.addColorStop(1.0, 'rgba(140, 162, 183, 0)');
  } else {
    glowGrad.addColorStop(0.0, 'rgba(255, 233, 199, 0.92)');
    glowGrad.addColorStop(0.18, 'rgba(235, 185, 146, 0.56)');
    glowGrad.addColorStop(0.46, 'rgba(176, 126, 114, 0.22)');
    glowGrad.addColorStop(1.0, 'rgba(54, 47, 71, 0)');
  }
  sctx.fillStyle = glowGrad;
  sctx.fillRect(0, 0, W, horizonY + 14);

  const moonX = W * 0.195;
  const moonY = H * 0.215;
  const moonR = Math.max(3.4, H * 0.022);

  if (isLight) {
    // Soft glowing morning sun orb
    const sunR = Math.max(5.5, H * 0.036);
    sctx.fillStyle = 'rgba(255, 252, 240, 0.92)';
    sctx.beginPath();
    sctx.arc(sunX, sunY, sunR, 0, TAU);
    sctx.fill();
  } else {
    sctx.save();
    const moonHalo = sctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 5.0);
    moonHalo.addColorStop(0, 'rgba(255, 233, 199, 0.26)');
    moonHalo.addColorStop(1, 'rgba(255, 233, 199, 0)');
    sctx.fillStyle = moonHalo;
    sctx.beginPath();
    sctx.arc(moonX, moonY, moonR * 5.0, 0, TAU);
    sctx.fill();

    sctx.fillStyle = '#FFE9C7';
    sctx.beginPath();
    sctx.arc(moonX, moonY, moonR, 0, TAU);
    sctx.fill();
    sctx.fillStyle = '#312A3E';
    sctx.beginPath();
    sctx.arc(moonX - moonR * 0.42, moonY - moonR * 0.16, moonR * 0.92, 0, TAU);
    sctx.fill();
    sctx.restore();
  }

  const stars: SceneAssets['stars'] = [];
  if (!isLight) {
    for (let i = 0; i < 52; i++) {
      const sx = hash1(i * 19.3 + 5) * W;
      const sy = H * 0.07 + hash1(i * 41.7 + 2) * (horizonY * 0.50);
      if (Math.hypot(sx - moonX, sy - moonY) < moonR * 3.8) continue;
      if (sx > W * 0.48 && sy > horizonY * 0.34) continue;
      stars.push({
        x: sx,
        y: sy,
        size: hash1(i * 7.1) > 0.84 ? 1.4 : 0.9,
        phase: hash1(i * 13.3) * TAU,
        speed: 1 + Math.floor(hash1(i * 23.1) * 3),
        alpha: 0.28 + hash1(i * 31.7) * 0.55,
      });
    }
  }

  // 2. Mountains
  const mountainCanvas = document.createElement('canvas');
  mountainCanvas.width = W;
  mountainCanvas.height = H;
  const mctx = mountainCanvas.getContext('2d')!;

  mctx.beginPath();
  mctx.moveTo(0, horizonY + 4);
  for (let x = 0; x <= W; x += 2) {
    const nx = x / W;
    const h = (0.045 + fbm1D(nx * 9.0, 4, 12) * 0.088) * H;
    mctx.lineTo(x, horizonY - h);
  }
  mctx.lineTo(W, horizonY + 4);
  mctx.closePath();
  const farGrad = mctx.createLinearGradient(0, horizonY - H * 0.14, 0, horizonY);
  if (isLight) {
    farGrad.addColorStop(0, '#96A5B4');
    farGrad.addColorStop(1, '#CCD1CD');
  } else {
    farGrad.addColorStop(0, '#6F617D');
    farGrad.addColorStop(1, '#A68382');
  }
  mctx.fillStyle = farGrad;
  mctx.fill();

  const peakBaseY = horizonY - H * 0.008;
  const peakTopY = peakBaseY - H * 0.335;

  mctx.save();
  mctx.beginPath();
  mctx.moveTo(W * 0.43, horizonY + 4);
  for (let x = Math.floor(W * 0.43); x <= Math.ceil(W * 0.91); x++) {
    mctx.lineTo(x, peakBaseY - rainierElevation(x / W) * H);
  }
  mctx.lineTo(W * 0.91, horizonY + 4);
  mctx.closePath();
  mctx.clip();

  const rBody = mctx.createLinearGradient(0, peakTopY, 0, horizonY);
  if (isLight) {
    rBody.addColorStop(0.0, '#92A5BA');
    rBody.addColorStop(0.42, '#7D91A6');
    rBody.addColorStop(0.76, '#9AA8B2');
    rBody.addColorStop(1.0, '#CCCAC1');
  } else {
    rBody.addColorStop(0.0, '#6B5D7C');
    rBody.addColorStop(0.42, '#564A68');
    rBody.addColorStop(0.76, '#756074');
    rBody.addColorStop(1.0, '#AB8680');
  }
  mctx.fillStyle = rBody;
  mctx.fillRect(W * 0.43, peakTopY - 4, W * 0.49, H * 0.38);

  for (let y = Math.floor(peakTopY); y < horizonY; y++) {
    const ty = Math.max(0, (y - peakTopY) / (horizonY - peakTopY));
    for (let x = Math.floor(W * 0.45); x < Math.ceil(W * 0.89); x++) {
      const nx = x / W;
      const surfY = peakBaseY - rainierElevation(nx) * H;
      if (y < surfY) continue;

      const depth = y - surfY;
      const dx = nx - 0.67;
      const fanAngle = dx / (0.045 + ty * 0.16);
      const rib =
        Math.sin(fanAngle * 6.5 + fbm1D(nx * 26, 2, 7) * 2.2) * 0.65 +
        Math.cos(fanAngle * 11.2 - ty * 2.4) * 0.35;
      const snowLine = 0.56 + rib * 0.08 + fbm1D(nx * 20, 2, 99) * 0.08;

      if (ty < snowLine) {
        const sunSide = Math.max(-1, Math.min(1, -dx / 0.065));
        const lit = 0.36 + sunSide * 0.42 + rib * 0.24 - ty * 0.28;
        if (lit > 0.22) {
          const warmAlpha = Math.min(0.95, (lit - 0.18) * 1.18) * (1 - ty * 0.34);
          const isRim = depth < 3.5 && dx < 0.025;
          if (isLight) {
            mctx.fillStyle = isRim
              ? `rgba(255, 253, 246, ${Math.min(0.98, warmAlpha + 0.18)})`
              : `rgba(248, 240, 226, ${warmAlpha})`;
          } else {
            mctx.fillStyle = isRim
              ? `rgba(255, 236, 206, ${Math.min(0.96, warmAlpha + 0.16)})`
              : `rgba(236, 194, 162, ${warmAlpha})`;
          }
          mctx.fillRect(x, y, 1, 1);
        } else if (lit < 0.02) {
          mctx.fillStyle = isLight
            ? `rgba(92, 112, 136, ${Math.min(0.48, (0.04 - lit) * 0.8)})`
            : `rgba(48, 40, 62, ${Math.min(0.55, (0.04 - lit) * 0.9)})`;
          mctx.fillRect(x, y, 1, 1);
        }
      } else if (rib > 0.28 && ty < 0.78) {
        mctx.fillStyle = isLight
          ? `rgba(218, 212, 202, ${(1 - ty) * 0.34})`
          : `rgba(182, 138, 126, ${(1 - ty) * 0.28})`;
        mctx.fillRect(x, y, 1, 1);
      }
    }
  }
  mctx.restore();

  mctx.beginPath();
  mctx.moveTo(0, horizonY + 4);
  for (let x = 0; x <= W; x += 2) {
    const nx = x / W;
    const h = (0.024 + fbm1D(nx * 13.5, 4, 55) * 0.056) * H * (nx > 0.44 ? 1.08 : 0.72);
    mctx.lineTo(x, horizonY - h + 3);
  }
  mctx.lineTo(W, horizonY + 4);
  mctx.closePath();
  const midFoothill = mctx.createLinearGradient(0, horizonY - H * 0.08, 0, horizonY + 4);
  if (isLight) {
    midFoothill.addColorStop(0, '#6B7E7E');
    midFoothill.addColorStop(1, '#8A9894');
  } else {
    midFoothill.addColorStop(0, '#4C3E4F');
    midFoothill.addColorStop(1, '#5D4A54');
  }
  mctx.fillStyle = midFoothill;
  mctx.fill();

  // 3. Mid-Foreground Landscape
  const landCanvas = document.createElement('canvas');
  landCanvas.width = W;
  landCanvas.height = H;
  const lctx = landCanvas.getContext('2d')!;

  const skylineY = horizonY + 2;
  const skylineWindows: SceneAssets['skylineWindows'] = [];
  const cityColor = isLight ? '#576777' : '#392E39';
  const cityMidColor = isLight ? '#6A7A88' : '#463843';

  lctx.fillStyle = isLight ? '#51616D' : '#362B34';
  lctx.beginPath();
  lctx.moveTo(W * 0.08, skylineY + 2);
  for (let x = W * 0.08; x <= W * 0.49; x += 4) {
    const nx = x / W;
    const bump = Math.sin(((nx - 0.08) / 0.41) * Math.PI) * H * 0.022;
    lctx.lineTo(x, skylineY - bump - fbm1D(nx * 28, 2, 18) * 2.5);
  }
  lctx.lineTo(W * 0.49, skylineY + 3);
  lctx.closePath();
  lctx.fill();

  const snX = Math.round(W * 0.228);
  const snBaseY = skylineY - H * 0.015;
  const snH = H * 0.155;
  const snTopY = snBaseY - snH;

  lctx.fillStyle = cityColor;
  lctx.beginPath();
  lctx.moveTo(snX - 4.4 * scaleW, snBaseY);
  lctx.quadraticCurveTo(snX - 1.2 * scaleW, snBaseY - snH * 0.55, snX - 2.4 * scaleW, snTopY + snH * 0.24);
  lctx.lineTo(snX + 2.4 * scaleW, snTopY + snH * 0.24);
  lctx.quadraticCurveTo(snX + 1.2 * scaleW, snBaseY - snH * 0.55, snX + 4.4 * scaleW, snBaseY);
  lctx.closePath();
  lctx.fill();
  lctx.beginPath();
  lctx.ellipse(snX, snTopY + snH * 0.22, 6.8 * scaleW, 1.9 * scaleH, 0, 0, TAU);
  lctx.fill();
  lctx.fillRect(snX - 3.8 * scaleW, snTopY + snH * 0.18, 7.6 * scaleW, 2.2 * scaleH);
  lctx.fillRect(snX - 0.6 * scaleW, snTopY, 1.2 * scaleW, snH * 0.20);

  const spaceNeedleBeacon = { x: snX, y: snTopY, saucerY: snTopY + snH * 0.22 };

  const towers = [
    { rx: 0.268, w: 9, h: 17, style: 'flat' },
    { rx: 0.284, w: 11, h: 25, style: 'step' },
    { rx: 0.302, w: 10, h: 20, style: 'flat' },
    { rx: 0.317, w: 13, h: 34, style: 'columbia' },
    { rx: 0.338, w: 11, h: 27, style: 'flat' },
    { rx: 0.355, w: 9, h: 29, style: 'pyramid' },
    { rx: 0.370, w: 12, h: 22, style: 'flat' },
    { rx: 0.389, w: 10, h: 17, style: 'step' },
    { rx: 0.406, w: 11, h: 13, style: 'flat' },
    { rx: 0.424, w: 9, h: 10, style: 'flat' },
  ];

  for (let bi = 0; bi < towers.length; bi++) {
    const b = towers[bi];
    const bx = Math.round(W * b.rx);
    const bw = Math.max(4, Math.round(b.w * scaleW));
    const bh = Math.max(8, Math.round(b.h * scaleH));
    const by = skylineY - bh;

    lctx.fillStyle = bi % 3 === 0 ? cityMidColor : cityColor;
    lctx.fillRect(bx, by, bw, bh + 2);

    if (b.style === 'columbia') {
      lctx.fillRect(bx + 1, by - Math.round(5 * scaleH), bw - 3, Math.round(5 * scaleH));
      lctx.fillRect(bx + 2, by - Math.round(8 * scaleH), bw - 5, Math.round(3 * scaleH));
    } else if (b.style === 'step') {
      lctx.fillRect(bx + 1, by - Math.round(3 * scaleH), bw - 2, Math.round(3 * scaleH));
    } else if (b.style === 'pyramid') {
      lctx.beginPath();
      lctx.moveTo(bx, by);
      lctx.lineTo(bx + bw * 0.5, by - Math.round(6 * scaleH));
      lctx.lineTo(bx + bw, by);
      lctx.closePath();
      lctx.fill();
    }

    lctx.fillStyle = isLight ? 'rgba(248, 240, 224, 0.36)' : 'rgba(186, 134, 114, 0.24)';
    lctx.fillRect(bx + bw - 1, by, 1, bh);

    for (let wy = by + 3; wy < skylineY - 3; wy += Math.max(2, Math.round(2.5 * scaleH))) {
      for (let wx = bx + 1; wx < bx + bw - 1; wx += Math.max(2, Math.round(2.5 * scaleW))) {
        if (hash2(wx * 1.7, wy * 2.3) > (isLight ? 0.80 : 0.68)) {
          skylineWindows.push({
            x: wx,
            y: wy,
            phase: hash2(wx, wy) * TAU,
            warmth: hash2(wx + 9, wy + 3),
          });
        }
      }
    }
  }

  // Right peninsula
  lctx.beginPath();
  lctx.moveTo(W * 0.72, horizonY + 14);
  for (let x = Math.floor(W * 0.72); x <= W; x += 2) {
    const nx = x / W;
    const t = (nx - 0.72) / 0.28;
    const ridge = Math.pow(t, 1.25) * H * 0.15 + fbm1D(nx * 20, 3, 71) * H * 0.025;
    lctx.lineTo(x, horizonY + 12 - ridge);
  }
  lctx.lineTo(W, waterBottomY + 14);
  lctx.lineTo(W * 0.72, horizonY + 14);
  lctx.closePath();
  lctx.fillStyle = isLight ? '#4F6359' : '#3B2F34';
  lctx.fill();

  for (let i = 0; i < 28; i++) {
    const t = i / 27;
    const tx = W * (0.75 + t * 0.25) + (hash1(i * 17.3) - 0.5) * 6;
    const ridge = Math.pow(Math.max(0, (tx / W - 0.72) / 0.28), 1.25) * H * 0.15;
    const ty = horizonY + 14 - ridge + (hash1(i * 9.1) - 0.5) * 5;
    const th = (14 + t * 24 + hash1(i * 5.7) * 14) * scaleH;
    const tw = th * (0.34 + hash1(i * 11.1) * 0.12);
    drawConifer(
      lctx,
      tx,
      ty,
      th,
      tw,
      isLight ? '#3E5248' : '#33282C',
      isLight ? 'rgba(244, 234, 212, 0.34)' : 'rgba(196, 146, 122, 0.28)',
      -1,
      i + 200
    );
  }

  // Left hillside
  const leftHillY = (nx: number) => {
    const t = Math.max(0, 1 - nx / 0.40);
    return horizonY + H * 0.14 - Math.pow(t, 1.35) * H * 0.22 - fbm1D(nx * 16, 3, 33) * H * 0.025;
  };

  lctx.beginPath();
  lctx.moveTo(0, H);
  for (let x = 0; x <= Math.ceil(W * 0.42); x += 2) {
    lctx.lineTo(x, leftHillY(x / W));
  }
  lctx.lineTo(W * 0.44, H);
  lctx.closePath();
  const leftHillGrad = lctx.createLinearGradient(0, horizonY - H * 0.10, 0, H);
  if (isLight) {
    leftHillGrad.addColorStop(0, '#4C6156');
    leftHillGrad.addColorStop(0.6, '#3D4F46');
    leftHillGrad.addColorStop(1, '#36453E');
  } else {
    leftHillGrad.addColorStop(0, '#3C2F32');
    leftHillGrad.addColorStop(0.6, '#32272A');
    leftHillGrad.addColorStop(1, '#2D2424');
  }
  lctx.fillStyle = leftHillGrad;
  lctx.fill();

  const houseWindows: SceneAssets['houseWindows'] = [];
  const houses = [
    { rx: 0.065, ryOff: 12, w: 14, h: 9 },
    { rx: 0.118, ryOff: 16, w: 12, h: 8 },
    { rx: 0.168, ryOff: 10, w: 14, h: 9 },
    { rx: 0.225, ryOff: 8, w: 11, h: 7 },
    { rx: 0.098, ryOff: 27, w: 15, h: 9 },
  ];

  for (let hi = 0; hi < houses.length; hi++) {
    const h = houses[hi];
    const hx = Math.round(W * h.rx);
    const hy = Math.round(leftHillY(h.rx) + h.ryOff * scaleH);
    const hw = Math.round(h.w * scaleW);
    const hh = Math.round(h.h * scaleH);

    lctx.fillStyle = isLight ? '#E6DAC8' : '#2B2123';
    lctx.fillRect(hx, hy, hw, hh);
    lctx.beginPath();
    lctx.moveTo(hx - 2, hy + 1);
    lctx.lineTo(hx + hw * 0.5, hy - Math.round(4.2 * scaleH));
    lctx.lineTo(hx + hw + 2, hy + 1);
    lctx.closePath();
    lctx.fillStyle = isLight ? '#8E6758' : '#4A383A';
    lctx.fill();

    const cols = hw > 12 ? 3 : 2;
    for (let c = 0; c < cols; c++) {
      const wx = hx + 2 + c * Math.floor((hw - 4) / cols);
      const wy = hy + Math.round(hh * 0.35);
      houseWindows.push({
        x: wx,
        y: wy,
        w: Math.max(1.6, 2.2 * scaleW),
        h: Math.max(1.8, 2.3 * scaleH),
        phase: hi * 1.3 + c * 2.1,
      });
    }
  }

  for (let i = 0; i < 32; i++) {
    const t = i / 31;
    const rx = t * 0.36;
    const tx = W * rx + (hash1(i * 13.7) - 0.5) * 6;
    const ty = leftHillY(rx) + 4 + (hash1(i * 19.3) - 0.3) * 9;
    const th = (18 + (1 - t) * 30 + hash1(i * 8.3) * 16) * scaleH;
    const tw = th * (0.34 + hash1(i * 4.1) * 0.1);
    drawConifer(
      lctx,
      tx,
      ty,
      th,
      tw,
      isLight ? '#32433B' : '#2B2123',
      isLight ? 'rgba(244, 234, 212, 0.28)' : 'rgba(204, 152, 124, 0.24)',
      1,
      i + 40
    );
  }

  const fgRidgeY = (nx: number) => {
    const dip = Math.sin(nx * Math.PI * 1.1 - 0.1) * H * 0.055;
    const rightRise = Math.pow(Math.max(0, (nx - 0.65) / 0.35), 1.6) * H * 0.13;
    const leftRise = Math.pow(Math.max(0, (0.24 - nx) / 0.24), 1.5) * H * 0.11;
    return waterBottomY + dip - rightRise - leftRise + (fbm1D(nx * 18, 3, 88) - 0.5) * H * 0.022;
  };

  lctx.beginPath();
  lctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 2) {
    lctx.lineTo(x, fgRidgeY(x / W));
  }
  lctx.lineTo(W, H);
  lctx.closePath();
  const fgGrad = lctx.createLinearGradient(0, waterBottomY - H * 0.05, 0, H);
  if (isLight) {
    fgGrad.addColorStop(0, '#45574E');
    fgGrad.addColorStop(0.55, '#596A60');
    fgGrad.addColorStop(1, '#858E83');
  } else {
    fgGrad.addColorStop(0, '#362A2B');
    fgGrad.addColorStop(0.5, '#2F2526');
    fgGrad.addColorStop(1, '#2D2424');
  }
  lctx.fillStyle = fgGrad;
  lctx.fill();

  lctx.beginPath();
  for (let x = Math.floor(W * 0.14); x <= Math.ceil(W * 0.86); x += 3) {
    const nx = x / W;
    const py = fgRidgeY(nx) + H * 0.042 + Math.sin(nx * 7.2) * H * 0.01;
    if (x === Math.floor(W * 0.14)) lctx.moveTo(x, py);
    else lctx.lineTo(x, py);
  }
  for (let x = Math.ceil(W * 0.86); x >= Math.floor(W * 0.14); x -= 3) {
    const nx = x / W;
    const width = (4 + Math.sin(((nx - 0.14) / 0.72) * Math.PI) * 6.5) * scaleH;
    const py = fgRidgeY(nx) + H * 0.042 + Math.sin(nx * 7.2) * H * 0.01 + width;
    lctx.lineTo(x, py);
  }
  lctx.closePath();
  lctx.fillStyle = isLight ? '#B7A694' : '#4B3A3B';
  lctx.fill();

  lctx.strokeStyle = isLight ? 'rgba(246, 239, 230, 0.45)' : 'rgba(156, 129, 129, 0.30)';
  lctx.lineWidth = Math.max(1, scaleH);
  lctx.beginPath();
  for (let x = Math.floor(W * 0.20); x <= Math.ceil(W * 0.80); x += 4) {
    const nx = x / W;
    const py = fgRidgeY(nx) + H * 0.043 + Math.sin(nx * 7.2) * H * 0.01;
    if (x === Math.floor(W * 0.20)) lctx.moveTo(x, py);
    else lctx.lineTo(x, py);
  }
  lctx.stroke();

  lctx.strokeStyle = isLight ? '#6B584E' : '#4A393A';
  lctx.lineWidth = Math.max(1, 1.1 * scaleH);
  const railStart = Math.floor(W * 0.30);
  const railEnd = Math.floor(W * 0.58);
  lctx.beginPath();
  for (let x = railStart; x <= railEnd; x += 4) {
    const y = fgRidgeY(x / W) - 4.2 * scaleH;
    if (x === railStart) lctx.moveTo(x, y);
    else lctx.lineTo(x, y);
  }
  lctx.stroke();
  for (let x = railStart; x <= railEnd; x += Math.round(16 * scaleW)) {
    const y = fgRidgeY(x / W);
    lctx.fillStyle = isLight ? '#5B4940' : '#3E2F31';
    lctx.fillRect(x, y - 5.5 * scaleH, Math.max(1.2, 1.6 * scaleW), 7.5 * scaleH);
  }

  const lamps = [0.27, 0.49, 0.72].map((rx) => {
    const lx = Math.round(W * rx);
    const baseY = fgRidgeY(rx) + H * 0.025;
    const poleH = Math.round(16 * scaleH);
    lctx.fillStyle = isLight ? '#363E3A' : '#241C1E';
    lctx.fillRect(lx - 0.7, baseY - poleH, Math.max(1.2, 1.5 * scaleW), poleH);
    lctx.fillRect(lx - 2.2 * scaleW, baseY - poleH - 1.4 * scaleH, 4.4 * scaleW, 1.6 * scaleH);
    return { x: lx, y: baseY - poleH + 1.0 * scaleH, baseY };
  });

  const frameTrees = [
    { rx: 0.015, h: 92, w: 38 },
    { rx: 0.055, h: 68, w: 28 },
    { rx: 0.915, h: 68, w: 28 },
    { rx: 0.96, h: 96, w: 38 },
    { rx: 0.995, h: 82, w: 34 },
  ];
  for (let idx = 0; idx < frameTrees.length; idx++) {
    const ft = frameTrees[idx];
    const tx = W * ft.rx;
    const ty = fgRidgeY(ft.rx) + H * 0.08;
    drawConifer(
      lctx,
      tx,
      ty,
      ft.h * scaleH,
      ft.w * scaleW,
      isLight ? '#293932' : '#221A1C',
      isLight ? 'rgba(244, 232, 208, 0.24)' : 'rgba(182, 130, 108, 0.18)',
      ft.rx < 0.5 ? 1 : -1,
      500 + idx
    );
  }

  const clouds = Array.from({ length: 12 }, (_, i) => ({
    x0: hash1(i * 29.1 + 3),
    y: (0.10 + hash1(i * 17.7 + 1) * 0.30) * H,
    w: (0.12 + hash1(i * 43.3) * 0.18) * W,
    h: (0.020 + hash1(i * 11.9) * 0.028) * H,
    speed: (i % 3 === 1 ? 2 : 1) * (hash1(i * 7.7) > 0.2 ? 1 : -1),
    puffs: 4 + Math.floor(hash1(i * 61.3) * 4),
  }));

  const mistBands = Array.from({ length: 8 }, (_, i) => ({
    x0: hash1(i * 37.3 + 9),
    y: horizonY - H * (0.01 + hash1(i * 19.9) * 0.085),
    w: (0.22 + hash1(i * 23.7) * 0.26) * W,
    h: (0.018 + hash1(i * 31.1) * 0.028) * H,
    speed: 1 + (i % 2),
    alpha: 0.14 + hash1(i * 47.3) * 0.16,
  }));

  const motes = Array.from({ length: 28 }, (_, i) => ({
    x0: hash1(i * 17.1 + 7) * W,
    y0: horizonY + H * 0.04 + hash1(i * 29.7) * (H * 0.34),
    ampX: (7 + hash1(i * 11.3) * 14) * scaleW,
    ampY: (3 + hash1(i * 7.9) * 7) * scaleH,
    phase: hash1(i * 41.3) * TAU,
    freq: 1 + Math.floor(hash1(i * 53.7) * 3),
  }));

  const rain = Array.from({ length: 120 }, (_, i) => ({
    x0: hash1(i * 13.9) * W,
    y0: hash1(i * 27.3) * H,
    len: (5 + hash1(i * 9.7) * 7) * scaleH,
    speed: 2 + Math.floor(hash1(i * 19.1) * 3),
    alpha: 0.14 + hash1(i * 31.3) * 0.24,
  }));

  const grass = Array.from({ length: 80 }, (_, i) => {
    const rx = 0.03 + hash1(i * 23.1) * 0.94;
    return {
      x: rx * W,
      y: fgRidgeY(rx) + hash1(i * 17.9) * 12 * scaleH,
      h: (3.2 + hash1(i * 37.1) * 6.0) * scaleH,
      lean: (hash1(i * 11.7) - 0.5) * 3 * scaleW,
      phase: hash1(i * 43.9) * TAU,
    };
  });

  const workCanvas = document.createElement('canvas');
  workCanvas.width = W;
  workCanvas.height = H;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true })!;
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = Math.round(W / 2);
  glowCanvas.height = Math.round(H / 2);
  const glowCtx = glowCanvas.getContext('2d')!;

  return {
    W,
    H,
    theme,
    horizonY,
    waterBottomY,
    sunX,
    sunY,
    scaleW,
    scaleH,
    skyCanvas,
    mountainCanvas,
    landCanvas,
    workCanvas,
    workCtx,
    scratchImage: workCtx.createImageData(W, H),
    glowCanvas,
    glowCtx,
    stars,
    skylineWindows,
    houseWindows,
    spaceNeedleBeacon,
    lamps,
    clouds,
    mistBands,
    motes,
    rain,
    grass,
    oilDabs: buildOilBrushField(W, H, horizonY),
  };
}

export function mountDioramaHeader(outCanvas: HTMLCanvasElement, options: DioramaOptions = {}): DioramaController {
  const state = {
    style: (options.style || 'oil') as DioramaStyle,
    weather: (options.weather || 'twilight') as DioramaWeather,
    theme: (options.theme || 'dark') as DioramaTheme,
    fps: options.fps || 30,
    focalX: options.focalX ?? 0.54,
    focalY: options.focalY ?? 0.44,
    paused: Boolean(options.paused),
  };

  const outCtx = outCanvas.getContext('2d', { alpha: false })!;
  const paintSource = document.createElement('canvas');
  const paintSourceCtx = paintSource.getContext('2d', { willReadFrequently: true })!;
  function buildPaintMaterials() {
    const paperTile = buildColdPressPaperTile(160);
    return {
      darkLut: buildPaletteLUT(RISO_DARK_PALETTE_HEX),
      lightLut: buildPaletteLUT(RISO_LIGHT_PALETTE_HEX),
      grainFrames: buildGrainFrames(260, 110, 6),
      linenPattern: outCtx.createPattern(buildLinenCanvasTile(192), 'repeat'),
      paperTile,
      paperPattern: outCtx.createPattern(paperTile.canvas, 'repeat'),
    };
  }
  let materials: ReturnType<typeof buildPaintMaterials> | undefined;

  const assetsCache: Record<string, SceneAssets> = {};
  function getAssets(style: DioramaStyle, theme: DioramaTheme): SceneAssets {
    const tier = style === 'pixel' ? 'low' : style === 'oil' || style === 'watercolor' ? 'paint' : 'mid';
    const [W, H] = isMediaStyle(style)
      ? MEDIA_WORK_SIZE[style]
      : tier === 'low' ? [448, 162] : tier === 'paint' ? [480, 172] : [640, 230];
    const key = `${W}x${H}:${theme}`;
    if (!assetsCache[key]) {
      assetsCache[key] = createSceneAssets(W, H, theme);
    }
    return assetsCache[key];
  }

  let rafId: number | null = null;
  let lastFrameMs = 0;
  let elapsedSec = 18.0;
  let isVisible = true;
  let destroyed = false;
  let frameIndex = 0;
  let isCompactMobile = false;

  const reducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function resizeOutCanvas(): void {
    // Measure the layout, not the animated zoom applied by the scene transition.
    const { clientWidth, clientHeight } = outCanvas;
    if (!clientWidth || !clientHeight) return;
    isCompactMobile = clientWidth < 640;
    const maxDpr = isCompactMobile ? 1.5 : 2;
    // The panorama source is 1922px wide. Avoid redrawing a 4K upscale every frame.
    const limit = state.style === 'panorama' ? Math.max(1, 1922 / clientWidth) : maxDpr;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr, limit);
    const tw = Math.max(1, Math.round(clientWidth * dpr));
    const th = Math.max(1, Math.round(clientHeight * dpr));
    if (outCanvas.width !== tw || outCanvas.height !== th) {
      outCanvas.width = tw;
      outCanvas.height = th;
    }
  }

  const panoramas: Partial<Record<DioramaTheme | 'fir', HTMLImageElement>> = {};
  function loadLayer(layer: DioramaTheme | 'fir') {
    const cached = panoramas[layer];
    if (cached) return cached;
    const image = new Image();
    panoramas[layer] = image;
    image.onload = image.onerror = () => {
      if (!destroyed) renderFrame(elapsedSec);
    };
    image.src = layer === 'fir' ? '/fir.webp' : `/seattle-${layer}.webp`;
    return image;
  }

  function renderFrame(tSec: number): void {
    resizeOutCanvas();
    if (!outCanvas.width || !outCanvas.height) return;

    if (state.style === 'panorama') {
      const image = loadLayer(state.theme);
      const fir = loadLayer('fir');
      if (image.naturalWidth && image.complete) {
        drawPanorama(outCtx, image, fir, tSec, state.theme === 'light');
      } else if (image.complete) {
        drawKerryPark(outCtx, outCanvas.width, outCanvas.height, tSec, state.theme === 'light');
      }
      return;
    }

    if (state.style === 'alki' || state.style === 'kerry') {
      (state.style === 'alki' ? drawAlki : drawKerryPark)(outCtx, outCanvas.width, outCanvas.height, tSec, state.theme === 'light');
      frameIndex++;
      return;
    }

    if (state.style === 'pointillist') {
      // Paint from a small, plain copy of the woodblock composition.
      const dpr = outCanvas.width / Math.max(1, outCanvas.clientWidth);
      const sw = Math.max(1, Math.round(outCanvas.width / 3));
      const sh = Math.max(1, Math.round(outCanvas.height / 3));
      if (paintSource.width !== sw || paintSource.height !== sh) {
        paintSource.width = sw;
        paintSource.height = sh;
      }
      const u = (tSec % LOOP_DURATION) / LOOP_DURATION;
      drawWoodblock(paintSourceCtx, sw, sh, u, state.theme === 'light', isCompactMobile, dpr / 3, true);
      const src = paintSourceCtx.getImageData(0, 0, sw, sh).data;
      drawPointillist(outCtx, src, sw, sh, 0, 0, outCanvas.width, outCanvas.height, outCanvas.width, outCanvas.height, state.theme === 'light');
      frameIndex++;
      return;
    }

    if (state.style === 'woodblock' || state.style === 'etching') {
      const dpr = outCanvas.width / Math.max(1, outCanvas.clientWidth);
      const u = (tSec % LOOP_DURATION) / LOOP_DURATION;
      const draw = state.style === 'woodblock' ? drawWoodblock : drawEngraving;
      draw(outCtx, outCanvas.width, outCanvas.height, u, state.theme === 'light', isCompactMobile, dpr);
      frameIndex++;
      return;
    }

    const { darkLut, lightLut, grainFrames, linenPattern, paperTile, paperPattern } =
      materials ??= buildPaintMaterials();
    const isLight = state.theme === 'light';
    const A = getAssets(state.style, state.theme);
    const { W, H, horizonY, waterBottomY, sunX, sunY, scaleW, scaleH, workCtx, glowCtx } = A;
    const u = (tSec % LOOP_DURATION) / LOOP_DURATION;
    const isDrizzle = state.weather === 'drizzle';

    const gw = A.glowCanvas.width;
    const gh = A.glowCanvas.height;
    glowCtx.clearRect(0, 0, gw, gh);

    // 1. Sky
    workCtx.drawImage(A.skyCanvas, 0, 0);
    if (isDrizzle) {
      workCtx.fillStyle = isLight ? 'rgba(130, 146, 162, 0.26)' : 'rgba(44, 38, 56, 0.24)';
      workCtx.fillRect(0, 0, W, horizonY + 10);
    }

    // 2. Stars (dark mode only)
    if (!isLight && !isDrizzle) {
      for (let i = 0; i < A.stars.length; i++) {
        const s = A.stars[i];
        const tw = 0.55 + 0.45 * Math.sin(u * TAU * s.speed + s.phase);
        workCtx.fillStyle = `rgba(255, 238, 212, ${(s.alpha * tw).toFixed(3)})`;
        workCtx.fillRect(s.x, s.y, s.size, s.size);
      }
    }

    // 3. Clouds
    for (let i = 0; i < A.clouds.length; i++) {
      const c = A.clouds[i];
      const x = ((((c.x0 + u * c.speed * 0.25) % 1.4) + 1.4) % 1.4 - 0.2) * W;
      const distSun = Math.abs(x - sunX) / W;
      const warmMix = Math.max(0, 1 - distSun * 1.45) * (isDrizzle ? 0.5 : 1);

      for (let p = 0; p < c.puffs; p++) {
        const pt = p / Math.max(1, c.puffs - 1) - 0.5;
        const px = x + pt * c.w * 0.78;
        const py = c.y + Math.sin(p * 2.1 + i) * c.h * 0.35;
        const rx = c.w * (0.28 + 0.16 * Math.cos(pt * Math.PI));
        const ry = c.h * (0.55 + 0.35 * Math.cos(pt * Math.PI));

        if (isLight) {
          workCtx.fillStyle = isDrizzle ? 'rgba(165, 176, 186, 0.44)' : 'rgba(252, 248, 240, 0.55)';
          workCtx.beginPath();
          workCtx.ellipse(px, py - ry * 0.18, rx, ry, 0, 0, TAU);
          workCtx.fill();

          workCtx.fillStyle = 'rgba(164, 178, 192, 0.22)';
          workCtx.beginPath();
          workCtx.ellipse(px, py + ry * 0.30, rx * 0.85, ry * 0.45, 0, 0, TAU);
          workCtx.fill();
        } else {
          workCtx.fillStyle = isDrizzle ? 'rgba(72, 62, 86, 0.42)' : 'rgba(84, 72, 102, 0.34)';
          workCtx.beginPath();
          workCtx.ellipse(px, py - ry * 0.22, rx, ry, 0, 0, TAU);
          workCtx.fill();

          if (warmMix > 0.08) {
            workCtx.fillStyle = `rgba(236, 184, 148, ${(0.28 * warmMix).toFixed(3)})`;
            workCtx.beginPath();
            workCtx.ellipse(px, py + ry * 0.28, rx * 0.85, ry * 0.52, 0, 0, TAU);
            workCtx.fill();
          }
        }
      }
    }

    // 4. Mountains
    workCtx.drawImage(A.mountainCanvas, 0, 0);

    const breath = 0.88 + 0.12 * Math.sin(u * TAU * 3);
    const sunGlow = glowCtx.createRadialGradient(sunX * 0.5, sunY * 0.5, 2, sunX * 0.5, sunY * 0.5, gw * 0.34);
    if (isLight) {
      sunGlow.addColorStop(0, `rgba(255, 248, 228, ${(isDrizzle ? 0.18 : 0.42) * breath})`);
      sunGlow.addColorStop(0.5, `rgba(250, 224, 188, ${(isDrizzle ? 0.08 : 0.18) * breath})`);
      sunGlow.addColorStop(1, 'rgba(250, 224, 188, 0)');
    } else {
      sunGlow.addColorStop(0, `rgba(255, 224, 178, ${(isDrizzle ? 0.26 : 0.48) * breath})`);
      sunGlow.addColorStop(0.45, `rgba(220, 152, 118, ${(isDrizzle ? 0.12 : 0.22) * breath})`);
      sunGlow.addColorStop(1, 'rgba(220, 152, 118, 0)');
    }
    glowCtx.fillStyle = sunGlow;
    glowCtx.fillRect(0, 0, gw, gh);

    // 5. Marine Mist
    for (let i = 0; i < A.mistBands.length; i++) {
      const m = A.mistBands[i];
      const mx = ((((m.x0 + u * m.speed * 0.35) % 1.45) + 1.45) % 1.45 - 0.22) * W;
      const mGrad = workCtx.createRadialGradient(mx, m.y, 2, mx, m.y, m.w * 0.52);
      const a = m.alpha * (isDrizzle ? 1.45 : 1) * (isLight ? 1.25 : 1);
      if (isLight) {
        mGrad.addColorStop(0, `rgba(248, 244, 236, ${Math.min(0.52, a).toFixed(3)})`);
        mGrad.addColorStop(0.6, `rgba(222, 224, 220, ${(a * 0.48).toFixed(3)})`);
        mGrad.addColorStop(1, 'rgba(222, 224, 220, 0)');
      } else {
        mGrad.addColorStop(0, `rgba(220, 198, 186, ${Math.min(0.45, a).toFixed(3)})`);
        mGrad.addColorStop(0.6, `rgba(176, 146, 142, ${(a * 0.45).toFixed(3)})`);
        mGrad.addColorStop(1, 'rgba(176, 146, 142, 0)');
      }
      workCtx.save();
      workCtx.scale(1, m.h / (m.w * 0.5));
      workCtx.fillStyle = mGrad;
      workCtx.beginPath();
      workCtx.arc(mx, m.y / (m.h / (m.w * 0.5)), m.w * 0.52, 0, TAU);
      workCtx.fill();
      workCtx.restore();
    }

    // 6. Puget Sound Water
    const waterH = waterBottomY - horizonY + 24;
    const waterGrad = workCtx.createLinearGradient(0, horizonY, 0, horizonY + waterH);
    if (isLight) {
      waterGrad.addColorStop(0.0, isDrizzle ? '#A6B4BF' : '#C8D0D0');
      waterGrad.addColorStop(0.28, '#95AAB8');
      waterGrad.addColorStop(0.68, '#738A9B');
      waterGrad.addColorStop(1.0, '#5E7586');
    } else {
      waterGrad.addColorStop(0.0, isDrizzle ? '#6A5B6D' : '#967679');
      waterGrad.addColorStop(0.28, '#5C4B5B');
      waterGrad.addColorStop(0.68, '#3E3340');
      waterGrad.addColorStop(1.0, '#2F262A');
    }
    workCtx.fillStyle = waterGrad;
    workCtx.fillRect(0, horizonY, W, waterH);

    workCtx.save();
    workCtx.beginPath();
    workCtx.rect(0, horizonY, W, waterH);
    workCtx.clip();
    workCtx.translate(sunX, horizonY + 2);
    workCtx.scale(1.65, 0.52);
    const waterRefl = workCtx.createRadialGradient(0, 0, 2, 0, 0, W * 0.16);
    if (isLight) {
      waterRefl.addColorStop(0.0, isDrizzle ? 'rgba(246, 240, 228, 0.40)' : 'rgba(255, 250, 236, 0.72)');
      waterRefl.addColorStop(0.38, isDrizzle ? 'rgba(225, 224, 218, 0.22)' : 'rgba(248, 232, 206, 0.42)');
      waterRefl.addColorStop(0.75, 'rgba(180, 194, 204, 0.14)');
      waterRefl.addColorStop(1.0, 'rgba(115, 138, 155, 0)');
    } else {
      waterRefl.addColorStop(0.0, isDrizzle ? 'rgba(232, 186, 152, 0.34)' : 'rgba(255, 224, 184, 0.62)');
      waterRefl.addColorStop(0.35, isDrizzle ? 'rgba(204, 152, 128, 0.18)' : 'rgba(224, 168, 134, 0.36)');
      waterRefl.addColorStop(0.72, 'rgba(156, 118, 118, 0.12)');
      waterRefl.addColorStop(1.0, 'rgba(92, 75, 91, 0)');
    }
    workCtx.fillStyle = waterRefl;
    workCtx.beginPath();
    workCtx.arc(0, 0, W * 0.16, 0, TAU);
    workCtx.fill();
    workCtx.restore();

    for (let r = 0; r < 30; r++) {
      const rt = r / 29;
      const y = horizonY + 2 + Math.pow(rt, 1.45) * (waterH - 10);
      const segCount = 8 + Math.floor((1 - rt) * 10);
      for (let s = 0; s < segCount; s++) {
        const seed = r * 31.7 + s * 13.3;
        const drift = Math.sin(u * TAU * (2 + (s % 3)) + seed) * (4 + rt * 10);
        const rx = hash1(seed) * W + drift;
        const distSun = Math.abs(rx - sunX) / (W * (0.14 + rt * 0.18));
        const len = (3 + rt * 17) * (0.6 + hash1(seed + 4) * 0.9) * scaleW;
        const thickness = Math.max(1, (0.7 + rt * 1.0) * scaleH);

        if (distSun < 1.25) {
          const strength = Math.pow(1 - distSun / 1.25, 1.3) * (0.45 + 0.55 * Math.sin(u * TAU * 4 + seed * 3));
          if (strength > 0.12) {
            workCtx.fillStyle = isLight
              ? `rgba(255, 252, 240, ${(strength * (isDrizzle ? 0.35 : 0.68)).toFixed(3)})`
              : `rgba(255, 232, 198, ${(strength * (isDrizzle ? 0.36 : 0.62)).toFixed(3)})`;
            workCtx.fillRect(rx - len * 0.5, y, len, thickness);
          }
        } else if (hash1(seed + 19) > 0.48) {
          if (isLight) {
            workCtx.fillStyle =
              hash1(seed + 29) > 0.5 ? 'rgba(232, 236, 234, 0.26)' : 'rgba(84, 102, 118, 0.22)';
          } else {
            workCtx.fillStyle =
              hash1(seed + 29) > 0.5 ? 'rgba(136, 122, 158, 0.22)' : 'rgba(38, 30, 38, 0.28)';
          }
          workCtx.fillRect(rx - len * 0.5, y, len * 0.85, thickness);
        }
      }
    }

    if (!isLight) {
      for (let i = 0; i < 16; i++) {
        const sx = W * (0.26 + (i / 15) * 0.16);
        const shimmer = 0.5 + 0.5 * Math.sin(u * TAU * 4 + i * 1.9);
        const refLen = (5 + hash1(i * 7.3) * 12) * scaleH;
        workCtx.fillStyle = `rgba(244, 198, 152, ${(0.12 + shimmer * 0.14).toFixed(3)})`;
        workCtx.fillRect(sx, horizonY + 3, Math.max(1, 1.5 * scaleW), refLen);
      }
    }

    // Gliding Washington State Ferry
    const ferryProg = (u + 0.26) % 1;
    const ferryX = W * (0.30 + ferryProg * 0.48);
    const ferryY = horizonY + waterH * 0.34;
    const fScale = 0.92 * scaleW;
    const edgeFade = Math.min(1, Math.min(ferryProg * 8, (1 - ferryProg) * 8));

    if (edgeFade > 0.02) {
      workCtx.save();
      workCtx.globalAlpha = edgeFade;
      workCtx.strokeStyle = isLight ? 'rgba(255, 252, 246, 0.52)' : 'rgba(220, 201, 188, 0.28)';
      workCtx.lineWidth = Math.max(1, 0.9 * scaleH);
      workCtx.beginPath();
      workCtx.moveTo(ferryX - 11 * fScale, ferryY + 1.5 * scaleH);
      workCtx.lineTo(ferryX - 38 * fScale, ferryY + 5.2 * scaleH);
      workCtx.moveTo(ferryX - 11 * fScale, ferryY + 1.5 * scaleH);
      workCtx.lineTo(ferryX - 34 * fScale, ferryY + 0.5 * scaleH);
      workCtx.stroke();

      for (let ry = 0; ry < 5; ry++) {
        const wobble = Math.sin(u * TAU * 6 + ry * 1.8) * 1.6;
        workCtx.fillStyle = isLight
          ? `rgba(248, 246, 238, ${(0.34 - ry * 0.055).toFixed(3)})`
          : `rgba(255, 224, 178, ${(0.34 - ry * 0.055).toFixed(3)})`;
        workCtx.fillRect(
          ferryX - (7 - ry) * fScale + wobble,
          ferryY + (3 + ry * 2.0) * scaleH,
          (14 - ry * 1.5) * fScale,
          Math.max(1, 1.1 * scaleH)
        );
      }

      workCtx.fillStyle = isLight ? '#344146' : '#252126';
      workCtx.beginPath();
      workCtx.moveTo(ferryX - 11 * fScale, ferryY + 1.5 * scaleH);
      workCtx.lineTo(ferryX + 11 * fScale, ferryY + 1.5 * scaleH);
      workCtx.lineTo(ferryX + 12.5 * fScale, ferryY - 1.2 * scaleH);
      workCtx.lineTo(ferryX - 12.5 * fScale, ferryY - 1.2 * scaleH);
      workCtx.closePath();
      workCtx.fill();

      // Classic white deck & iconic Washington State Ferry evergreen trim in daylight
      workCtx.fillStyle = isLight ? '#F8F4EC' : '#CFC0B8';
      workCtx.fillRect(ferryX - 9 * fScale, ferryY - 4.0 * scaleH, 18 * fScale, 2.8 * scaleH);
      workCtx.fillRect(ferryX - 5.5 * fScale, ferryY - 5.8 * scaleH, 11 * fScale, 1.8 * scaleH);
      if (isLight) {
        workCtx.fillStyle = '#2E5E4E';
        workCtx.fillRect(ferryX - 9.5 * fScale, ferryY - 1.9 * scaleH, 19 * fScale, 1.0 * scaleH);
      }
      workCtx.fillStyle = isLight ? '#2E5E4E' : '#3C4646';
      workCtx.fillRect(ferryX - 1.2 * fScale, ferryY - 7.8 * scaleH, 2.4 * fScale, 2.2 * scaleH);

      workCtx.fillStyle = isLight ? '#6E8394' : '#FFE9C7';
      for (let wx = -7.5; wx <= 6.5; wx += 2.6) {
        workCtx.fillRect(ferryX + wx * fScale, ferryY - 3.2 * scaleH, 1.5 * fScale, 1.1 * scaleH);
      }

      if (!isLight) {
        glowCtx.fillStyle = `rgba(255, 224, 172, ${(0.52 * edgeFade).toFixed(3)})`;
        glowCtx.beginPath();
        glowCtx.ellipse(ferryX * 0.5, (ferryY - 2) * 0.5, 6 * fScale, 2.5 * scaleH, 0, 0, TAU);
        glowCtx.fill();
      }
      workCtx.restore();
    }

    // 7. Landscape
    workCtx.drawImage(A.landCanvas, 0, 0);

    // 8. Windows, Beacon & Lamps
    for (let i = 0; i < A.skylineWindows.length; i++) {
      const w = A.skylineWindows[i];
      const flick = 0.72 + 0.28 * Math.sin(u * TAU * 2 + w.phase);
      if (isLight) {
        workCtx.fillStyle = `rgba(246, 242, 232, ${(0.35 + flick * 0.25).toFixed(2)})`;
      } else {
        workCtx.fillStyle =
          w.warmth > 0.35
            ? `rgba(255, 229, 190, ${flick.toFixed(2)})`
            : `rgba(220, 195, 180, ${(flick * 0.85).toFixed(2)})`;
      }
      workCtx.fillRect(w.x, w.y, Math.max(1, 1.2 * scaleW), Math.max(1, 1.2 * scaleH));
    }

    const sn = A.spaceNeedleBeacon;
    workCtx.fillStyle = isLight ? 'rgba(248, 244, 236, 0.75)' : 'rgba(255, 233, 199, 0.82)';
    workCtx.fillRect(sn.x - 3.4 * scaleW, sn.saucerY - 0.5, 6.8 * scaleW, Math.max(1, 1.1 * scaleH));

    if (!isLight) {
      const beaconPulse = Math.pow(0.5 + 0.5 * Math.sin(u * TAU * 18), 3);
      if (beaconPulse > 0.15) {
        workCtx.fillStyle = `rgba(255, 152, 118, ${beaconPulse.toFixed(2)})`;
        workCtx.fillRect(sn.x - 0.8, sn.y - 1, 1.8, 1.8);
        glowCtx.fillStyle = `rgba(255, 142, 108, ${(beaconPulse * 0.75).toFixed(2)})`;
        glowCtx.beginPath();
        glowCtx.arc(sn.x * 0.5, sn.y * 0.5, 2.8, 0, TAU);
        glowCtx.fill();
      }
    }

    for (let i = 0; i < A.houseWindows.length; i++) {
      const hw = A.houseWindows[i];
      if (isLight) {
        workCtx.fillStyle = '#6A7D8A';
        workCtx.fillRect(hw.x, hw.y, hw.w, hw.h);
      } else {
        const warm = 0.82 + 0.18 * Math.sin(u * TAU * 2 + hw.phase);
        workCtx.fillStyle = `rgba(255, 226, 182, ${warm.toFixed(2)})`;
        workCtx.fillRect(hw.x, hw.y, hw.w, hw.h);

        glowCtx.fillStyle = `rgba(255, 206, 148, ${(warm * 0.52).toFixed(2)})`;
        glowCtx.beginPath();
        glowCtx.arc((hw.x + hw.w * 0.5) * 0.5, (hw.y + hw.h * 0.5) * 0.5, 3.0, 0, TAU);
        glowCtx.fill();
      }
    }

    for (let i = 0; i < A.lamps.length; i++) {
      const lp = A.lamps[i];
      if (isLight) {
        workCtx.fillStyle = '#EFE6D8';
        workCtx.beginPath();
        workCtx.arc(lp.x, lp.y, Math.max(1.3, 1.6 * scaleW), 0, TAU);
        workCtx.fill();
      } else {
        const pulse = 0.9 + 0.1 * Math.sin(u * TAU * 4 + i * 2.3);
        const cone = workCtx.createRadialGradient(lp.x, lp.baseY + 2, 1, lp.x, lp.baseY + 2, 18 * scaleW);
        cone.addColorStop(0, `rgba(255, 222, 174, ${(0.28 * pulse).toFixed(3)})`);
        cone.addColorStop(1, 'rgba(255, 222, 174, 0)');
        workCtx.fillStyle = cone;
        workCtx.beginPath();
        workCtx.ellipse(lp.x, lp.baseY + 3, 18 * scaleW, 6.0 * scaleH, 0, 0, TAU);
        workCtx.fill();

        workCtx.fillStyle = '#FFF4E0';
        workCtx.beginPath();
        workCtx.arc(lp.x, lp.y, Math.max(1.4, 1.8 * scaleW), 0, TAU);
        workCtx.fill();

        glowCtx.fillStyle = `rgba(255, 218, 162, ${(0.85 * pulse).toFixed(2)})`;
        glowCtx.beginPath();
        glowCtx.arc(lp.x * 0.5, lp.y * 0.5, 4.4, 0, TAU);
        glowCtx.fill();
      }
    }

    // 9. Grass
    workCtx.strokeStyle = isLight ? '#2D3D35' : '#251D1F';
    workCtx.lineWidth = Math.max(1, 0.9 * scaleW);
    for (let i = 0; i < A.grass.length; i++) {
      const g = A.grass[i];
      const sway = Math.sin(u * TAU * 4 + g.phase) * (isDrizzle ? 2.6 : 1.3) * scaleW;
      workCtx.beginPath();
      workCtx.moveTo(g.x, g.y);
      workCtx.quadraticCurveTo(g.x + (g.lean + sway) * 0.5, g.y - g.h * 0.6, g.x + g.lean + sway, g.y - g.h);
      workCtx.stroke();
    }

    // 10. Particles
    if (isDrizzle) {
      workCtx.strokeStyle = isLight ? 'rgba(92, 110, 126, 0.28)' : 'rgba(220, 206, 200, 0.24)';
      workCtx.lineWidth = Math.max(0.8, 0.8 * scaleW);
      for (let i = 0; i < A.rain.length; i++) {
        const r = A.rain[i];
        const prog = (u * r.speed * 18 + r.y0 / H) % 1;
        const ry = prog * H;
        const rx = ((r.x0 - prog * W * 0.14) % W + W) % W;
        workCtx.globalAlpha = r.alpha;
        workCtx.beginPath();
        workCtx.moveTo(rx, ry);
        workCtx.lineTo(rx - r.len * 0.24, ry + r.len);
        workCtx.stroke();
      }
      workCtx.globalAlpha = 1;

      for (let i = 0; i < 12; i++) {
        const cycle = (u * 14 + hash1(i * 19.7)) % 1;
        const rx = W * (0.24 + hash1(i * 37.1) * 0.52);
        const ry = horizonY + 8 + hash1(i * 53.3) * (waterH - 18);
        const rad = (1 + cycle * 6.5) * scaleW;
        workCtx.strokeStyle = isLight
          ? `rgba(255, 252, 245, ${((1 - cycle) * 0.45).toFixed(3)})`
          : `rgba(220, 201, 188, ${((1 - cycle) * 0.34).toFixed(3)})`;
        workCtx.beginPath();
        workCtx.ellipse(rx, ry, rad, rad * 0.28, 0, 0, TAU);
        workCtx.stroke();
      }
    } else {
      for (let i = 0; i < A.motes.length; i++) {
        const m = A.motes[i];
        const mx = m.x0 + Math.sin(u * TAU * m.freq + m.phase) * m.ampX;
        const my = m.y0 + Math.cos(u * TAU * m.freq + m.phase * 1.3) * m.ampY;
        const a = Math.max(0, Math.sin(u * TAU * (m.freq + 1) + m.phase));
        if (a > 0.15) {
          workCtx.fillStyle = isLight
            ? `rgba(255, 250, 232, ${(a * 0.52).toFixed(2)})`
            : `rgba(255, 233, 199, ${(a * 0.65).toFixed(2)})`;
          workCtx.fillRect(mx, my, Math.max(1, 1.2 * scaleW), Math.max(1, 1.2 * scaleH));
        }
      }
    }

    // 11. Medium Pass
    if (state.style === 'oil') {
      const srcImg = workCtx.getImageData(0, 0, W, H);
      const dstImg = A.scratchImage;
      applyOilFilter(srcImg.data, dstImg.data, W, H, isLight);
      workCtx.putImageData(dstImg, 0, 0);

      const d = dstImg.data;
      workCtx.save();
      for (let i = 0; i < A.oilDabs.length; i++) {
        const dab = A.oilDabs[i];
        const p = (dab.yi * W + dab.xi) << 2;
        const p1 = (dab.y1i * W + dab.x1i) << 2;
        const p2 = (dab.y2i * W + dab.x2i) << 2;

        const r = d[p], g = d[p + 1], b = d[p + 2];
        const lumC = r * 0.3 + g * 0.59 + b * 0.11;
        const lum1 = d[p1] * 0.3 + d[p1 + 1] * 0.59 + d[p1 + 2] * 0.11;
        const lum2 = d[p2] * 0.3 + d[p2 + 1] * 0.59 + d[p2 + 2] * 0.11;

        if (Math.abs(lumC - lum1) > 34 || Math.abs(lumC - lum2) > 34) continue;

        workCtx.save();
        workCtx.translate(dab.x, dab.y);
        workCtx.rotate(dab.angle);

        workCtx.fillStyle = `rgba(${r},${g},${b},${dab.alpha.toFixed(2)})`;
        workCtx.beginPath();
        workCtx.ellipse(0, 0, dab.len * 0.5, dab.thick * 0.5, 0, 0, TAU);
        workCtx.fill();

        if (dab.highlight) {
          workCtx.strokeStyle = `rgba(${Math.min(255, r + 24)},${Math.min(255, g + 20)},${Math.min(255, b + 14)},${(dab.alpha * 0.44).toFixed(2)})`;
          workCtx.lineWidth = 0.7;
          workCtx.beginPath();
          workCtx.moveTo(-dab.len * 0.36, -dab.thick * 0.28);
          workCtx.lineTo(dab.len * 0.36, -dab.thick * 0.28);
          workCtx.stroke();
        }
        workCtx.restore();
      }
      workCtx.restore();

      if (!isLight) {
        workCtx.fillStyle = 'rgba(255, 244, 224, 0.88)';
        for (let i = 0; i < A.lamps.length; i++) {
          const lp = A.lamps[i];
          workCtx.beginPath();
          workCtx.arc(lp.x, lp.y, Math.max(1.3, 1.6 * scaleW), 0, TAU);
          workCtx.fill();
        }
      }
    } else if (state.style === 'watercolor') {
      const srcImg = workCtx.getImageData(0, 0, W, H);
      const dstImg = A.scratchImage;
      applyWatercolorFilter(srcImg.data, dstImg.data, W, H, paperTile, isLight);
      workCtx.putImageData(dstImg, 0, 0);

      workCtx.save();
      workCtx.globalCompositeOperation = 'soft-light';
      const wash = workCtx.createRadialGradient(sunX, sunY, 8, sunX, sunY, W * 0.42);
      wash.addColorStop(0, isLight ? 'rgba(255, 250, 236, 0.42)' : 'rgba(255, 240, 214, 0.45)');
      wash.addColorStop(0.55, isLight ? 'rgba(232, 224, 212, 0.14)' : 'rgba(220, 185, 168, 0.16)');
      wash.addColorStop(1, isLight ? 'rgba(130, 148, 168, 0.14)' : 'rgba(72, 58, 88, 0.18)');
      workCtx.fillStyle = wash;
      workCtx.fillRect(0, 0, W, H);
      workCtx.restore();
    } else if (state.style === 'riso' || state.style === 'pixel') {
      const img = workCtx.getImageData(0, 0, W, H);
      const data = img.data;
      const u32 = new Uint32Array(data.buffer);
      const activeLut = isLight ? lightLut : darkLut;
      const isPixel = state.style === 'pixel';
      const spread = isPixel ? 26 : 13;

      for (let y = 0; y < H; y++) {
        const rowOff = y * W;
        const by = (y & 3) << 2;
        for (let x = 0; x < W; x++) {
          const i = rowOff + x;
          const idx = i << 2;
          let dVal: number;
          if (isPixel) {
            const h = (((x * 374761393 + y * 668265263) ^ (x * y)) & 255) / 255 - 0.5;
            dVal = (BAYER4[by | (x & 3)] * 0.78 + h * 0.22) * spread;
          } else {
            const ign = ((52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1) - 0.5;
            dVal = ign * spread;
          }

          const r = clampByte(data[idx] + dVal);
          const g = clampByte(data[idx + 1] + dVal);
          const b = clampByte(data[idx + 2] + dVal);
          u32[i] = activeLut[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)];
        }
      }
      workCtx.putImageData(img, 0, 0);
    }

    // 12. Upscale & Theme-Matched Surface Finish
    const cw = outCanvas.width;
    const ch = outCanvas.height;
    const srcAspect = W / H;
    const dstAspect = cw / ch;

    let drawW: number, drawH: number, drawX: number, drawY: number;
    if (dstAspect > srcAspect) {
      drawW = cw;
      drawH = cw / srcAspect;
      drawX = 0;
      drawY = -(drawH - ch) * state.focalY;
    } else {
      drawH = ch;
      drawW = ch * srcAspect;
      const effectiveFocalX = isCompactMobile ? 0.45 : state.focalX;
      drawX = -(drawW - cw) * effectiveFocalX;
      drawY = 0;
    }

    outCtx.save();
    outCtx.fillStyle = isLight ? ANDMAREK_TOKENS.lightParchment : ANDMAREK_TOKENS.raisinBlack;
    outCtx.fillRect(0, 0, cw, ch);

    outCtx.imageSmoothingEnabled = state.style !== 'pixel';
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(A.workCanvas, drawX, drawY, drawW, drawH);

    outCtx.globalCompositeOperation = 'screen';
    outCtx.imageSmoothingEnabled = true;
    const hasFilter = typeof outCtx.filter === 'string';
    const bloomScale =
      (state.style === 'watercolor'
        ? 0.72
        : state.style === 'oil'
          ? 0.88
          : 1.0) * (isLight ? 0.65 : 1.0);
    if (hasFilter) {
      outCtx.filter = `blur(${Math.max(4, Math.round(cw * 0.007))}px)`;
      outCtx.globalAlpha = 0.50 * bloomScale;
      outCtx.drawImage(A.glowCanvas, drawX, drawY, drawW, drawH);

      outCtx.filter = `blur(${Math.max(12, Math.round(cw * 0.020))}px)`;
      outCtx.globalAlpha = 0.34 * bloomScale;
      outCtx.drawImage(A.glowCanvas, drawX, drawY, drawW, drawH);
      outCtx.filter = 'none';
    } else {
      outCtx.globalAlpha = 0.30 * bloomScale;
      outCtx.drawImage(A.glowCanvas, drawX, drawY, drawW, drawH);
    }

    if (state.style === 'oil' && linenPattern) {
      outCtx.globalCompositeOperation = 'overlay';
      outCtx.globalAlpha = isLight ? 0.36 : 0.46;
      outCtx.fillStyle = linenPattern;
      outCtx.fillRect(0, 0, cw, ch);

      outCtx.globalCompositeOperation = 'soft-light';
      outCtx.globalAlpha = isLight ? 0.16 : 0.26;
      const glaze = outCtx.createLinearGradient(0, 0, cw, ch);
      glaze.addColorStop(0, 'rgba(255, 240, 212, 0.55)');
      glaze.addColorStop(0.55, 'rgba(130, 118, 120, 0.14)');
      glaze.addColorStop(1, isLight ? 'rgba(140, 128, 118, 0.35)' : 'rgba(32, 22, 24, 0.65)');
      outCtx.fillStyle = glaze;
      outCtx.fillRect(0, 0, cw, ch);
    } else if (state.style === 'watercolor' && paperPattern) {
      outCtx.globalCompositeOperation = 'multiply';
      outCtx.globalAlpha = isLight ? 0.18 : 0.22;
      outCtx.fillStyle = paperPattern;
      outCtx.fillRect(0, 0, cw, ch);

      outCtx.globalCompositeOperation = 'overlay';
      outCtx.globalAlpha = isLight ? 0.28 : 0.30;
      outCtx.fillStyle = paperPattern;
      outCtx.fillRect(0, 0, cw, ch);
    }

    outCtx.globalCompositeOperation = 'multiply';
    outCtx.globalAlpha = 1;
    const vig = outCtx.createRadialGradient(
      cw * 0.52,
      ch * 0.48,
      Math.min(cw, ch) * 0.30,
      cw * 0.5,
      ch * 0.5,
      Math.max(cw, ch) * 0.80
    );
    vig.addColorStop(0, 'rgba(255, 255, 255, 1)');
    vig.addColorStop(0.78, isLight ? 'rgba(246, 240, 232, 1)' : 'rgba(232, 218, 214, 1)');
    vig.addColorStop(
      1,
      isLight ? 'rgba(218, 208, 196, 1)' : state.style === 'oil' ? 'rgba(148, 124, 124, 1)' : 'rgba(168, 144, 144, 1)'
    );
    outCtx.fillStyle = vig;
    outCtx.fillRect(0, 0, cw, ch);

    // Seamless bottom fade into site background (#F6EFE6 in light, #2D2424 in dark)
    outCtx.globalCompositeOperation = 'source-over';
    const edgeGrad = outCtx.createLinearGradient(0, ch * 0.76, 0, ch);
    if (isLight) {
      edgeGrad.addColorStop(0, 'rgba(246, 239, 230, 0)');
      edgeGrad.addColorStop(0.65, 'rgba(246, 239, 230, 0.36)');
      edgeGrad.addColorStop(1, 'rgba(246, 239, 230, 0.90)');
    } else {
      edgeGrad.addColorStop(0, 'rgba(45, 36, 36, 0)');
      edgeGrad.addColorStop(0.65, 'rgba(45, 36, 36, 0.35)');
      edgeGrad.addColorStop(1, 'rgba(45, 36, 36, 0.88)');
    }
    outCtx.fillStyle = edgeGrad;
    outCtx.fillRect(0, ch * 0.76, cw, ch * 0.24);

    if (state.style !== 'oil' && state.style !== 'watercolor' && !isMediaStyle(state.style)) {
      const grainFrame = grainFrames[Math.floor(frameIndex / 3) % grainFrames.length];
      outCtx.globalCompositeOperation = 'overlay';
      outCtx.globalAlpha = state.style === 'riso' ? 0.20 : state.style === 'pixel' ? 0.14 : 0.16;
      outCtx.imageSmoothingEnabled = false;
      outCtx.drawImage(grainFrame, 0, 0, cw, ch);
    }

    outCtx.restore();
    frameIndex++;
  }

  function tick(nowMs: number): void {
    if (destroyed) return;
    rafId = requestAnimationFrame(tick);

    if (state.paused || !isVisible || document.hidden) {
      lastFrameMs = nowMs;
      return;
    }

    const styleFps = isMediaStyle(state.style) ? Math.min(state.fps, MEDIA_FPS[state.style]) : state.fps;
    const effectiveFps = isCompactMobile ? Math.min(styleFps, 24) : styleFps;
    const interval = 1000 / effectiveFps;
    if (!lastFrameMs) {
      lastFrameMs = nowMs;
      renderFrame(elapsedSec);
      return;
    }

    const dtMs = nowMs - lastFrameMs;
    if (dtMs < interval) return;

    elapsedSec = (elapsedSec + Math.min(dtMs, 100) / 1000) % LOOP_DURATION;
    lastFrameMs = nowMs - (dtMs % interval);
    renderFrame(elapsedSec);
  }

  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0].intersectionRatio > 0;
      },
      { threshold: 0.01 }
    );
    io.observe(outCanvas);
  }

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      renderFrame(elapsedSec);
    });
    ro.observe(outCanvas);
  }

  renderFrame(elapsedSec);
  if (!reducedMotion) {
    rafId = requestAnimationFrame(tick);
  }

  return {
    setStyle(nextStyle: DioramaStyle) {
      if (state.style === nextStyle) return;
      state.style = nextStyle;
      renderFrame(elapsedSec);
    },
    setWeather(nextWeather: DioramaWeather) {
      if (state.weather === nextWeather) return;
      state.weather = nextWeather;
      renderFrame(elapsedSec);
    },
    setTheme(nextTheme: DioramaTheme) {
      if (state.theme === nextTheme) return;
      state.theme = nextTheme;
      renderFrame(elapsedSec);
    },
    setPaused(paused: boolean) {
      state.paused = Boolean(paused);
      if (!state.paused) lastFrameMs = performance.now();
    },
    renderOnce() {
      renderFrame(elapsedSec);
    },
    destroy() {
      destroyed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
    },
  };
}
