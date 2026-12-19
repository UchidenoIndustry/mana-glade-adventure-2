// Adventure 2: Echo Ruins Terraces — 16-bit Secret of Mana / Zelda Inspired Pixel Art World & Gimmick Generator
// Pure Node.js — zero external deps, deterministic crisp pixel art with selective colored outlines!

const fs = require('node:fs');
const path = require('node:path');
const { encodePng, makeCanvas, setPx, getPxAlpha, fillRect, composite, scaleNN } = require('./imagelib.cjs');

const OUT_DIR = path.resolve(__dirname, '../public/assets/world');
const WORK_DIR = path.resolve(__dirname, '../work/world-inspect');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(WORK_DIR, { recursive: true });

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pxHash(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const PAL = {
  leaf: [
    [16, 48, 54],
    [24, 78, 66],
    [42, 126, 76],
    [76, 174, 82],
    [134, 218, 90],
    [206, 246, 124],
  ],
  blossom: [
    [146, 60, 82],
    [214, 114, 134],
    [252, 178, 186],
    [255, 232, 232],
  ],
  bark: [
    [52, 28, 34],
    [82, 44, 40],
    [122, 70, 48],
    [164, 104, 62],
    [206, 148, 92],
  ],
  grass: [
    [34, 96, 66],
    [58, 136, 76],
    [86, 172, 84],
    [122, 202, 92],
    [168, 228, 108],
  ],
  terraceGrass: [
    [38, 108, 68],
    [66, 152, 80],
    [98, 190, 88],
    [140, 218, 98],
    [186, 242, 122],
  ],
  path: [
    [132, 86, 58],
    [178, 128, 82],
    [214, 170, 112],
    [238, 204, 144],
    [252, 232, 184],
  ],
  stone: [
    [44, 48, 68],
    [78, 86, 112],
    [124, 132, 150],
    [176, 180, 186],
    [224, 224, 214],
  ],
  cliff: [
    [60, 34, 40],
    [104, 58, 48],
    [148, 92, 62],
    [194, 134, 84],
    [228, 176, 116],
  ],
  water: [
    [24, 78, 136],
    [34, 124, 174],
    [58, 174, 206],
    [118, 224, 236],
    [226, 252, 255],
  ],
  crystal: [
    [20, 74, 96],
    [32, 144, 166],
    [76, 214, 216],
    [156, 250, 236],
    [248, 255, 240],
  ],
  gold: [
    [96, 46, 22],
    [166, 94, 30],
    [224, 152, 46],
    [252, 206, 82],
    [255, 246, 176],
  ],
  pot: [
    [78, 34, 34],
    [134, 62, 46],
    [188, 98, 64],
    [228, 144, 94],
    [252, 198, 144],
  ],
  bomb: [
    [62, 20, 44],
    [128, 30, 56],
    [204, 54, 64],
    [248, 114, 78],
    [255, 216, 128],
  ],
  shroomBounce: [
    [78, 20, 56],
    [150, 38, 96],
    [216, 72, 136],
    [252, 134, 176],
    [255, 214, 228],
  ],
  lantern: [
    [118, 46, 30],
    [206, 108, 38],
    [252, 184, 62],
    [255, 242, 158],
  ],
};

function applyOutline(img, outlineRgb) {
  const dirs4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const pts = [];
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (getPxAlpha(img, x, y) > 0) continue;
      for (const [dx, dy] of dirs4) {
        if (getPxAlpha(img, x + dx, y + dy) > 0) {
          pts.push([x, y]);
          break;
        }
      }
    }
  }
  for (const [x, y] of pts) setPx(img, x, y, outlineRgb);
}

function drawShadedEllipse(img, cx, cy, rx, ry, ramp, bias = 0) {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
    if (y < 1 || y >= img.h - 1) continue;
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      if (x < 1 || x >= img.w - 1) continue;
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1.0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - r2));
      const l = -nx * 0.4 - ny * 0.68 + nz * 0.55 + bias;
      const ci = l > 0.85 ? 4 : l > 0.35 ? 3 : l > -0.15 ? 2 : 1;
      setPx(img, x, y, ramp[ci]);
    }
  }
}

// ============================================================================
// CLASSIC FOREST PROPS (Trees, Bushes, Flowers, Lantern, Sign, Cliff, Grass, Candy)
// ============================================================================
function buildManaTree(seed = 1, withBlossoms = false) {
  const W = 64, H = 72;
  const img = makeCanvas(W, H);
  const rand = mulberry32(seed);
  const zBuf = new Float32Array(W * H).fill(-1e9);

  for (let y = 40; y <= 67; y++) {
    const t = (y - 40) / 27;
    const halfW = 5.2 + Math.pow(t, 2.2) * 5.2;
    for (let x = 0; x < W; x++) {
      const dx = x - 31.5;
      if (Math.abs(dx) <= halfW) {
        if (y > 65 && Math.abs(dx) < 2.2) continue;
        const nx = dx / Math.max(1, halfW);
        let shade = 2.4 - nx * 1.15 - (y < 48 ? 0.65 : 0);
        if (((x * 3 + Math.floor(y / 3)) % 5) === 0) shade -= 0.45;
        if (((x * 5 + Math.floor(y / 4)) % 7) === 0) shade += 0.3;
        setPx(img, x, y, PAL.bark[Math.max(1, Math.min(4, Math.round(shade)))]);
        zBuf[y * W + x] = 2 + (1 - Math.abs(nx));
      }
    }
  }

  const lobes = [
    { cx: 19, cy: 38, rx: 14, ry: 11, z: 4, bias: -0.45 },
    { cx: 45, cy: 38, rx: 14, ry: 11, z: 4, bias: -0.55 },
    { cx: 32, cy: 41, rx: 16, ry: 10, z: 5, bias: -0.35 },
    { cx: 16, cy: 29, rx: 13, ry: 11, z: 7, bias: +0.05 },
    { cx: 47, cy: 30, rx: 13, ry: 11, z: 7, bias: -0.2 },
    { cx: 32, cy: 31, rx: 16, ry: 12, z: 8, bias: +0.1 },
    { cx: 23, cy: 20, rx: 13, ry: 11, z: 10, bias: +0.45 },
    { cx: 40, cy: 21, rx: 12, ry: 10, z: 9.5, bias: +0.2 },
    { cx: 31, cy: 14, rx: 13, ry: 10, z: 11, bias: +0.65 },
  ];

  for (const lb of lobes) {
    for (let y = Math.floor(lb.cy - lb.ry - 2); y <= Math.ceil(lb.cy + lb.ry + 2); y++) {
      if (y < 2 || y >= H - 2) continue;
      for (let x = Math.floor(lb.cx - lb.rx - 2); x <= Math.ceil(lb.cx + lb.rx + 2); x++) {
        if (x < 2 || x >= W - 2) continue;
        const nx = (x - lb.cx) / lb.rx;
        const ny = (y - lb.cy) / lb.ry;
        const ang = Math.atan2(ny, nx);
        const ripple = 1.0 + 0.08 * Math.sin(ang * 7 + lb.cx) + 0.05 * Math.cos(ang * 11 + lb.cy);
        const r2 = (nx * nx + ny * ny) / (ripple * ripple);
        if (r2 > 1.0) continue;
        const nz = Math.sqrt(Math.max(0, 1 - r2));
        const depth = lb.z + nz * 3.0;
        const i = y * W + x;
        if (depth < zBuf[i]) continue;
        zBuf[i] = depth;
        const s = (-nx * 0.42 - ny * 0.72 + nz * 0.48) + lb.bias + Math.sin(x * 0.9 + y * 0.4) * Math.cos(y * 0.85 - x * 0.3) * 0.22;
        const ci = s > 1.05 ? 5 : s > 0.52 ? 4 : s > 0.02 ? 3 : s > -0.45 ? 2 : 1;
        setPx(img, x, y, PAL.leaf[ci]);
      }
    }
  }

  for (let y = 6; y < 46; y++) {
    for (let x = 8; x < 56; x++) {
      if (zBuf[y * W + x] < 4) continue;
      if (withBlossoms && rand() < 0.028 && y < 38) {
        const bIdx = y < 22 ? 3 : y < 30 ? 2 : 1;
        setPx(img, x, y, PAL.blossom[bIdx]);
        if (rand() < 0.55) setPx(img, x + 1, y, PAL.blossom[Math.max(0, bIdx - 1)]);
      }
    }
  }

  const dirs4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const outPts = [];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (getPxAlpha(img, x, y) > 0) continue;
      for (const [dx, dy] of dirs4) {
        const nx = x + dx, ny = y + dy;
        if (getPxAlpha(img, nx, ny) > 0) {
          outPts.push([x, y, zBuf[ny * W + nx] < 3.5 ? PAL.bark[0] : PAL.leaf[0]]);
          break;
        }
      }
    }
  }
  for (const [x, y, col] of outPts) setPx(img, x, y, col);
  return img;
}

function buildBush(withBerries = false) {
  const W = 32, H = 28;
  const img = makeCanvas(W, H);
  const zBuf = new Float32Array(W * H).fill(-1e9);
  const lobes = [
    { cx: 10, cy: 19, rx: 8, ry: 6.5, z: 3, bias: -0.2 },
    { cx: 22, cy: 19, rx: 8, ry: 6.5, z: 3, bias: -0.35 },
    { cx: 16, cy: 18, rx: 9, ry: 7.2, z: 5, bias: +0.05 },
    { cx: 15, cy: 12, rx: 8.5, ry: 6.5, z: 7, bias: +0.42 },
  ];
  for (const lb of lobes) {
    for (let y = 3; y < H - 2; y++) {
      for (let x = 2; x < W - 2; x++) {
        const nx = (x - lb.cx) / lb.rx;
        const ny = (y - lb.cy) / lb.ry;
        const rip = 1 + 0.09 * Math.sin(Math.atan2(ny, nx) * 6 + lb.cx);
        const r2 = (nx * nx + ny * ny) / (rip * rip);
        if (r2 > 1) continue;
        const nz = Math.sqrt(Math.max(0, 1 - r2));
        const d = lb.z + nz * 2.5;
        const idx = y * W + x;
        if (d < zBuf[idx]) continue;
        zBuf[idx] = d;
        const s = (-nx * 0.4 - ny * 0.72 + nz * 0.45) + lb.bias + Math.sin(x * 1.1 + y * 0.7) * 0.18;
        const ci = s > 1.0 ? 5 : s > 0.48 ? 4 : s > 0.0 ? 3 : s > -0.45 ? 2 : 1;
        setPx(img, x, y, PAL.leaf[ci]);
      }
    }
  }
  if (withBerries) {
    for (const [bx, by] of [[10, 16], [16, 12], [21, 17], [14, 20], [19, 13]]) {
      setPx(img, bx, by, [242, 76, 76]);
      setPx(img, bx + 1, by, [172, 34, 52]);
      setPx(img, bx, by - 1, [255, 168, 132]);
    }
  }
  applyOutline(img, PAL.leaf[0]);
  return img;
}

function buildBushStump() {
  const W = 32, H = 28;
  const img = makeCanvas(W, H);
  for (let x = 11; x <= 20; x++) {
    setPx(img, x, 23, PAL.leaf[2]);
    setPx(img, x, 24, PAL.leaf[1]);
  }
  fillRect(img, 14, 21, 4, 3, PAL.bark[3]);
  setPx(img, 15, 21, PAL.bark[4]);
  setPx(img, 16, 21, PAL.bark[4]);
  setPx(img, 10, 22, PAL.leaf[4]);
  setPx(img, 21, 22, PAL.leaf[3]);
  applyOutline(img, PAL.leaf[0]);
  return img;
}

function buildCutGrass(isCut = false) {
  const W = 24, H = 20;
  const img = makeCanvas(W, H);
  if (!isCut) {
    const blades = [
      [5, 17, 2, 10],  [7, 17, 5, 7],   [9, 18, 8, 5],
      [11, 18, 12, 4], [13, 18, 15, 5], [15, 17, 18, 7],
      [17, 17, 21, 10],[10, 18, 6, 9],  [14, 18, 19, 9],
    ];
    for (const [x0, y0, x1, y1] of blades) {
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const x = Math.round(x0 + (x1 - x0) * t);
        const y = Math.round(y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 1.4);
        const ci = t > 0.78 ? 5 : t > 0.45 ? 4 : t > 0.2 ? 3 : 2;
        setPx(img, x, y, PAL.leaf[ci]);
        if (t < 0.65) setPx(img, x + 1, y, PAL.leaf[Math.max(1, ci - 1)]);
      }
    }
    applyOutline(img, PAL.leaf[0]);
  } else {
    for (const sx of [6, 9, 12, 15, 18]) {
      setPx(img, sx, 16, PAL.leaf[4]);
      setPx(img, sx, 17, PAL.leaf[2]);
      setPx(img, sx + 1, 17, PAL.leaf[1]);
    }
  }
  return img;
}

function buildFlowers(style = 0) {
  const W = 24, H = 20;
  const img = makeCanvas(W, H);
  const blades = [
    [6, 17, 4, 11], [9, 18, 7, 10], [12, 18, 12, 9],
    [15, 18, 17, 10], [18, 17, 20, 12],
  ];
  for (const [x0, y0, x1, y1] of blades) {
    for (let s = 0; s <= 10; s++) {
      const t = s / 10;
      setPx(img, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), PAL.leaf[t > 0.65 ? 4 : 3]);
    }
  }
  const cols = [
    [[255, 250, 224], [252, 202, 76]],
    [[255, 168, 188], [234, 86, 118]],
    [[148, 228, 255], [72, 158, 232]],
  ][style % 3];
  for (const [fx, fy] of [[6, 10], [12, 8], [17, 10], [10, 13], [15, 14]]) {
    setPx(img, fx - 1, fy, cols[0]);
    setPx(img, fx + 1, fy, cols[0]);
    setPx(img, fx, fy - 1, cols[0]);
    setPx(img, fx, fy + 1, cols[1]);
    setPx(img, fx, fy, [255, 236, 112]);
  }
  applyOutline(img, PAL.leaf[0]);
  return img;
}

function buildLanternPost() {
  const W = 24, H = 40;
  const img = makeCanvas(W, H);
  for (let y = 7; y <= 37; y++) {
    setPx(img, 8, y, PAL.bark[3]);
    setPx(img, 9, y, PAL.bark[2]);
    setPx(img, 10, y, PAL.bark[1]);
  }
  for (let x = 8; x <= 17; x++) {
    setPx(img, x, 7, PAL.bark[4]);
    setPx(img, x, 8, PAL.bark[2]);
  }
  setPx(img, 16, 9, PAL.stone[2]);
  setPx(img, 16, 10, PAL.stone[1]);
  fillRect(img, 14, 11, 5, 2, PAL.stone[2]);
  fillRect(img, 14, 13, 5, 6, PAL.lantern[1]);
  fillRect(img, 15, 14, 3, 4, PAL.lantern[2]);
  fillRect(img, 15, 15, 2, 2, PAL.lantern[3]);
  fillRect(img, 14, 19, 5, 1, PAL.stone[1]);
  applyOutline(img, PAL.bark[0]);
  return img;
}

function buildSignpost() {
  const W = 24, H = 28;
  const img = makeCanvas(W, H);
  for (let y = 8; y <= 25; y++) {
    setPx(img, 11, y, PAL.bark[3]);
    setPx(img, 12, y, PAL.bark[2]);
    setPx(img, 13, y, PAL.bark[1]);
  }
  for (let y = 9; y <= 17; y++) {
    for (let x = 5; x <= 19; x++) {
      if (x === 19 && (y === 9 || y === 17)) continue;
      const ci = y === 9 ? 4 : y === 17 ? 1 : (y % 3 === 0 ? 2 : 3);
      setPx(img, x, y, PAL.bark[ci]);
    }
  }
  fillRect(img, 7, 11, 8, 1, PAL.bark[1]);
  fillRect(img, 7, 14, 6, 1, PAL.bark[1]);
  applyOutline(img, PAL.bark[0]);
  return img;
}

function buildCliffWall() {
  const W = 64, H = 24;
  const img = makeCanvas(W, H);
  const rand = mulberry32(4242);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const lipWave = Math.round(Math.sin(x * 0.35) * 1.1 + Math.cos(x * 0.78) * 0.7);
      const lipBottom = 4 + lipWave;
      if (y <= lipBottom) {
        const gi = y <= 1 ? 5 : y <= 2 ? 4 : y === lipBottom ? 1 : 3;
        setPx(img, x, y, PAL.leaf[gi]);
      } else if (y === lipBottom + 1) {
        setPx(img, x, y, PAL.cliff[0]);
      } else {
        const seamWave = Math.sin(x * 0.295) * 1.8 + Math.cos(x * 0.59) * 0.9;
        const vy = y + seamWave;
        const crackV = Math.abs(Math.sin((x + Math.floor(vy / 9) * 9) * 0.196)) < 0.08;
        const crackH = Math.abs(((vy - 6) % 9) - 8) < 0.8;
        let ci = 2;
        if (crackV || crackH) ci = 0;
        else if (((vy - 6) % 9) < 2.0) ci = 4;
        else if (((vy - 6) % 9) < 4.0) ci = 3;
        else if (((vy - 6) % 9) > 6.8) ci = 1;
        else if (rand() < 0.16) ci = 3;
        else if (rand() < 0.16) ci = 1;
        if (y > lipBottom + 2 && y < lipBottom + 5 && ((x * 7 + y * 3) % 21 === 0)) {
          setPx(img, x, y, PAL.leaf[2]);
        } else {
          setPx(img, x, y, PAL.cliff[ci]);
        }
      }
    }
  }
  return img;
}

function buildCandyDrop() {
  const W = 16, H = 16;
  const img = makeCanvas(W, H);
  const red = [[98, 22, 46], [186, 40, 68], [244, 84, 104], [255, 162, 172], [255, 240, 242]];
  const wrap = PAL.lantern;
  setPx(img, 2, 7, wrap[2]); setPx(img, 2, 9, wrap[1]);
  setPx(img, 3, 8, wrap[3]); setPx(img, 4, 8, wrap[2]);
  setPx(img, 13, 7, wrap[2]); setPx(img, 13, 9, wrap[1]);
  setPx(img, 12, 8, wrap[3]); setPx(img, 11, 8, wrap[2]);
  for (let y = 5; y <= 11; y++) {
    for (let x = 5; x <= 10; x++) {
      const dx = (x - 7.5) / 3.0;
      const dy = (y - 8.0) / 3.0;
      if (dx * dx + dy * dy <= 1.05) {
        const ci = (x <= 7 && y <= 7) ? 4 : (x <= 8 && y <= 8) ? 3 : y >= 10 ? 1 : 2;
        setPx(img, x, y, red[ci]);
      }
    }
  }
  applyOutline(img, red[0]);
  return img;
}

// ============================================================================
// NEW ADVENTURE 2 THROWABLE OBJECTS (18x18 / 20x20 crisp carryables!)
// ============================================================================

// 1. Ancient Clay Pot (18x18) — classic Zelda lift-and-smash terracotta urn!
function buildClayPot() {
  const W = 18, H = 18;
  const img = makeCanvas(W, H);
  // Plump terracotta belly
  drawShadedEllipse(img, 8.5, 11.2, 5.6, 5.0, PAL.pot, 0.08);
  // Decorative golden-cream band around waist
  for (let x = 4; x <= 13; x++) {
    const shade = x < 8 ? PAL.gold[4] : x < 11 ? PAL.gold[3] : PAL.gold[2];
    setPx(img, x, 10, shade);
  }
  // Narrow neck + flared lip rim
  fillRect(img, 6, 5, 6, 2, PAL.pot[2]);
  fillRect(img, 5, 4, 8, 2, PAL.pot[3]);
  fillRect(img, 6, 4, 4, 1, PAL.pot[4]);
  // Dark interior mouth
  fillRect(img, 7, 5, 4, 1, PAL.pot[0]);
  // Crisp highlight glint
  setPx(img, 6, 8, PAL.pot[4]);
  setPx(img, 6, 9, PAL.pot[4]);
  applyOutline(img, PAL.pot[0]);
  return img;
}

// 2. Heavy Mossy Boulder (20x18) — carry & place on Floor Pressure Switches!
function buildCarryBoulder() {
  const W = 20, H = 18;
  const img = makeCanvas(W, H);
  for (let y = 3; y <= 15; y++) {
    for (let x = 2; x <= 17; x++) {
      const nx = (x - 9.5) / 7.2;
      const ny = (y - 10.0) / 5.6;
      const shape = nx * nx + ny * ny + 0.12 * Math.sin(nx * 4 + ny * 3);
      if (shape > 1.0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, nx * nx + ny * ny)));
      const light = -nx * 0.42 - ny * 0.65 + nz * 0.55;
      if (ny < -0.32 + 0.15 * Math.sin(x * 0.9)) {
        const mi = light > 0.65 ? 5 : light > 0.25 ? 4 : 3;
        setPx(img, x, y, PAL.leaf[mi]);
      } else {
        const si = light > 0.6 ? 4 : light > 0.15 ? 3 : light > -0.25 ? 2 : 1;
        setPx(img, x, y, PAL.stone[si]);
      }
    }
  }
  // Carved ancient gold rune mark on rock face so players recognize it's interactive!
  setPx(img, 9, 10, PAL.gold[3]);
  setPx(img, 10, 10, PAL.gold[3]);
  setPx(img, 9, 11, PAL.gold[2]);
  setPx(img, 10, 11, PAL.gold[2]);
  applyOutline(img, PAL.stone[0]);
  return img;
}

// 3. Bomb Fruit (54x18 = 3 frames: 0=Calm crimson berry-bomb, 1=Sparking warm glow, 2=Critical white-hot pulse!)
function buildBombFruitSheet() {
  const cw = 18, ch = 18;
  const sheet = makeCanvas(cw * 3, ch);
  for (let f = 0; f < 3; f++) {
    const cell = makeCanvas(cw, ch);
    const ramp = f === 2
      ? [[96, 26, 42], [224, 90, 56], [255, 168, 86], [255, 232, 146], [255, 255, 236]]
      : PAL.bomb;
    const rx = f === 2 ? 5.9 : 5.4;
    const ry = f === 2 ? 5.5 : 5.1;
    drawShadedEllipse(cell, 8.5, 11.0, rx, ry, ramp, f === 1 ? 0.25 : 0.05);
    // Cute leafy calyx collar around top stem
    setPx(cell, 7, 6, PAL.leaf[3]);
    setPx(cell, 8, 6, PAL.leaf[4]);
    setPx(cell, 9, 6, PAL.leaf[4]);
    setPx(cell, 10, 6, PAL.leaf[2]);
    // Curved fuse stem + sparkling star tip!
    setPx(cell, 9, 5, PAL.bark[3]);
    setPx(cell, 10, 4, PAL.bark[4]);
    if (f >= 1) {
      const spX = f === 1 ? 11 : 12;
      const spY = f === 1 ? 3 : 2;
      setPx(cell, spX, spY, [255, 255, 240]);
      setPx(cell, spX - 1, spY, [255, 210, 82]);
      setPx(cell, spX + 1, spY, [255, 142, 62]);
      setPx(cell, spX, spY - 1, [255, 224, 96]);
      setPx(cell, spX, spY + 1, [255, 120, 52]);
    } else {
      setPx(cell, 11, 3, PAL.gold[4]);
    }
    // Glossy highlight dot
    setPx(cell, 6, 9, [255, 246, 214]);
    applyOutline(cell, ramp[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// 4. Bomb Fruit Bush (32x28) — distinct dark-emerald bush with glowing orange calyx petals!
function buildBombBush() {
  const img = buildBush(false);
  // Warm golden-amber leaves framing center nest where Bomb Fruit grows
  for (const [x, y] of [[13, 12], [18, 12], [15, 10], [16, 10], [14, 14], [17, 14]]) {
    setPx(img, x, y, PAL.gold[3]);
  }
  setPx(img, 15, 12, PAL.bomb[3]);
  setPx(img, 16, 12, PAL.bomb[2]);
  return img;
}

// 5. Curled Beetle Shell (36x18 = 2 spinning frames for throwing/bowling!)
function buildBeetleShellSheet() {
  const cw = 18, ch = 18;
  const sheet = makeCanvas(cw * 2, ch);
  const shell = [[76, 20, 42], [164, 38, 52], [226, 76, 56], [252, 134, 72], [255, 208, 126]];
  for (let f = 0; f < 2; f++) {
    const cell = makeCanvas(cw, ch);
    drawShadedEllipse(cell, 8.5, 10.0, 5.8, 5.4, shell, 0.12);
    // Shifting shell stripes & golden spots to read as spinning!
    const oy = f === 0 ? 0 : 2;
    for (let x = 4; x <= 13; x++) {
      setPx(cell, x, 9 + oy, shell[1]);
    }
    setPx(cell, 6 + f * 3, 7, [255, 244, 194]);
    setPx(cell, 11 - f * 2, 12, [255, 244, 194]);
    applyOutline(cell, shell[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// ============================================================================
// NEW ADVENTURE 2 PUZZLE GIMMICKS & LANDMARKS
// ============================================================================

// 6. Giant Bounce Mushroom (96x32 = 3 frames: 0=Ready plump, 1=Squashed impact, 2=Stretched BOING!)
function buildBounceShroomSheet() {
  const cw = 32, ch = 32;
  const sheet = makeCanvas(cw * 3, ch);
  const stem = [[74, 46, 56], [178, 150, 130], [222, 200, 176], [248, 238, 216], [255, 252, 244]];
  const specs = [
    { stemY: 23, srx: 6.2, sry: 5.5, capY: 16.5, crx: 12.2, cry: 7.4 }, // 0: Ready
    { stemY: 25, srx: 7.4, sry: 3.6, capY: 20.5, crx: 13.8, cry: 5.2 }, // 1: Squash
    { stemY: 21, srx: 5.2, sry: 7.2, capY: 12.2, crx: 10.6, cry: 8.6 }, // 2: Boing stretch!
  ];
  for (let f = 0; f < 3; f++) {
    const cell = makeCanvas(cw, ch);
    const sp = specs[f];
    drawShadedEllipse(cell, 16, sp.stemY, sp.srx, sp.sry, stem, 0.05);
    // Magenta-berry bouncy spring cap with glowing cream bounce spots!
    drawShadedEllipse(cell, 16, sp.capY, sp.crx, sp.cry, PAL.shroomBounce, 0.1);
    // White-gold polka bounce pads on top
    drawShadedEllipse(cell, 16, sp.capY - sp.cry * 0.28, 3.0, 2.0, PAL.gold, 0.55);
    drawShadedEllipse(cell, 10, sp.capY + 0.5, 2.0, 1.5, stem, 0.45);
    drawShadedEllipse(cell, 22, sp.capY + 0.5, 2.0, 1.5, stem, 0.45);
    // Up-arrow spring chevron on cap center!
    const ay = Math.round(sp.capY - sp.cry * 0.25);
    setPx(cell, 16, ay - 1, [255, 255, 240]);
    setPx(cell, 15, ay, [255, 255, 240]);
    setPx(cell, 17, ay, [255, 255, 240]);
    applyOutline(cell, PAL.shroomBounce[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// 7. Floor Weight Switch (48x24 = 2 frames: 0=Raised golden-stone plate, 1=Pressed glowing cyan!)
function buildFloorSwitchSheet() {
  const cw = 24, ch = 24;
  const sheet = makeCanvas(cw * 2, ch);
  for (let f = 0; f < 2; f++) {
    const cell = makeCanvas(cw, ch);
    // Outer stone bezel
    fillRect(cell, 2, 4, 20, 16, PAL.stone[1]);
    fillRect(cell, 3, 5, 18, 14, PAL.stone[2]);
    fillRect(cell, 3, 5, 18, 2, PAL.stone[3]);
    if (f === 0) {
      // Raised beveled gold-amber button plate
      fillRect(cell, 5, 6, 14, 11, PAL.gold[1]);
      fillRect(cell, 5, 5, 14, 10, PAL.gold[3]);
      fillRect(cell, 6, 6, 12, 8, PAL.gold[2]);
      fillRect(cell, 6, 6, 12, 1, PAL.gold[4]);
      // Center weight emblem
      fillRect(cell, 10, 8, 4, 4, PAL.gold[4]);
      fillRect(cell, 11, 9, 2, 2, PAL.gold[1]);
    } else {
      // Sunken glowing cyan-emerald active switch!
      fillRect(cell, 5, 7, 14, 10, PAL.crystal[1]);
      fillRect(cell, 6, 8, 12, 8, PAL.crystal[2]);
      fillRect(cell, 8, 10, 8, 4, PAL.crystal[3]);
      fillRect(cell, 10, 11, 4, 2, PAL.crystal[4]);
    }
    applyOutline(cell, PAL.stone[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// 8. Crystal Target Switch (48x32 = 2 frames: 0=Dormant ruby-amber, 1=Activated luminous cyan!)
function buildCrystalSwitchSheet() {
  const cw = 24, ch = 32;
  const sheet = makeCanvas(cw * 2, ch);
  for (let f = 0; f < 2; f++) {
    const cell = makeCanvas(cw, ch);
    // Stone base pedestal
    fillRect(cell, 6, 22, 12, 7, PAL.stone[2]);
    fillRect(cell, 5, 25, 14, 4, PAL.stone[1]);
    fillRect(cell, 7, 22, 10, 2, PAL.stone[3]);
    // Diamond crystal orb on top
    const ramp = f === 0 ? PAL.bomb : PAL.crystal;
    for (let y = 5; y <= 21; y++) {
      const dy = Math.abs(y - 13);
      const hw = Math.max(0, 6.2 * (1 - dy / 8.5));
      for (let x = 5; x <= 18; x++) {
        const dx = x - 11.5;
        if (Math.abs(dx) > hw) continue;
        const ci = (dx < 0 && y < 13) ? 4 : dx < 0.8 ? 3 : y > 16 ? 1 : 2;
        setPx(cell, x, y, ramp[ci]);
      }
    }
    applyOutline(cell, PAL.stone[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// 9. Cracked Ruin Rock Barrier (32x28) — clearly shows glowing orange-dark blast cracks!
function buildCrackedRock() {
  const W = 32, H = 28;
  const img = makeCanvas(W, H);
  for (let y = 4; y <= 25; y++) {
    for (let x = 3; x <= 28; x++) {
      const nx = (x - 15.5) / 12.2;
      const ny = (y - 15.0) / 10.2;
      const shape = nx * nx + ny * ny + 0.14 * Math.sin(nx * 5 + ny * 3);
      if (shape > 1.0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, nx * nx + ny * ny)));
      const light = -nx * 0.42 - ny * 0.62 + nz * 0.52;
      const si = light > 0.62 ? 4 : light > 0.15 ? 3 : light > -0.25 ? 2 : 1;
      setPx(img, x, y, PAL.cliff[si]);
    }
  }
  // Bold jagged black-amber blast cracks across the boulder!
  const crackPts = [
    [15, 7], [15, 8], [14, 9], [14, 10], [15, 11], [16, 12], [15, 13], [14, 14], [14, 15], [15, 16], [16, 17], [16, 18], [15, 19], [15, 20],
    [14, 11], [13, 12], [12, 12], [11, 13], [10, 13], [9, 14],
    [16, 13], [17, 13], [18, 14], [19, 14], [20, 15], [21, 15],
    [14, 16], [13, 17], [12, 18], [11, 19],
  ];
  for (const [cx, cy] of crackPts) {
    setPx(img, cx, cy, [42, 18, 28]);
    setPx(img, cx + 1, cy, [242, 138, 72]); // warm glint along crack rim!
  }
  applyOutline(img, PAL.cliff[0]);
  return img;
}

// 10. Treasure Chest (48x24 = 2 frames: 0=Closed gold-trimmed chest, 1=Open glowing chest!)
function buildChestSheet() {
  const cw = 24, ch = 24;
  const sheet = makeCanvas(cw * 2, ch);
  for (let f = 0; f < 2; f++) {
    const cell = makeCanvas(cw, ch);
    if (f === 0) {
      // Closed wooden & gold-banded treasure chest
      fillRect(cell, 4, 8, 16, 13, PAL.bark[2]);
      fillRect(cell, 4, 8, 16, 5, PAL.bark[3]);
      fillRect(cell, 5, 8, 14, 2, PAL.bark[4]);
      fillRect(cell, 4, 13, 16, 1, PAL.bark[0]);
      // Gold trim bands & latch
      fillRect(cell, 4, 8, 2, 13, PAL.gold[3]);
      fillRect(cell, 18, 8, 2, 13, PAL.gold[2]);
      fillRect(cell, 10, 11, 4, 4, PAL.gold[4]);
      fillRect(cell, 11, 12, 2, 2, PAL.gold[1]);
    } else {
      // Opened lid + warm golden interior glow
      fillRect(cell, 4, 4, 16, 6, PAL.bark[3]);
      fillRect(cell, 5, 5, 14, 4, PAL.bark[1]);
      fillRect(cell, 4, 11, 16, 10, PAL.bark[2]);
      fillRect(cell, 6, 11, 12, 3, PAL.gold[4]);
      fillRect(cell, 4, 11, 2, 10, PAL.gold[3]);
      fillRect(cell, 18, 11, 2, 10, PAL.gold[2]);
    }
    applyOutline(cell, PAL.bark[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// 11. Ancient Ruin Stone Pillar (28x44) — Sanctuary Arena cover & Boss crash target!
function buildRuinPillar() {
  const W = 28, H = 44;
  const img = makeCanvas(W, H);
  // Base plinth
  fillRect(img, 5, 35, 18, 6, PAL.stone[2]);
  fillRect(img, 5, 35, 18, 2, PAL.stone[4]);
  fillRect(img, 5, 39, 18, 2, PAL.stone[1]);
  // Fluted stone column
  for (let y = 11; y <= 34; y++) {
    for (let x = 7; x <= 20; x++) {
      let si = x < 10 ? 3 : x > 17 ? 1 : 2;
      if (x === 10 || x === 14 || x === 17) si = Math.max(1, si - 1);
      setPx(img, x, y, PAL.stone[si]);
    }
  }
  // Carved capital
  fillRect(img, 4, 6, 20, 6, PAL.stone[3]);
  fillRect(img, 5, 6, 18, 2, PAL.stone[4]);
  fillRect(img, 4, 11, 20, 1, PAL.stone[1]);
  // Cyan mana rune & moss accent
  fillRect(img, 12, 18, 4, 6, PAL.crystal[2]);
  fillRect(img, 13, 19, 2, 4, PAL.crystal[4]);
  fillRect(img, 6, 6, 5, 2, PAL.leaf[4]);
  fillRect(img, 17, 35, 5, 2, PAL.leaf[3]);
  applyOutline(img, PAL.stone[0]);
  return img;
}

// 12. Stepping Stone (36x24) — flat mossy river stepping stone!
function buildStepStone() {
  const W = 36, H = 24;
  const img = makeCanvas(W, H);
  // Water foam ripple rim
  drawShadedEllipse(img, 18, 13.5, 15.5, 9.0, PAL.water, 0.9);
  // Side stone thickness
  drawShadedEllipse(img, 18, 13.0, 13.5, 7.6, PAL.stone, -0.5);
  // Flat sunlit stepping top
  drawShadedEllipse(img, 18, 10.6, 12.8, 6.8, PAL.stone, 0.35);
  // Subtle moss patches
  fillRect(img, 10, 8, 4, 2, PAL.leaf[4]);
  fillRect(img, 23, 11, 3, 2, PAL.leaf[3]);
  applyOutline(img, PAL.stone[0]);
  return img;
}

// 13. Mana Shard Collectible (64x24 = 4 spinning frames) + 3 Ancient Seals (72x28) + Grand Relic (96x32)
function buildManaShardSheet() {
  const cw = 16, ch = 24;
  const sheet = makeCanvas(cw * 4, ch);
  for (let f = 0; f < 4; f++) {
    const cell = makeCanvas(cw, ch);
    const ws = [1.0, 0.78, 0.48, 0.78][f];
    const cx = 7.5, cy = 11.5;
    for (let y = 3; y <= 20; y++) {
      const dy = y - cy;
      const frac = 1 - Math.abs(dy) / 8.5;
      if (frac <= 0) continue;
      const hw = frac * 5.2 * ws;
      for (let x = 2; x <= 13; x++) {
        const dx = x - cx;
        if (Math.abs(dx) > hw) continue;
        const side = dx / Math.max(0.5, hw);
        const shift = f === 1 ? 0.3 : f === 3 ? -0.3 : 0;
        const ci = (dy < -1.5 && side < 0.25 + shift) ? 4 : (dy < 1.5 && side < 0.1 + shift) ? 3 : side < 0.55 ? 2 : 1;
        setPx(cell, x, y, PAL.crystal[ci]);
      }
    }
    applyOutline(cell, PAL.crystal[0]);
    const starPos = [[3, 5], [12, 7], [11, 17], [4, 15]][f];
    setPx(cell, starPos[0], starPos[1], [255, 252, 210]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

function buildSealOrbsSheet() {
  // 3 Ancient Seal Crests side-by-side: 0=Wind (Cyan), 1=Earth (Emerald), 2=Flame (Amber-Ruby)
  const cw = 24, ch = 28;
  const sheet = makeCanvas(cw * 3, ch);
  const ramps = [
    PAL.crystal,
    [[16, 62, 54], [32, 134, 86], [78, 206, 114], [162, 248, 158], [244, 255, 224]],
    PAL.bomb,
  ];
  for (let s = 0; s < 3; s++) {
    const cell = makeCanvas(cw, ch);
    const ramp = ramps[s];
    // Ornate golden ring frame
    drawShadedEllipse(cell, 12, 13, 8.8, 9.2, PAL.gold, 0.15);
    drawShadedEllipse(cell, 12, 13, 6.2, 6.6, ramp, 0.25);
    // Bright star glint core
    fillRect(cell, 11, 11, 2, 4, ramp[4]);
    fillRect(cell, 10, 12, 4, 2, ramp[4]);
    applyOutline(cell, PAL.gold[0]);
    composite(sheet, cell, s * cw, 0);
  }
  return sheet;
}

function buildGrandRelicSheet() {
  // 4-frame pulsing Grand Mana Relic (96x32)
  const cw = 24, ch = 32;
  const sheet = makeCanvas(cw * 4, ch);
  for (let f = 0; f < 4; f++) {
    const cell = makeCanvas(cw, ch);
    const bob = [0, -1, 0, 1][f];
    // Golden wings / crown cradle
    drawShadedEllipse(cell, 12, 18 + bob, 9.5, 4.5, PAL.gold, 0.25);
    // Luminous multifaceted emerald-gold grand gem
    drawShadedEllipse(cell, 12, 14 + bob, 6.5, 8.5, PAL.crystal, 0.3);
    drawShadedEllipse(cell, 11, 12 + bob, 3.2, 4.2, PAL.gold, 0.65);
    setPx(cell, 10, 10 + bob, [255, 255, 255]);
    setPx(cell, 11, 10 + bob, [255, 255, 255]);
    // Orbiting sparkles
    const sp = [[4, 8], [19, 9], [18, 22], [5, 21]][f];
    setPx(cell, sp[0], sp[1], [255, 254, 214]);
    applyOutline(cell, PAL.gold[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// ============================================================================
// 640x640 ECHO RUINS TERRACES GROUND MAP (World X,Z in [-20, +20] @ 16px/unit)
// Exact 1:1 coordinate match with src/game/worldMap.ts!
// ============================================================================
function buildGroundMap() {
  const W = 640, H = 640;
  const img = makeCanvas(W, H);
  const rand = mulberry32(2026);

  const grid = 40;
  const noiseVals = Array.from({ length: grid * grid }, () => rand());
  const sampleNoise = (ux, uz) => {
    const gx = ((ux % grid) + grid) % grid;
    const gz = ((uz % grid) + grid) % grid;
    const x0 = Math.floor(gx), z0 = Math.floor(gz);
    const x1 = (x0 + 1) % grid, z1 = (z0 + 1) % grid;
    const fx = gx - x0, fz = gz - z0;
    const sx = fx * fx * (3 - 2 * fx);
    const sz = fz * fz * (3 - 2 * fz);
    const n00 = noiseVals[z0 * grid + x0];
    const n10 = noiseVals[z0 * grid + x1];
    const n01 = noiseVals[z1 * grid + x0];
    const n11 = noiseVals[z1 * grid + x1];
    return (n00 * (1 - sx) + n10 * sx) * (1 - sz) + (n01 * (1 - sx) + n11 * sx) * sz;
  };

  const distToSeg = (px, pz, ax, az, bx, bz) => {
    const vx = bx - ax, vz = bz - az;
    const wx = px - ax, wz = pz - az;
    const c1 = vx * wx + vz * wz;
    if (c1 <= 0) return Math.hypot(px - ax, pz - az);
    const c2 = vx * vx + vz * vz;
    if (c2 <= c1) return Math.hypot(px - bx, pz - bz);
    const b = c1 / c2;
    return Math.hypot(px - (ax + b * vx), pz - (az + b * vz));
  };

  const inRect = (x, z, r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

  // Exact matching terrain rectangles (identical to worldMap.ts!)
  const TERRACES = [
    { id: 'sanctuary', minX: -8.5, maxX: 8.5, minZ: -18.2, maxZ: -10.0 },
    { id: 'west',      minX: -17.5, maxX: -10.2, minZ: -8.8, maxZ: -1.2 },
    { id: 'east',      minX: 10.2,  maxX: 17.5,  minZ: -8.8, maxZ: -1.2 },
  ];

  const WATERS = [
    { minX: -10.2, maxX: 10.2, minZ: -10.0, maxZ: -6.4 }, // Sanctuary Moat
    { minX: -10.2, maxX: -6.6, minZ: -6.4,  maxZ: 14.2 }, // West Creek
    { minX: 6.6,   maxX: 10.2, minZ: -6.4,  maxZ: 3.6  }, // East Creek
  ];

  const pathSegs = [
    [0, 15.0, 0, -5.8],       // South entry -> Echo Seal Plaza
    [-6.4, 8.2, 0, 8.2],      // Plaza -> West Creek South Stepping Stone
    [-10.4, 8.2, -13.6, 8.2], // West Bank -> SW Meadow
    [-13.6, 8.2, -13.6, 0.8], // SW Meadow -> Bounce Shroom #1
    [0, 5.2, 13.8, 5.2],      // Plaza -> East Lower Courtyard
    [13.8, 5.2, 13.8, 0.8],   // East Courtyard -> Stone Stairs
    [6.5, 5.2, 8.4, 12.2],    // East path -> SE Bomb Cove approach
    [8.4, 12.2, 14.8, 12.2],  // Bomb Cove entry -> Flame Seal court
  ];

  for (let py = 0; py < H; py++) {
    const wz = (py / H) * 40 - 20;
    for (let px = 0; px < W; px++) {
      const wx = (px / W) * 40 - 20;
      const n1 = sampleNoise(wx * 0.45 + 20, wz * 0.45 + 20);
      const n2 = sampleNoise(wx * 1.5 + 40, wz * 1.5 + 40);

      // 1. Water channels (Sanctuary Moat, West Creek, East Creek — unified river!)
      const isWaterAt = (x, z) => WATERS.some((w) => inRect(x, z, w));
      if (isWaterAt(wx, wz)) {
        // Sample neighbor offsets to find true distance to dry land across the union of water rects!
        let bankDist = 1.2;
        const probes = [0.12, 0.24, 0.36, 0.55, 0.85];
        for (const r of probes) {
          if (
            !isWaterAt(wx - r, wz) || !isWaterAt(wx + r, wz) ||
            !isWaterAt(wx, wz - r) || !isWaterAt(wx, wz + r)
          ) {
            bankDist = r;
            break;
          }
        }
        const d = bankDist + (n2 - 0.5) * 0.12;
        if (d < 0.14) {
          setPx(img, px, py, PAL.path[1]);
        } else if (d < 0.34) {
          const foam = d < 0.22 || (py % 3 === 0 && pxHash(px >> 1, py) > 0.65);
          setPx(img, px, py, PAL.water[foam ? 4 : 3]);
        } else if (d < 0.82) {
          const dash = (py % 6 === 2) && (pxHash(px >> 2, py) > 0.72);
          setPx(img, px, py, PAL.water[dash ? 3 : 2]);
        } else {
          const dash = (py % 7 === 3) && (pxHash(px >> 2, py) > 0.78);
          setPx(img, px, py, PAL.water[dash ? 2 : 1]);
        }
        continue;
      }

      // 2. Central Echo 3-Seal Stone Plaza around (0, -2.5)
      const rPlaza = Math.hypot(wx, wz + 2.5);
      if (rPlaza < 3.8 + (n2 - 0.5) * 0.22) {
        const tx = ((px % 16) + 16) % 16;
        const ty = ((py % 16) + 16) % 16;
        let si = 3;
        if (rPlaza > 3.55) si = 1;
        else if (tx === 0 || ty === 0) si = 1;
        else if (tx === 1 || ty === 1) si = 4;
        else si = n2 > 0.52 ? 3 : 2;
        if (Math.abs(rPlaza - 2.45) < 0.14) {
          setPx(img, px, py, PAL.crystal[2]);
          continue;
        }
        setPx(img, px, py, PAL.stone[si]);
        continue;
      }

      // 3. Southeast Ruin Bomb Courtyard floor (ancient stone slab alcove!)
      if (wx >= 11.2 && wx <= 16.8 && wz >= 9.6 && wz <= 15.2) {
        const tx = ((px % 16) + 16) % 16;
        const ty = ((py % 16) + 16) % 16;
        let si = (tx === 0 || ty === 0) ? 1 : (tx === 1 || ty === 1) ? 4 : (n2 > 0.5 ? 3 : 2);
        if (pxHash(px, py) > 0.96) si = 1;
        setPx(img, px, py, PAL.stone[si]);
        continue;
      }

      // 4. Terrace ground footprints (with Sanctuary Boss Arena stone ring for minimap & reference!)
      let terraceId = null;
      for (const t of TERRACES) {
        if (inRect(wx, wz, t)) {
          terraceId = t.id;
          break;
        }
      }
      if (terraceId) {
        if (terraceId === 'sanctuary') {
          const rArena = Math.hypot(wx, wz + 14.0);
          if (rArena < 5.2) {
            const tx = ((px % 16) + 16) % 16;
            const ty = ((py % 16) + 16) % 16;
            let si = (tx === 0 || ty === 0) ? 1 : (tx === 1 || ty === 1) ? 4 : (n2 > 0.5 ? 3 : 2);
            if (Math.abs(rArena - 3.6) < 0.16) {
              setPx(img, px, py, PAL.gold[3]);
              continue;
            }
            setPx(img, px, py, PAL.stone[si]);
            continue;
          }
        }
        const gi = n1 > 0.65 ? 3 : n1 > 0.35 ? 2 : 1;
        setPx(img, px, py, PAL.terraceGrass[gi]);
        continue;
      }

      // 5. Golden-Sand Adventurer Trails
      let minD = 999;
      for (const s of pathSegs) {
        const d = distToSeg(wx, wz, s[0], s[1], s[2], s[3]);
        if (d < minD) minD = d;
      }
      const pathEdge = 1.08 + (n2 - 0.5) * 0.26;
      if (minD < pathEdge) {
        let pi = minD > pathEdge - 0.16 ? 1 : minD > pathEdge - 0.34 ? 2 : n2 > 0.68 ? 4 : n2 > 0.3 ? 3 : 2;
        if (pxHash(px, py) > 0.992) pi = 0;
        else if (pxHash(px + 99, py + 71) > 0.990) pi = 4;
        setPx(img, px, py, PAL.path[pi]);
        continue;
      }

      // 6. Sunlit Meadow Grass
      const edgeDarken = Math.max(0, (Math.max(Math.abs(wx), Math.abs(wz)) - 16.5) * 0.16);
      const v = n1 * 0.65 + n2 * 0.35 - edgeDarken;
      let gi = v > 0.72 ? 4 : v > 0.48 ? 3 : v > 0.28 ? 2 : 1;
      const cellX = Math.floor(px / 16);
      const cellY = Math.floor(py / 16);
      const lx = px % 16;
      const ly = py % 16;
      const ch = pxHash(cellX, cellY);
      const tx1 = 3 + Math.floor(pxHash(cellX + 11, cellY) * 9);
      const ty1 = 3 + Math.floor(pxHash(cellX, cellY + 23) * 9);
      if ((lx === tx1 && ly === ty1) || (lx === tx1 + 1 && ly === ty1 - 1)) gi = Math.min(4, gi + 1);
      else if (lx === tx1 && ly === ty1 + 1) gi = Math.max(0, gi - 1);
      else if (ch > 0.88 && lx === 8 && ly === 8) { setPx(img, px, py, [255, 248, 204]); continue; }
      else if (ch < 0.08 && lx === 11 && ly === 6) { setPx(img, px, py, [252, 166, 184]); continue; }
      setPx(img, px, py, PAL.grass[gi]);
    }
  }

  return img;
}

function main() {
  const sprites = {
    'tree-mana.png': buildManaTree(101, false),
    'tree-blossom.png': buildManaTree(202, true),
    'bush.png': buildBush(false),
    'bush-berry.png': buildBush(true),
    'bush-bomb.png': buildBombBush(),
    'bush-stump.png': buildBushStump(),
    'cut-grass.png': buildCutGrass(false),
    'cut-grass-stump.png': buildCutGrass(true),
    'flowers-0.png': buildFlowers(0),
    'flowers-1.png': buildFlowers(1),
    'flowers-2.png': buildFlowers(2),
    'lantern.png': buildLanternPost(),
    'signpost.png': buildSignpost(),
    'cliff-wall.png': buildCliffWall(),
    'candy-drop.png': buildCandyDrop(),
    'obj-pot.png': buildClayPot(),
    'obj-rock.png': buildCarryBoulder(),
    'obj-bomb.png': buildBombFruitSheet(),
    'obj-beetle-shell.png': buildBeetleShellSheet(),
    'bounce-shroom.png': buildBounceShroomSheet(),
    'switch-floor.png': buildFloorSwitchSheet(),
    'switch-crystal.png': buildCrystalSwitchSheet(),
    'cracked-rock.png': buildCrackedRock(),
    'chest.png': buildChestSheet(),
    'ruin-pillar.png': buildRuinPillar(),
    'step-stone.png': buildStepStone(),
    'shard-sheet.png': buildManaShardSheet(),
    'seal-orbs.png': buildSealOrbsSheet(),
    'mana-relic.png': buildGrandRelicSheet(),
    'ground-map.png': buildGroundMap(),
  };

  for (const [name, img] of Object.entries(sprites)) {
    fs.writeFileSync(path.join(OUT_DIR, name), encodePng(img));
  }

  // Inspection gallery for new Adventure 2 objects & gimmicks (3x zoomed)
  const gal = makeCanvas(280 * 3, 128 * 3);
  fillRect(gal, 0, 0, gal.w, gal.h, [118, 192, 92]);
  const show = [
    ['obj-pot.png', 8, 8],
    ['obj-rock.png', 32, 8],
    ['obj-bomb.png', 58, 8],
    ['obj-beetle-shell.png', 118, 8],
    ['bush-bomb.png', 162, 4],
    ['cracked-rock.png', 202, 4],
    ['bounce-shroom.png', 8, 38],
    ['switch-floor.png', 112, 42],
    ['switch-crystal.png', 168, 38],
    ['chest.png', 222, 42],
    ['ruin-pillar.png', 8, 78],
    ['step-stone.png', 44, 92],
    ['seal-orbs.png', 88, 88],
    ['mana-relic.png', 168, 84],
  ];
  for (const [name, x, y] of show) {
    composite(gal, scaleNN(sprites[name], 3), x * 3, y * 3);
  }
  fs.writeFileSync(path.join(WORK_DIR, 'inspect-adventure2-gimmicks-3x.png'), encodePng(gal));
  fs.writeFileSync(path.join(WORK_DIR, 'inspect-ground-map.png'), encodePng(sprites['ground-map.png']));
  console.log('Done! Generated all Adventure 2 world, object & gimmick sprites in:', OUT_DIR);
}

main();
