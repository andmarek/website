/**
 * "Kerry Park" — the view from Queen Anne on a wet evening: the Needle close
 * by, downtown behind it, Elliott Bay and a ghost of Rainier through the cloud,
 * the park's steel sculpture against the sky, and rain on the terrace.
 * Blue hour in the rain in dark mode, a clear afternoon after it in light.
 */

import { C, H, R, W, buf, clamp, thr, continuousClock, dith, ellipse, gl, hash2, init, line, mixc, noise2, polygon, present, put } from './pix';
import type { Post } from './pix';

const HZ = 104; // the far shore across the bay
const WALL = 146; // top of the terrace wall
const DECK = 152; // where the wet terrace starts
const NX = 150; // the Needle
const LAMP: [number, number] = [520, 88];
const FOCUS_X = 200;

interface Pal extends Post {
  night: boolean;
  wet: boolean;
  sky: number[];
  skyIdx: (x: number, y: number) => number;
  cloud: [number, number];
  ghost: [number, number];
  ghostA: number;
  land: number;
  crane: number;
  sea: number[];
  seaGlint: number;
  tower: [number, number];
  winWarm: number;
  winCool: number;
  winRate: number;
  needle: [number, number, number];
  halo: number;
  trees: number[];
  house: [number, number];
  homeWin: number;
  sodium: number;
  steel: [number, number];
  wall: [number, number];
  deck: number[];
  lamp: [number, number];
  rain: number;
  rainLit: number;
  mist: number;
  bird: number;
  page: string;
}

// Blue hour in the rain, in the site's own dark palette: plum-ink shadows,
// mauve cloud lit rose from below by the city, and cream lamplight.
const BLUE_HOUR: Pal = {
  night: true,
  wet: true,
  sky: R(['#17161f', '#1b1a25', '#201e2b', '#262433', '#2d2a3b', '#363145', '#41394f', '#4e4358', '#5d4e61', '#6e5968', '#80656f']),
  skyIdx: (x, y) => (y / HZ) * 6.2 + 3.2 * Math.exp(-(((x - 300) / 170) ** 2) - (((y - HZ) / 34) ** 2)),
  cloud: [0, 0],
  ghost: [C('#6e6880'), C('#6e6880')],
  ghostA: 0.16,
  land: C('#1c1b27'),
  crane: C('#6a4a52'),
  sea: R(['#15141e', '#1a1924', '#201e2b', '#272434']),
  seaGlint: C('#ecbf98'),
  tower: [C('#18171f'), C('#22202c')],
  winWarm: C('#f3d3a8'),
  winCool: C('#cfc4dc'),
  winRate: 0.4,
  needle: [C('#15141d'), C('#2e2b3a'), C('#dacfdc')],
  halo: C('#ffe1ba'),
  trees: R(['#100f17', '#15141d', '#1b1a25', '#23212f']),
  house: [C('#18171f'), C('#23212c')],
  homeWin: C('#f2c590'),
  sodium: C('#efb28a'),
  steel: [C('#0f0e15'), C('#4c4658')],
  wall: [C('#34313f'), C('#24232f')],
  deck: R(['#1c1b27', '#201f2c', '#242331', '#292837', '#2f2d3e']),
  lamp: [C('#100f16'), C('#ffdaab')],
  rain: C('#a096b0'),
  rainLit: C('#ffdcae'),
  mist: C('#584f67'),
  bird: C('#17161f'),
  page: '#262535',
  vignette: '#6a5f7c',
  vigAmt: 0.45,
  lift: '#0b0a10',
  grain: 0.08,
  glow: [0.75, 0.45],
};

// A clear afternoon after the rain: blue sky, clouds drifting, Rainier out,
// the bay glittering, and the terrace dry and warm in the site's cream.
const SUNNY: Pal = {
  night: false,
  wet: false,
  sky: R(['#5d84ab', '#698eb3', '#7698ba', '#84a3c2', '#93aeca', '#a3bad1', '#b3c6d8', '#c3d2de', '#d2dce3', '#dfe5e7', '#eaece8']),
  skyIdx: (x, y) => (y / HZ) * 8.6 + 1.3 * Math.exp(-(((x - 540) / 140) ** 2) - ((y / 50) ** 2)),
  cloud: [C('#bccada'), C('#fbfaf5')],
  ghost: [C('#b8c4d3'), C('#f5f6f2')],
  ghostA: 0.92,
  land: C('#6e8296'),
  crane: C('#c4705e'),
  sea: R(['#3e6687', '#497192', '#557c9c', '#6388a6']),
  seaGlint: C('#ffffff'),
  tower: [C('#8392a3'), C('#b2bec9')],
  winWarm: C('#c4d1dc'),
  winCool: C('#dce6ed'),
  winRate: 0.3,
  needle: [C('#56606b'), C('#848e99'), C('#f3f2ee')],
  halo: C('#f3f2ee'),
  trees: R(['#2d4739', '#395743', '#4a6a4e', '#5f8159']),
  house: [C('#9ba5ae'), C('#b9a894')],
  homeWin: C('#d8e0e6'),
  sodium: C('#d8d8d2'),
  steel: [C('#30343a'), C('#7a8087')],
  wall: [C('#ece5d9'), C('#d8cfc1')],
  deck: R(['#d6ccbd', '#ddd4c6', '#e4dccf', '#eae3d8', '#efe9df']),
  lamp: [C('#3a3f44'), C('#e9e9e3')],
  rain: C('#ffffff'),
  rainLit: C('#ffffff'),
  mist: C('#ffffff'),
  bird: C('#4b5661'),
  page: '#f5f0e8',
  vignette: '#c7bdb0',
  vigAmt: 0.28,
  lift: '#0c0b0a',
  grain: 0.06,
  glow: [0.25, 0.15],
};

/* ------------------------------------------------------------------ scene */

// Downtown from Queen Anne, front row: x, width, top. Columbia Center (x 278) is the
// tall dark one with setbacks; 1201 Third (x 300) has the pointed crown.
const TOWERS: Array<[number, number, number]> = [
  [206, 6, 94], [213, 9, 82], [224, 7, 88], [233, 12, 66], [247, 6, 76], [255, 10, 60], [267, 8, 72],
  [278, 12, 46], [292, 6, 64], [300, 10, 56], [312, 6, 74], [320, 9, 68], [331, 7, 86], [340, 10, 80],
  [352, 6, 94], [360, 8, 99],
];

const hillY = (x: number) => 119 + 15 * (x / W) + 3 * noise2(x * 0.05, 1) + 2.5 * noise2(x * 0.17, 2);

function blend(x: number, y: number, c: number, a: number) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = y * W + x;
  buf[i] = mixc(buf[i], c, a);
}

interface Scene {
  base: Uint32Array;
  baseGl: Uint8Array;
  homes: Array<[number, number]>;
  sky: Uint8Array;
}
const scenes = new Map<boolean, Scene>();

// Cumulus for the clear afternoon, drifting behind everything; same wrap trick as the fog.
const CLOUD_H = 62;
let cloudTile: Float32Array | null = null;
function clouds(): Float32Array {
  if (cloudTile) return cloudTile;
  cloudTile = new Float32Array(MIST_W * CLOUD_H);
  for (let y = 0; y < CLOUD_H; y++) {
    const band = Math.pow(Math.sin((y / CLOUD_H) * Math.PI), 0.7);
    for (let x = 0; x < MIST_W; x++) {
      const f = (xx: number) => noise2(xx * 0.016 + 7, y * 0.085) * 0.65 + noise2(xx * 0.05, y * 0.17 + 3) * 0.35;
      const n = f(x) + (f(x - MIST_W) - f(x)) * (x / MIST_W);
      cloudTile[y * MIST_W + x] = clamp((n - 0.6) * 5) * band;
    }
  }
  return cloudTile;
}

// Fog that drifts across the Needle's top and the towers, sampled from a wide tile.
const MIST_W = 1152;
const MIST_Y = 34;
const MIST_H = 48;
let mistTile: Float32Array | null = null;
function mist(): Float32Array {
  if (mistTile) return mistTile;
  mistTile = new Float32Array(MIST_W * MIST_H);
  for (let y = 0; y < MIST_H; y++) {
    const band = Math.sin((y / MIST_H) * Math.PI);
    for (let x = 0; x < MIST_W; x++) {
      // Wrap horizontally so the drift loops without a seam.
      const a = noise2(x * 0.012, y * 0.08);
      const b = noise2((x - MIST_W) * 0.012, y * 0.08);
      const n = a + (b - a) * (x / MIST_W);
      mistTile[y * MIST_W + x] = clamp((n - 0.48) * 2.4) * band;
    }
  }
  return mistTile;
}

function paintScene(P: Pal): Scene {
  buf.fill(0);
  gl.fill(0);

  // A low cloud deck, mottled, with grey curtains of rain hanging from it.
  for (let y = 0; y < HZ; y++) {
    for (let x = 0; x < W; x++) {
      const deck = noise2(x * 0.009 + 3, y * 0.06) * 0.6 + noise2(x * 0.03, y * 0.11) * 0.4;
      const curtain = (noise2(x * 0.06 + y * 0.025, 5) - 0.5) * 0.7;
      const v = P.wet ? P.skyIdx(x, y) + (deck - 0.5) * 1.8 + curtain : P.skyIdx(x, y) + (deck - 0.5) * 0.5;
      put(x, y, dith(x, y, v, P.sky));
    }
  }
  const skyOnly = buf.slice();

  // Rainier: a pale suggestion through the rain, or out in full on a clear day,
  // lit from the west with its glaciers streaking down from the summit.
  for (let x = 400; x < W; x++) {
    const u = (x - 478) / 104;
    if (Math.abs(u) >= 1) continue;
    const h = 40 * Math.pow(1 - Math.pow(Math.abs(u), 1.4), 2.2);
    const top = HZ - h;
    const bottom = P.wet ? top + Math.max(3, h * 0.55) : HZ;
    for (let y = Math.ceil(top); y < bottom; y++) {
      if (P.wet) {
        blend(x, y, P.ghost[1], P.ghostA * (0.6 + 0.4 * noise2(x * 0.2, y * 0.3)));
        continue;
      }
      const streak = noise2((x + (y - top) * 0.7 * Math.sign(u)) * 0.3, y * 0.2) - 0.5;
      const lit = clamp(0.55 + u * 1.3 + streak * 0.9);
      const c = dith(x, y, lit * 3, [P.ghost[0], mixc(P.ghost[0], P.ghost[1], 0.4), mixc(P.ghost[0], P.ghost[1], 0.75), P.ghost[1]]);
      blend(x, y, c, P.ghostA * (1 - clamp((y - top) / (h + 1)) * 0.75));
    }
  }

  // West Seattle and the port across the bay.
  for (let x = 0; x < W; x++) {
    const top = HZ - 2 - 4 * clamp((x - 400) / 120) - 1.5 * noise2(x * 0.06, 4);
    for (let y = Math.round(top); y <= HZ; y++) put(x, y, P.land);
    if (P.night && hash2(x, 21) > 0.8) put(x, HZ - 1, P.sodium, 1);
  }
  for (const cx of [392, 404, 416]) {
    line(cx - 2, HZ - 1, cx, HZ - 10, P.crane);
    line(cx + 2, HZ - 1, cx, HZ - 10, P.crane);
    line(cx - 7, HZ - 11, cx + 4, HZ - 11, P.crane);
    line(cx - 7, HZ - 11, cx - 2, HZ - 15, P.crane);
  }

  // Elliott Bay.
  for (let y = HZ + 1; y < WALL; y++) {
    for (let x = 0; x < W; x++) put(x, y, dith(x, y, 1.2 + (noise2(x * 0.05, y * 0.6) - 0.5) * 1.6 + (y - HZ) * 0.04, P.sea));
  }

  // A hazier back row of towers between and behind the front ones.
  for (let i = 0; i < 22; i++) {
    const bx = 210 + Math.floor(hash2(i, 31) * 150);
    const bw = 4 + Math.floor(hash2(i, 32) * 6);
    const top = 70 + Math.floor(hash2(i, 33) * 28);
    const c = mixc(P.tower[0], dith(bx, top, P.skyIdx(bx, top), P.sky), 0.45);
    for (let x = bx; x < bx + bw; x++) for (let y = top; y < 128; y++) put(x, y, c);
    if (P.night) for (let y = top + 3; y < 124; y += 3) for (let x = bx + 1; x < bx + bw - 1; x += 2) if (hash2(x * 1.3, y * 2.9) < 0.18) put(x, y, mixc(P.winWarm, c, 0.4), 1);
  }

  // Downtown's front row: lit floors, some warm, some cool, the odd crown light.
  for (const [bx, bw, top] of TOWERS) {
    for (let x = bx; x < bx + bw; x++) for (let y = top; y < 128; y++) put(x, y, x === bx + bw - 1 ? P.tower[1] : P.tower[0]);
    if (bx === 278) {
      // Columbia Center's stepped top.
      for (let x = bx + 2; x < bx + bw - 2; x++) for (let y = top - 5; y < top; y++) put(x, y, P.tower[0]);
      for (let x = bx + 4; x < bx + bw - 4; x++) for (let y = top - 9; y < top - 5; y++) put(x, y, P.tower[0]);
      line(bx + 6, top - 13, bx + 6, top - 9, P.tower[0]);
    }
    if (bx === 300) polygon([[bx, top], [bx + bw / 2, top - 8], [bx + bw - 1, top]], P.tower[0]);
    if (bx === 233) for (let x = bx; x < bx + 4; x++) for (let y = top; y < top + 8; y++) put(x, y, dith(x, y, P.skyIdx(x, y), P.sky));
    const warm = hash2(bx, 3) > 0.45;
    for (let y = top + 3; y < 126; y += 3) {
      const floorOn = hash2(bx, y) > 0.25;
      for (let x = bx + 1; x < bx + bw - 1; x += 2) {
        if (floorOn && hash2(x * 2.3, y * 1.1) < P.winRate) put(x, y, warm ? P.winWarm : P.winCool, P.night ? 1 : 0);
      }
    }
    if (P.night && hash2(bx, 9) > 0.7) for (let x = bx; x < bx + bw; x++) put(x, top, P.winCool, 1);
  }

  // The Space Needle, close enough to fill the sky.
  {
    const [body, rim, lit] = P.needle;
    for (const s of [-1, 1]) {
      line(NX + s * 3, 40, NX + s * 1, 74, body);
      line(NX + s * 1, 74, NX + s * 9, 132, body);
      line(NX + s * 4, 40, NX + s * 2, 74, body);
      line(NX + s * 2, 74, NX + s * 10, 132, body);
    }
    line(NX, 40, NX, 132, body);
    for (let y = 80; y < 132; y += 9) line(NX - 1 - (y - 74) * 0.14, y, NX + 1 + (y - 74) * 0.14, y, body);
    line(NX - 3, 74, NX + 3, 74, rim);
    line(NX - 4, 75, NX + 4, 75, body);
    // The halo, the saucer and its roof, and the spire.
    polygon([[NX - 13, 33], [NX + 13, 33], [NX + 8, 38], [NX - 8, 38]], body);
    line(NX - 13, 33, NX + 13, 33, rim);
    line(NX - 8, 39, NX + 8, 39, body);
    polygon([[NX - 9, 32], [NX - 5, 28], [NX + 5, 28], [NX + 9, 32]], body);
    polygon([[NX - 4, 27], [NX, 23], [NX + 4, 27]], body);
    line(NX, 23, NX, 10, body);
    for (let x = NX - 12; x <= NX + 12; x += 2) put(x, 34, P.night ? P.halo : lit, 1);
    if (P.night) {
      for (let x = NX - 7; x <= NX + 7; x += 3) put(x, 37, P.halo, 1);
      // Uplights catching the inside of the legs.
      for (let y = 90; y < 130; y += 2) if (hash2(y, 4) > 0.4) put(NX + (hash2(y, 5) > 0.5 ? 1 : -1) * (1 + (y - 74) * 0.14), y, lit, 1);
    } else {
      line(NX - 9, 31, NX + 9, 31, lit);
      line(NX - 4, 27, NX + 4, 27, lit);
    }
  }

  // Queen Anne falling away below the park: trees, roofs, porch lights, streetlights.
  const homes: Scene['homes'] = [];
  for (let x = 0; x < W; x++) {
    const top = hillY(x) - 4 * Math.pow(noise2(x * 0.11, 8), 2) * 3;
    for (let y = Math.round(top); y < WALL; y++) put(x, y, dith(x, y, 3 - (y - top) * 0.12 + (noise2(x * 0.3, y * 0.3) - 0.5) * 1.8, P.trees));
  }
  for (let i = 0; i < 26; i++) {
    const hx = 170 + hash2(i, 1) * 400;
    const hy = hillY(hx) + 4 + hash2(i, 2) * 14;
    const w = 5 + ((hash2(i, 3) * 4) | 0);
    if (hash2(i, 6) > 0.4) polygon([[hx - 1, hy], [hx + w / 2, hy - 3], [hx + w, hy]], mixc(P.house[1], P.trees[2], 0.45));
    if (hash2(i, 4) > (P.night ? 0.25 : 0.8)) {
      put(hx + 1 + ((hash2(i, 5) * (w - 2)) | 0), hy + 1, P.homeWin, P.night ? 1 : 0);
      homes.push([hx, hy]);
    }
  }
  for (let k = 0; k < 2; k++) {
    for (let s = 0; s < 9; s++) {
      const x = 200 + k * 160 + s * 18;
      const y = hillY(x) + 5 + s * 1.6;
      if (y < WALL - 1) put(x, y, P.sodium, P.night ? 1 : 0);
    }
  }

  // A big-leaf maple at the park's edge, its branches framing the view.
  {
    const bark = P.steel[0];
    const limbs: Array<[number, number, number, number, number]> = [
      [24, WALL, 34, 70, 3.2],
      [34, 70, 30, 18, 2.4],
      [34, 72, 74, 34, 1.8],
      [74, 34, 112, 20, 1.2],
      [30, 40, 4, 10, 1.4],
      [32, 28, 60, 4, 1.2],
    ];
    for (const [x0, y0, x1, y1, r] of limbs) {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        ellipse(x0 + (x1 - x0) * u + Math.sin(u * 5) * 1.2, y0 + (y1 - y0) * u, r * (1 - u * 0.35), r * (1 - u * 0.35), bark);
      }
    }
    // Leaf clusters, dark against the sky, catching a little light on their tops.
    for (let i = 0; i < 46; i++) {
      const u = hash2(i, 41);
      const cx = -6 + u * 128 + (hash2(i, 42) - 0.5) * 10;
      const cy = 2 + hash2(i, 43) * (36 - u * 18) + u * 6;
      const rx = 5 + hash2(i, 44) * 9;
      const ry = 3 + hash2(i, 45) * 4;
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
        for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
          if (d > 1 - noise2(x * 0.4, y * 0.4) * 0.6) continue;
          put(x, y, dith(x, y, 0.4 + (cy - y) / ry * 0.9 + (noise2(x * 0.5, y * 0.7) - 0.5), P.trees));
        }
      }
    }
  }

  // The terrace wall, a bench against it, and the lamp at the end.
  for (let x = 0; x < W; x++) {
    put(x, WALL, P.wall[0]);
    for (let y = WALL + 1; y < DECK; y++) put(x, y, mixc(P.wall[1], P.wall[0], (hash2(x, y) - 0.5) * 0.2 + 0.1));
  }
  for (let x = 400; x <= 428; x++) put(x, 143, P.steel[0]), put(x, 147, P.steel[0]);
  for (const lx of [402, 426]) line(lx, 141, lx, 151, P.steel[0]);
  {
    const [lx, ly] = LAMP;
    const [iron, glass] = P.lamp;
    line(lx, ly + 4, lx, DECK + 2, iron);
    line(lx - 1, DECK + 1, lx + 1, DECK + 1, iron);
    ellipse(lx, ly, 2.4, 3.2, glass, P.night ? 1 : 0);
    line(lx - 3, ly - 4, lx + 3, ly - 4, iron);
    put(lx, ly - 5, iron);
    line(lx - 2, ly + 4, lx + 2, ly + 4, iron);
  }

  // The wet terrace, darkest underfoot, catching the sky's glow further out.
  for (let y = DECK; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = 2.8 - (y - DECK) * 0.07 + (noise2(x * 0.08, y * 0.5) - 0.5) * 1.2 + (hash2(x, y) - 0.5) * 0.5;
      put(x, y, dith(x, y, v, P.deck));
    }
  }

  const sky = new Uint8Array(W * H);
  for (let i = 0; i < W * HZ; i++) sky[i] = buf[i] === skyOnly[i] ? 1 : 0;
  return { base: buf.slice(), baseGl: gl.slice(), homes, sky };
}

/* ------------------------------------------------------------- animation */

const PUDDLES: Array<[number, number, number, number]> = [
  [236, 166, 44, 4.5],
  [470, 172, 36, 4],
  [96, 175, 28, 3.2],
];

function frame(t: number, P: Pal, S: Scene) {
  buf.set(S.base);
  gl.set(S.baseGl);

  if (P.wet) {
    // Fog drifting across the top of the Needle and the towers.
    const M = mist();
    const off = Math.floor(t * 4);
    for (let y = 0; y < MIST_H; y++) {
      for (let x = 0; x < W; x++) {
        const a = M[y * MIST_W + ((x + off) % MIST_W)];
        if (a > 0) blend(x, MIST_Y + y, P.mist, a * 0.55);
      }
    }
  } else {
    // Clouds drifting behind the city, lit on top, with hard dithered edges.
    const T = clouds();
    const off = Math.floor(t * 2.5);
    for (let y = 0; y < CLOUD_H; y++) {
      for (let x = 0; x < W; x++) {
        if (!S.sky[(y + 2) * W + x]) continue;
        const tx = (x + off) % MIST_W;
        const a = T[y * MIST_W + tx];
        // A narrow dither band keeps the edges crisp instead of speckled.
        if (a <= 0.14 + (thr(tx, y) - 0.5) * 0.1) continue;
        const above = y > 2 ? T[(y - 3) * MIST_W + tx] : 0;
        const lit = clamp(0.35 + (a - above) * 3 + (1 - y / CLOUD_H) * 0.4);
        put(x, y + 2, dith(tx, y, lit * 2, [P.cloud[0], mixc(P.cloud[0], P.cloud[1], 0.55), P.cloud[1]]));
      }
    }
    // Gulls riding the wind over the bay.
    for (let i = 0; i < 3; i++) {
      const gx = 640 - ((t * (9 + i * 4) + i * 260) % 760);
      const gy = 58 + i * 11 + Math.sin(t * 0.6 + i * 2) * 4;
      const flap = Math.sin(t * 6 + i * 2) > 0.2 ? 1 : 0;
      line(gx - 3, gy - flap, gx - 1, gy, P.bird);
      line(gx - 1, gy, gx + 1, gy, P.bird);
      line(gx + 1, gy, gx + 3, gy - flap, P.bird);
    }
  }

  if (P.night && Math.sin(t * 2.6) > 0.7) put(NX, 10, C('#ff6a55'), 1);

  // Light on the bay, and a ferry crossing to Bainbridge.
  for (let y = HZ + 2; y < 124; y += 2) {
    for (let x = 360; x < W; x += 1) {
      if (Math.sin(x * 0.3 + y * 2.1 + t * 1.4) * Math.sin(x * 0.05 - t * 0.5 + y) > 0.86 && hash2(x >> 2, y) > 0.6) put(x, y, P.seaGlint, P.night ? 1 : 0);
    }
  }
  {
    // Out from behind the towers and off toward Bainbridge.
    const fx = 600 - ((t * 5 + 120) % 260);
    if (fx > 380) {
    const y = 110;
    line(fx - 7, y + 1, fx + 7, y + 1, P.land);
    line(fx - 6, y, fx + 6, y, P.night ? P.winWarm : C('#eef0ea'));
    line(fx - 4, y - 1, fx + 4, y - 1, P.night ? P.land : C('#eef0ea'));
    if (P.night) for (let k = 1; k < 7; k++) if (Math.sin(t * 3 + k) > 0) put(fx + (k & 1 ? 1 : -1), y + 2 + k, P.winWarm, 1);
    }
  }

  // A window going dark, another coming on.
  if (P.night) {
    for (let k = 0; k < S.homes.length; k += 5) {
      const [hx, hy] = S.homes[k];
      if (Math.sin(t * 0.21 + k * 1.7) > 0.8) put(hx + 1, hy + 1, P.house[0]);
    }
  }

  if (!P.wet) return;

  // The lamp's reflection, smeared and trembling on the wet stone.
  const [lx] = LAMP;
  for (let y = DECK + 1; y < H; y++) {
    const d = y - DECK;
    const wob = Math.round(Math.sin(y * 1.7 + t * 6) * (0.6 + d * 0.04));
    const w = 1 + d * 0.08;
    for (let x = Math.floor(lx - w); x <= lx + w; x++) {
      if (Math.sin(y * 2.3 - t * 4 + x) > -0.2) blend(x + wob, y, P.lamp[1], (P.night ? 0.7 : 0.35) * (1 - d / 40));
    }
    if (P.night) for (let x = 0; x < W; x += 1) if (Math.abs(x - NX) < 3 && hash2(x, y + Math.floor(t * 3)) > 0.7) blend(x, y, P.halo, 0.25 * (1 - d / 30));
  }

  // Puddles mirror the wall and the hill above, broken up by drops landing.
  for (const [px, py, prx, pry] of PUDDLES) {
    for (let y = Math.ceil(py - pry); y <= py + pry; y++) {
      const span = prx * Math.sqrt(Math.max(0, 1 - ((y - py) / pry) ** 2)) * (0.85 + 0.15 * noise2(y, px));
      for (let x = Math.ceil(px - span); x <= px + span; x++) {
        const sy = Math.max(0, Math.min(H - 1, 2 * WALL - y - (py - WALL) * 0.6));
        const src = S.base[Math.round(sy) * W + x];
        buf[y * W + x] = mixc(src, P.deck[0], 0.35);
      }
    }
    for (let k = 0; k < 3; k++) {
      const ph = (t * 0.8 + k * 0.37 + px * 0.01) % 1;
      const seed = Math.floor(t * 0.8 + k * 0.37 + px * 0.01);
      const cx = px + (hash2(seed, k + px) - 0.5) * prx * 1.2;
      const cy = py + (hash2(k + px, seed) - 0.5) * pry;
      const r = 1 + ph * 6;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        blend(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * 0.35, P.rain, 0.5 * (1 - ph));
      }
    }
  }

  // Rain: a fine far layer and a heavier near one, slanting in off the Sound.
  const lamp = LAMP;
  for (let i = 0; i < 420; i++) {
    const near = i % 3 === 0;
    const speed = near ? 260 : 170;
    const len = near ? 5 : 2;
    const fall = H + 30;
    const yy = ((hash2(i, 7) * fall + t * speed) % fall) - 15;
    const xx = ((hash2(i, 3) * (W + 60) - yy * 0.28) % (W + 60) + W + 60) % (W + 60) - 30;
    const inCone = Math.abs(xx - lamp[0]) < (yy - lamp[1]) * 0.55 + 4 && yy > lamp[1] - 4 && yy < DECK + 4;
    const c = inCone ? P.rainLit : P.rain;
    const a = inCone ? 0.85 : near ? (P.night ? 0.38 : 0.5) : P.night ? 0.2 : 0.3;
    for (let k = 0; k < len; k++) blend(xx - k * 0.28, yy - k, c, a * (1 - k / (len + 1)));
  }

  // Drops gathering and falling from the maple.
  for (let i = 0; i < 8; i++) {
    const per = 1.6 + hash2(i, 51) * 1.4;
    const ph = (t / per + hash2(i, 52)) % 1;
    const dx = 10 + hash2(i, 53) * 100;
    const dy = 22 + hash2(i, 54) * 14;
    const y = dy + ph * ph * 140;
    if (y < WALL) blend(dx, y, P.rain, ph < 0.1 ? 0.9 : 0.6);
  }

  // Splashes on the terrace.
  for (let i = 0; i < 40; i++) {
    const per = 0.5 + hash2(i, 1) * 0.7;
    const ph = (t / per + hash2(i, 2)) % 1;
    if (ph > 0.18) continue;
    const seed = Math.floor(t / per + hash2(i, 2));
    const x = hash2(seed, i) * W;
    const y = DECK + 2 + hash2(i, seed) * (H - DECK - 3);
    const c = Math.abs(x - lx) < 30 ? P.rainLit : P.rain;
    blend(x, y, c, 0.6);
    if (ph < 0.09) {
      blend(x - 1, y - 1, c, 0.45);
      blend(x + 1, y - 1, c, 0.45);
    }
  }
}

/* --------------------------------------------------------------- present */

const clock = continuousClock();

/** Draws one frame of the Kerry Park header onto ctx (cw by ch device pixels). */
export function drawKerryPark(ctx: CanvasRenderingContext2D, cw: number, ch: number, tSec: number, isLight: boolean): void {
  init();
  const t = clock(tSec);
  const P = isLight ? SUNNY : BLUE_HOUR;
  let S = scenes.get(isLight);
  if (!S) {
    S = paintScene(P);
    scenes.set(isLight, S);
  }
  frame(t, P, S);
  present(ctx, cw, ch, t, P, FOCUS_X);
}
