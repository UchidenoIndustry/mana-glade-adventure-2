// Adventure 2 Forest Creatures + Armored Pot-Crab + Mini-Boss Ancient Moss Golem ("イワゴロン")
// Pure Node.js — outputs crisp 16-bit sprites with selective colored outlines!

const fs = require('node:fs');
const path = require('node:path');
const { encodePng, makeCanvas, setPx, getPxAlpha, fillRect, composite, scaleNN } = require('./imagelib.cjs');

const OUT_DIR = path.resolve(__dirname, '../public/assets/world');
const WORK_DIR = path.resolve(__dirname, '../work/world-inspect');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(WORK_DIR, { recursive: true });

const EYE_COL = [36, 20, 46];
const EYE_GLINT = [255, 250, 236];

function applyOutline(img, rgb) {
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
  for (const [x, y] of pts) setPx(img, x, y, rgb);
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
      const l = -nx * 0.38 - ny * 0.68 + nz * 0.55 + bias;
      const ci = l > 0.86 ? 4 : l > 0.36 ? 3 : l > -0.14 ? 2 : 1;
      setPx(img, x, y, ramp[ci]);
    }
  }
}

function drawCuteEyes(img, e1x, e2x, ey, cheekRgb, hurt = false, wide = false) {
  if (hurt) {
    setPx(img, e1x, ey, EYE_COL);
    setPx(img, e1x - 1, ey - 1, EYE_COL);
    setPx(img, e1x - 1, ey + 1, EYE_COL);
    setPx(img, e2x, ey, EYE_COL);
    setPx(img, e2x + 1, ey - 1, EYE_COL);
    setPx(img, e2x + 1, ey + 1, EYE_COL);
  } else {
    setPx(img, e1x, ey, EYE_COL);
    setPx(img, e1x, ey + 1, EYE_COL);
    setPx(img, e2x, ey, EYE_COL);
    setPx(img, e2x, ey + 1, EYE_COL);
    if (wide) {
      setPx(img, e1x, ey - 1, EYE_GLINT);
      setPx(img, e2x, ey - 1, EYE_GLINT);
    } else {
      setPx(img, e1x - 1, ey, EYE_GLINT);
      setPx(img, e2x - 1, ey, EYE_GLINT);
    }
    if (cheekRgb) {
      setPx(img, e1x - 1, ey + 2, cheekRgb);
      setPx(img, e2x + 1, ey + 2, cheekRgb);
    }
  }
}

// A. ドングリン (Acorn)
function buildAcornSprite() {
  const cw = 24, ch = 24;
  const sheet = makeCanvas(cw * 4, ch);
  const nut = [[62, 28, 34], [136, 72, 46], [194, 118, 62], [238, 174, 96], [255, 224, 154]];
  const cap = [[48, 24, 30], [82, 46, 38], [118, 72, 48], [156, 102, 62], [196, 144, 92]];
  const foot = [[52, 26, 30], [98, 54, 38], [142, 84, 52], [186, 124, 76], [220, 166, 110]];
  const leaf = [[20, 56, 52], [38, 112, 68], [76, 174, 82], [140, 224, 98], [208, 248, 134]];
  const frames = [
    { bx: 12, by: 14.8, rx: 5.8, ry: 5.2, capOffY: 0, capTilt: 0, step: 0, hurt: false },
    { bx: 12, by: 16.0, rx: 6.4, ry: 4.5, capOffY: -2.4, capTilt: -1, step: 0, hurt: false },
    { bx: 12.5, by: 13.0, rx: 5.5, ry: 5.6, capOffY: -0.6, capTilt: 1, step: 1, hurt: false },
    { bx: 12, by: 15.6, rx: 6.5, ry: 4.6, capOffY: -3.2, capTilt: -2, step: 0, hurt: true },
  ];
  for (let f = 0; f < 4; f++) {
    const cell = makeCanvas(cw, ch);
    const sp = frames[f];
    drawShadedEllipse(cell, sp.step ? sp.bx - 3.0 : sp.bx - 2.3, sp.step ? sp.by + 5.4 : 20.4, 1.9, 1.5, foot, -0.1);
    drawShadedEllipse(cell, sp.step ? sp.bx + 2.8 : sp.bx + 2.5, sp.step ? sp.by + 5.0 : 20.4, 1.9, 1.5, foot, 0.1);
    drawShadedEllipse(cell, sp.bx, sp.by, sp.rx, sp.ry, nut, 0.08);
    drawCuteEyes(cell, Math.round(sp.bx - 1.2), Math.round(sp.bx + 2.5), Math.round(sp.by + 0.1), [244, 126, 120], sp.hurt, true);
    const capY = sp.by - sp.ry + 1.8 + sp.capOffY;
    const capX = sp.bx + sp.capTilt * 0.4;
    for (let y = Math.floor(capY - 5); y <= Math.ceil(capY + 1.5); y++) {
      if (y < 2 || y >= ch - 2) continue;
      for (let x = Math.floor(capX - 7.4); x <= Math.ceil(capX + 7.4); x++) {
        if (x < 1 || x >= cw - 1) continue;
        const nx = (x - capX) / 7.0, ny = (y - (capY + 1.0)) / 5.2;
        if (ny > 0.15) continue;
        const r2 = nx * nx + ny * ny;
        if (r2 > 1.0) continue;
        const nz = Math.sqrt(Math.max(0, 1 - r2));
        let l = -nx * 0.35 - ny * 0.72 + nz * 0.45;
        if (((x + y) & 1) === 0 && ((x - y) % 3 === 0)) l -= 0.42;
        setPx(cell, x, y, cap[l > 0.78 ? 4 : l > 0.32 ? 3 : l > -0.15 ? 2 : 1]);
      }
    }
    const stX = Math.round(capX), stY = Math.round(capY - 4);
    setPx(cell, stX, stY, cap[3]); setPx(cell, stX, stY - 1, cap[3]); setPx(cell, stX + 1, stY - 2, cap[4]);
    setPx(cell, stX + 2, stY - 2, leaf[3]); setPx(cell, stX + 3, stY - 3, leaf[4]);
    applyOutline(cell, nut[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// B. ポコダケ (Shroom)
function buildShroomSprite() {
  const cw = 24, ch = 24;
  const sheet = makeCanvas(cw * 4, ch);
  const stem = [[76, 44, 52], [176, 146, 128], [220, 198, 174], [248, 236, 214], [255, 252, 244]];
  const cap = [[94, 22, 46], [166, 38, 60], [224, 68, 76], [252, 122, 110], [255, 186, 162]];
  const frames = [
    { sx: 12, sy: 16.5, srx: 4.5, sry: 4.4, capY: 11.2, capRx: 8.2, capRy: 5.5, step: 0, hide: false, hurt: false },
    { sx: 12, sy: 18.0, srx: 5.0, sry: 3.1, capY: 14.2, capRx: 8.8, capRy: 5.0, step: 0, hide: true, hurt: false },
    { sx: 12, sy: 13.8, srx: 4.2, sry: 5.0, capY: 8.4, capRx: 7.8, capRy: 5.8, step: 1, hide: false, hurt: false },
    { sx: 12, sy: 16.8, srx: 5.3, sry: 4.0, capY: 10.6, capRx: 8.5, capRy: 4.9, step: 0, hide: false, hurt: true },
  ];
  for (let f = 0; f < 4; f++) {
    const cell = makeCanvas(cw, ch);
    const sp = frames[f];
    if (sp.step) {
      drawShadedEllipse(cell, sp.sx - 2.6, sp.sy + 4.8, 1.7, 1.5, stem, -0.2);
      drawShadedEllipse(cell, sp.sx + 2.8, sp.sy + 3.8, 1.7, 1.5, stem, 0.1);
    }
    drawShadedEllipse(cell, sp.sx, sp.sy, sp.srx, sp.sry, stem, 0.05);
    drawCuteEyes(cell, Math.round(sp.sx - 1.0), Math.round(sp.sx + 2.4), sp.hide ? Math.round(sp.sy + 0.8) : Math.round(sp.sy - 0.3), [252, 138, 148], sp.hurt, false);
    drawShadedEllipse(cell, sp.sx, sp.capY + 1.6, sp.capRx - 0.8, 2.2, stem, -0.3);
    for (let y = Math.floor(sp.capY - sp.capRy - 1); y <= Math.ceil(sp.capY + 1.6); y++) {
      if (y < 1 || y >= ch - 2) continue;
      for (let x = Math.floor(sp.sx - sp.capRx - 1); x <= Math.ceil(sp.sx + sp.capRx + 1); x++) {
        if (x < 1 || x >= cw - 1) continue;
        const nx = (x - sp.sx) / sp.capRx, ny = (y - (sp.capY + 0.8)) / sp.capRy;
        if (ny > 0.18 || nx * nx + ny * ny > 1.0) continue;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const l = -nx * 0.42 - ny * 0.72 + nz * 0.5;
        setPx(cell, x, y, cap[l > 0.85 ? 4 : l > 0.35 ? 3 : l > -0.14 ? 2 : 1]);
      }
    }
    for (const [dx, dy, dr] of [[sp.sx - 4.0, sp.capY - 1.2, 1.4], [sp.sx + 0.4, sp.capY - 3.2, 1.7], [sp.sx + 4.4, sp.capY - 1.0, 1.3]]) {
      drawShadedEllipse(cell, dx, dy, dr, dr * 0.85, stem, 0.35);
    }
    applyOutline(cell, cap[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// C. コロンムシ (Beetle — curls into a PICKABLE bowling shell when struck!)
function buildBeetleSprite() {
  const cw = 24, ch = 24;
  const sheet = makeCanvas(cw * 4, ch);
  const shell = [[76, 20, 42], [164, 38, 52], [226, 76, 56], [252, 134, 72], [255, 208, 126]];
  const body = [[34, 24, 52], [54, 46, 86], [82, 74, 124], [122, 114, 164], [168, 162, 204]];
  const spotCol = [255, 244, 194];
  for (let f = 0; f < 4; f++) {
    const cell = makeCanvas(cw, ch);
    if (f === 3) {
      drawShadedEllipse(cell, 12, 14.5, 6.8, 6.2, shell, 0.12);
      for (let x = 7; x <= 17; x++) setPx(cell, x, 14, shell[1]);
      setPx(cell, 9, 11, spotCol); setPx(cell, 14, 11, spotCol); setPx(cell, 12, 17, spotCol);
      drawCuteEyes(cell, 13, 16, 15, null, true, false);
      applyOutline(cell, shell[0]);
      composite(sheet, cell, f * cw, 0);
      continue;
    }
    const bob = f === 1 ? 1.2 : f === 2 ? -1.4 : 0;
    [6, 10, 14, 17].forEach((x, idx) => {
      const ly = 20 - ((idx + (f === 2 ? 1 : 0)) % 2) * (f === 2 ? 2 : 0);
      setPx(cell, x, ly, body[1]); setPx(cell, x + 1, ly, body[2]);
    });
    drawShadedEllipse(cell, 16.4, 15.8 + bob, 3.6, 3.4, body, 0.05);
    drawShadedEllipse(cell, 10.2, 14.4 + bob, 6.6, 5.4, shell, 0.12);
    fillRect(cell, 6, Math.round(13 + bob), 2, 2, spotCol);
    fillRect(cell, 10, Math.round(10 + bob), 2, 2, spotCol);
    setPx(cell, 16, Math.round(15 + bob), [255, 252, 236]);
    setPx(cell, 19, Math.round(15 + bob), [255, 252, 236]);
    setPx(cell, 17, Math.round(16 + bob), EYE_COL);
    setPx(cell, 19, Math.round(16 + bob), EYE_COL);
    setPx(cell, 18, Math.round(10 + bob), [255, 224, 112]);
    setPx(cell, 20, Math.round(11 + bob), [255, 224, 112]);
    applyOutline(cell, body[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// D. ケロッパ (Frog)
function buildFrogSprite() {
  const cw = 24, ch = 24;
  const sheet = makeCanvas(cw * 4, ch);
  const skin = [[24, 58, 86], [46, 116, 152], [82, 178, 206], [138, 226, 240], [214, 252, 255]];
  const belly = [[118, 92, 74], [196, 174, 138], [236, 222, 182], [255, 248, 218], [255, 254, 240]];
  const leaf = [[18, 56, 52], [34, 114, 70], [72, 176, 82], [138, 226, 96], [210, 248, 132]];
  const frames = [
    { cx: 12, cy: 16.0, rx: 6.5, ry: 4.8, puff: false, jump: false, hurt: false },
    { cx: 12, cy: 17.0, rx: 7.4, ry: 4.1, puff: true, jump: false, hurt: false },
    { cx: 12, cy: 12.2, rx: 5.4, ry: 6.2, puff: false, jump: true, hurt: false },
    { cx: 12, cy: 16.4, rx: 7.2, ry: 4.4, puff: false, jump: false, hurt: true },
  ];
  for (let f = 0; f < 4; f++) {
    const cell = makeCanvas(cw, ch);
    const sp = frames[f];
    if (sp.jump) {
      drawShadedEllipse(cell, sp.cx - 4.4, sp.cy + 5.2, 2.3, 1.5, skin, -0.1);
      drawShadedEllipse(cell, sp.cx + 4.4, sp.cy + 5.2, 2.3, 1.5, skin, 0.1);
    } else {
      drawShadedEllipse(cell, sp.cx - 4.8, 20.2, 2.3, 1.3, skin, -0.15);
      drawShadedEllipse(cell, sp.cx + 4.8, 20.2, 2.3, 1.3, skin, 0.05);
    }
    drawShadedEllipse(cell, sp.cx, sp.cy, sp.rx, sp.ry, skin, 0.08);
    drawShadedEllipse(cell, sp.cx + 0.6, sp.cy + 1.8, sp.rx * 0.68, sp.ry * 0.56, belly, 0.12);
    const ey = Math.round(sp.cy - sp.ry + 1.2);
    drawShadedEllipse(cell, sp.cx - 2.6, ey, 2.3, 2.1, skin, 0.25);
    drawShadedEllipse(cell, sp.cx + 3.2, ey, 2.3, 2.1, skin, 0.25);
    drawCuteEyes(cell, Math.round(sp.cx - 2.2), Math.round(sp.cx + 3.4), ey, [252, 134, 118], sp.hurt, false);
    if (sp.puff) {
      drawShadedEllipse(cell, sp.cx + 0.8, sp.cy + 1.4, 3.6, 2.4, [[164, 62, 62], [234, 112, 98], [255, 166, 136], [255, 214, 178], [255, 242, 218]], 0.15);
    }
    drawShadedEllipse(cell, sp.cx + 0.3, ey - (sp.jump ? 3.2 : 2.1), 4.4, 1.7, leaf, 0.25);
    applyOutline(cell, skin[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// E. モリビ (Wisp)
function buildWispSprite() {
  const cw = 24, ch = 24;
  const sheet = makeCanvas(cw * 4, ch);
  const glow = [[68, 40, 102], [136, 98, 186], [194, 162, 236], [244, 224, 255], [255, 252, 222]];
  const petal = [[126, 38, 72], [198, 78, 114], [244, 132, 160], [255, 192, 206], [255, 238, 240]];
  const gold = [255, 236, 134];
  const frames = [
    { cx: 12, cy: 12.2, rx: 5.2, ry: 5.0, tailX: -2, bright: 0.15, hurt: false },
    { cx: 11.2, cy: 13.0, rx: 5.7, ry: 4.8, tailX: -3, bright: 0.55, hurt: false },
    { cx: 13.4, cy: 11.4, rx: 5.8, ry: 4.4, tailX: -5.5, bright: 0.35, hurt: false },
    { cx: 11.5, cy: 12.5, rx: 6.0, ry: 5.4, tailX: -1, bright: 0.0, hurt: true },
  ];
  for (let f = 0; f < 4; f++) {
    const cell = makeCanvas(cw, ch);
    const sp = frames[f];
    for (let t = 0; t <= 8; t++) {
      const u = t / 8;
      drawShadedEllipse(cell, sp.cx + sp.tailX * u, sp.cy + 3.2 + u * 5.2, 3.2 * (1 - u * 0.72), 2.7 * (1 - u * 0.72), glow, sp.bright - u * 0.25);
    }
    drawShadedEllipse(cell, sp.cx, sp.cy, sp.rx, sp.ry, glow, sp.bright);
    drawCuteEyes(cell, Math.round(sp.cx - 0.8), Math.round(sp.cx + 2.6), Math.round(sp.cy + 0.2), [255, 168, 194], sp.hurt, true);
    const hy = sp.cy - sp.ry + 0.5;
    drawShadedEllipse(cell, sp.cx - 0.2, hy - 0.4, 5.4, 2.6, petal, 0.18);
    drawShadedEllipse(cell, sp.cx - 4.4, hy + 1.6, 2.3, 2.2, petal, -0.08);
    drawShadedEllipse(cell, sp.cx + 4.2, hy + 1.5, 2.2, 2.1, petal, 0.06);
    setPx(cell, Math.round(sp.cx), Math.round(hy - 4), gold);
    applyOutline(cell, glow[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// F. NEW! ツボカブト (Armored Stone-Pot Crab — 96x24px)
// Deflects normal sword slashes; shatter armor with thrown Pot/Boulder/Bomb Fruit!
function buildPotCrabSprite() {
  const cw = 24, ch = 24;
  const sheet = makeCanvas(cw * 4, ch);
  const stonePot = [[42, 46, 68], [84, 92, 118], [134, 144, 166], [186, 192, 202], [234, 236, 228]];
  const crab = [[34, 62, 74], [48, 126, 128], [86, 192, 178], [150, 240, 214], [224, 255, 244]];
  const gold = [[96, 46, 22], [166, 94, 30], [224, 152, 46], [252, 206, 82], [255, 246, 176]];

  for (let f = 0; f < 4; f++) {
    const cell = makeCanvas(cw, ch);
    const ducked = f === 1;
    const scuttle = f === 2;
    const cracked = f === 3;

    // Crab claws & tiny scuttling legs (hidden when ducked inside pot!)
    if (!ducked) {
      const legBob = scuttle ? -1 : 0;
      // Legs
      for (const lx of [6, 9, 14, 17]) {
        setPx(cell, lx, 20 + ((lx % 2 === 0 && scuttle) ? -1 : 0), crab[1]);
        setPx(cell, lx, 19 + legBob, crab[2]);
      }
      // Cute crab pincers on left & right!
      drawShadedEllipse(cell, 5.2, 16.5 + legBob, 2.2, 1.8, crab, 0.2);
      drawShadedEllipse(cell, 18.8, 16.5 + legBob, 2.2, 1.8, crab, 0.2);
      // Crab face peeking under pot rim
      drawShadedEllipse(cell, 12, 16.6 + legBob, 5.2, 3.3, crab, 0.1);
      drawCuteEyes(cell, 10, 14, 16 + legBob, [252, 144, 148], cracked, false);
    }

    // Heavy armored ancient stone-pot helmet!
    const potY = ducked ? 14.5 : scuttle ? 10.6 : 11.4;
    drawShadedEllipse(cell, 12, potY, cracked ? 6.8 : 7.5, ducked ? 6.5 : 5.6, stonePot, 0.12);
    // Decorative gold rune rim around stone pot
    for (let x = 6; x <= 18; x++) {
      setPx(cell, x, Math.round(potY + 2), x < 11 ? gold[4] : gold[3]);
    }
    // Top rim knob of upturned pot
    fillRect(cell, 9, Math.round(potY - 5), 6, 2, stonePot[3]);
    fillRect(cell, 10, Math.round(potY - 5), 3, 1, stonePot[4]);

    if (cracked) {
      // Jagged crack split across helmet when armor broken!
      setPx(cell, 12, Math.round(potY - 4), [38, 20, 44]);
      setPx(cell, 11, Math.round(potY - 2), [38, 20, 44]);
      setPx(cell, 13, Math.round(potY), [38, 20, 44]);
      setPx(cell, 12, Math.round(potY + 1), [255, 224, 120]);
    }

    applyOutline(cell, stonePot[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

// ============================================================================
// G. MINI-BOSS: 遺跡の番人「イワゴロン」 (Ancient Mossy Ruin Golem — 240x48 = 5 frames @ 48x48!)
//    0: Idle Guardian, 1: Jump Windup Squash, 2: Air Slam Raise, 3: Boulder Roll, 4: Cracked Stunned!
// ============================================================================
function buildBossGolemSheet() {
  const cw = 48, ch = 48;
  const sheet = makeCanvas(cw * 5, ch);
  const stone = [[38, 42, 64], [74, 82, 108], [118, 128, 148], [174, 180, 190], [228, 228, 218]];
  const moss  = [[16, 48, 54], [32, 102, 72], [68, 166, 82], [134, 218, 92], [204, 246, 126]];
  const gold  = [[96, 46, 22], [168, 96, 30], [228, 156, 48], [252, 210, 88], [255, 248, 180]];
  const cyan  = [[18, 72, 96], [34, 148, 174], [82, 220, 224], [166, 252, 242], [248, 255, 246]];

  for (let f = 0; f < 5; f++) {
    const cell = makeCanvas(cw, ch);

    if (f === 3) {
      // Frame 3: Giant spinning mossy boulder charge ball!
      drawShadedEllipse(cell, 24, 26, 17.5, 16.5, stone, 0.08);
      // Moss patches & golden equatorial rune band
      drawShadedEllipse(cell, 18, 16, 8.0, 4.5, moss, 0.2);
      drawShadedEllipse(cell, 31, 32, 6.5, 4.0, moss, -0.1);
      for (let x = 9; x <= 39; x++) {
        setPx(cell, x, 25, gold[3]);
        setPx(cell, x, 26, gold[2]);
        if (x % 6 === 0) {
          fillRect(cell, x, 24, 2, 4, cyan[4]);
        }
      }
      applyOutline(cell, stone[0]);
      composite(sheet, cell, f * cw, 0);
      continue;
    }

    const squashY = f === 1 ? 4 : f === 2 ? -5 : f === 4 ? 2 : 0;
    const bodyCy = 25 + squashY;
    const bodyRx = f === 1 ? 15.8 : f === 2 ? 13.0 : 14.5;
    const bodyRy = f === 1 ? 11.8 : f === 2 ? 14.8 : 13.5;

    // Sturdy stone feet
    const footY = f === 2 ? 38 : 41;
    drawShadedEllipse(cell, 16, footY, 5.2, 3.6, stone, -0.15);
    drawShadedEllipse(cell, 32, footY, 5.2, 3.6, stone, -0.05);

    // Massive carved ruin stone torso
    drawShadedEllipse(cell, 24, bodyCy, bodyRx, bodyRy, stone, 0.08);

    // Lush emerald moss mantle draped across crown & shoulders!
    drawShadedEllipse(cell, 24, bodyCy - bodyRy + 3.5, bodyRx * 0.88, 5.4, moss, 0.25);
    drawShadedEllipse(cell, 14, bodyCy - bodyRy + 6.0, 5.2, 3.6, moss, 0.1);
    drawShadedEllipse(cell, 34, bodyCy - bodyRy + 6.0, 5.2, 3.6, moss, -0.05);

    // Ancient golden crown crest on forehead
    fillRect(cell, 19, Math.round(bodyCy - bodyRy + 1), 10, 3, gold[3]);
    fillRect(cell, 22, Math.round(bodyCy - bodyRy - 1), 4, 3, gold[4]);

    // Glowing cyan rune eyes (or bright amber on jump windup, or dizzy "> <" when stunned!)
    const eyeY = Math.round(bodyCy - 2);
    if (f === 4) {
      // Cracked open core + dizzy eyes!
      drawShadedEllipse(cell, 24, bodyCy + 4, 6.2, 5.2, cyan, 0.35);
      drawCuteEyes(cell, 18, 30, eyeY, null, true, false);
      // Cracks radiating from core
      for (const [cx, cy] of [[24, bodyCy - 7], [23, bodyCy - 5], [25, bodyCy - 3], [16, bodyCy + 3], [32, bodyCy + 3]]) {
        fillRect(cell, cx, cy, 2, 2, [40, 20, 44]);
      }
      // Orbiting golden dizzy stars above head!
      for (const [sx, sy] of [[15, 7], [24, 5], [33, 7]]) {
        setPx(cell, sx, sy, gold[4]);
        setPx(cell, sx - 1, sy, gold[3]);
        setPx(cell, sx + 1, sy, gold[3]);
        setPx(cell, sx, sy - 1, gold[3]);
        setPx(cell, sx, sy + 1, gold[3]);
      }
    } else {
      const eyeRamp = f === 1 || f === 2 ? gold : cyan;
      // Recessed dark stone visor band
      fillRect(cell, 14, eyeY - 2, 20, 5, stone[0]);
      fillRect(cell, 16, eyeY - 1, 4, 3, eyeRamp[3]);
      fillRect(cell, 17, eyeY - 1, 2, 2, eyeRamp[4]);
      fillRect(cell, 28, eyeY - 1, 4, 3, eyeRamp[3]);
      fillRect(cell, 29, eyeY - 1, 2, 2, eyeRamp[4]);
      // Chest ancient rune crest
      fillRect(cell, 21, bodyCy + 4, 6, 6, gold[2]);
      fillRect(cell, 22, bodyCy + 5, 4, 4, eyeRamp[3]);
      fillRect(cell, 23, bodyCy + 6, 2, 2, eyeRamp[4]);
    }

    // Giant floating/articulated boulder fists!
    const fistLY = f === 2 ? 12 : f === 1 ? 33 : f === 4 ? 36 : 29;
    const fistRY = f === 2 ? 12 : f === 1 ? 33 : f === 4 ? 36 : 29;
    const fistLX = f === 2 ? 9 : 7;
    const fistRX = f === 2 ? 39 : 41;
    drawShadedEllipse(cell, fistLX, fistLY, 5.4, 5.2, stone, 0.15);
    drawShadedEllipse(cell, fistRX, fistRY, 5.4, 5.2, stone, 0.05);
    // Gold knuckle studs
    fillRect(cell, fistLX - 1, fistLY, 2, 2, gold[3]);
    fillRect(cell, fistRX - 1, fistRY, 2, 2, gold[3]);

    applyOutline(cell, stone[0]);
    composite(sheet, cell, f * cw, 0);
  }
  return sheet;
}

function main() {
  const acorn   = buildAcornSprite();
  const shroom  = buildShroomSprite();
  const beetle  = buildBeetleSprite();
  const frog    = buildFrogSprite();
  const wisp    = buildWispSprite();
  const potcrab = buildPotCrabSprite();
  const golem   = buildBossGolemSheet();

  const out = {
    'enemy-acorn.png': acorn,
    'enemy-shroom.png': shroom,
    'enemy-beetle.png': beetle,
    'enemy-frog.png': frog,
    'enemy-wisp.png': wisp,
    'enemy-potcrab.png': potcrab,
    'boss-golem.png': golem,
  };
  for (const [name, img] of Object.entries(out)) {
    fs.writeFileSync(path.join(OUT_DIR, name), encodePng(img));
  }

  // Inspect new Pot-Crab + Boss Golem 3x
  const insp = makeCanvas(256 * 3, 92 * 3);
  fillRect(insp, 0, 0, insp.w, insp.h, [118, 192, 92]);
  composite(insp, scaleNN(potcrab, 3), 8 * 3, 6 * 3);
  composite(insp, scaleNN(golem, 3), 8 * 3, 36 * 3);
  fs.writeFileSync(path.join(WORK_DIR, 'inspect-new-enemies-boss-3x.png'), encodePng(insp));

  console.log('Done! Generated all Adventure 2 creatures + Pot-Crab + Boss Golem in:', OUT_DIR);
}

main();
