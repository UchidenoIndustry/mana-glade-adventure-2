// 32x32 8-Direction Hero & Base Humanoid Generator — Adventure 2 Edition
// Generates complete 8-direction sprite sheets for hero / base / partmap variants:
//   - idle (32x32 x 8 dirs)
//   - walk (32x32 x 8 dirs x 8 frames)
//   - attack (48x48 x 8 dirs x 4 frames)
//   - jump (32x32 x 8 dirs x 3 frames: takeoff, apex, landing squash)
//   - carry-idle (32x32 x 8 dirs x 1 frame: overhead hold)
//   - carry-walk (32x32 x 8 dirs x 8 frames: walking while carrying overhead)
//   - throw (32x32 x 8 dirs x 4 frames: crouch-grab, lift, throw-release, follow-through)
//   - roll (32x32 x 8 dirs x 4 frames: 8-way dodge roll / somersault)

const fs = require('node:fs');
const path = require('node:path');
const { encodePng, makeCanvas, setPx, fillRect, composite, scaleNN } = require('./imagelib.cjs');

const OUT_DIR = path.resolve(__dirname, '../public/assets/hero');
const WORK_DIR = path.resolve(__dirname, '../work/hero-inspect');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(WORK_DIR, { recursive: true });

// ============================================================================
// 1. CONFIGURATION
// ============================================================================
const CFG = {
  cellSize: 32,
  anchorX: 16,
  groundY: 28,
  elevDeg: 18,
  frameDelayCs: 11,
  stridePx: 2.0,
};

const ELEV_RAD = (CFG.elevDeg * Math.PI) / 180;
const COS_E = Math.cos(ELEV_RAD);
const SIN_E = Math.sin(ELEV_RAD);

const DIRS = [
  { name: 'S',  yawDeg: 0 },
  { name: 'SW', yawDeg: -45 },
  { name: 'W',  yawDeg: -90 },
  { name: 'NW', yawDeg: -135 },
  { name: 'N',  yawDeg: 180 },
  { name: 'NE', yawDeg: 135 },
  { name: 'E',  yawDeg: 90 },
  { name: 'SE', yawDeg: 45 },
];

// ============================================================================
// 2. SECRET OF MANA INSPIRED 16-BIT HUE-SHIFTED PALETTES
// ============================================================================
const RAMPS = {
  outlineBase: [34, 24, 42],
  eyeDark:     [40, 22, 46],
  eyeShine:    [255, 248, 232],

  skinBase:    [[142, 92, 74],  [184, 128, 102], [222, 168, 134], [244, 202, 168]],
  skinBaseFar: [[108, 66, 54],  [146, 96, 76],   [182, 132, 104], [206, 156, 126]],
  underTop:    [[62, 72, 86],   [90, 102, 120],  [122, 136, 156], [154, 168, 188]],
  underBtm:    [[38, 44, 56],   [56, 65, 80],    [78, 90, 110],   [102, 116, 138]],

  pmHead:      [[170, 152, 120],[212, 194, 160], [238, 224, 196], [250, 242, 224]],
  pmTorso:     [[34, 96, 98],   [52, 136, 136],  [78, 174, 170],  [114, 206, 200]],
  pmPelvis:    [[46, 62, 104],  [68, 90, 146],   [98, 124, 186],  [132, 158, 214]],
  pmRight:     [[164, 68, 34],  [210, 102, 48],  [242, 142, 76],  [254, 184, 120]],
  pmLeft:      [[36, 96, 166],  [56, 136, 212],  [92, 176, 244],  [144, 210, 254]],
  pmHandR:     [[196, 122, 34], [236, 162, 56],  [252, 202, 98],  [255, 228, 154]],
  pmHandL:     [[34, 148, 132], [54, 188, 168],  [96, 222, 202],  [152, 244, 230]],
  pmFootR:     [[124, 44, 34],  [164, 64, 46],   [202, 94, 68],   [228, 128, 96]],
  pmFootL:     [[36, 64, 132],  [52, 92, 176],   [80, 126, 214],  [116, 162, 240]],

  manaSkin:    [[168, 94, 82],  [214, 142, 114], [246, 190, 152], [255, 224, 188]],
  manaSkinFar: [[132, 70, 68],  [174, 108, 88],  [212, 152, 118], [234, 180, 146]],
  manaHair:    [[96, 36, 38],   [154, 66, 40],   [214, 118, 52],  [250, 182, 92]],
  manaRed:     [[114, 24, 48],  [182, 42, 56],   [234, 82, 68],   [255, 146, 110]],
  manaTunic:   [[24, 72, 74],   [38, 122, 96],   [72, 180, 116],  [136, 228, 146]],
  manaTunicFar:[[18, 52, 62],   [28, 92, 80],    [52, 140, 98],   [96, 186, 122]],
  manaCream:   [[132, 102, 84], [186, 154, 118], [234, 210, 164], [255, 246, 214]],
  manaPants:   [[36, 38, 76],   [54, 62, 116],   [84, 98, 158],   [124, 142, 198]],
  manaPantsFar:[[26, 28, 58],   [40, 46, 88],    [64, 76, 124],   [92, 108, 158]],
  manaBoot:    [[74, 34, 34],   [124, 64, 42],   [176, 104, 58],  [222, 154, 94]],
  manaBootFar: [[54, 24, 30],   [92, 46, 36],    [134, 78, 46],   [174, 116, 70]],
  manaGold:    [[148, 86, 28],  [208, 142, 42],  [248, 200, 74],  [255, 242, 152]],
  manaSteel:   [[66, 86, 118],  [124, 158, 192], [194, 224, 244], [248, 255, 255]],
};

const SELECTIVE_OUTLINE = {
  hair:    [58, 22, 34],
  bandana: [72, 16, 36],
  skin:    [66, 32, 40],
  tunic:   [16, 42, 50],
  cream:   [68, 44, 44],
  pants:   [24, 24, 52],
  boot:    [48, 22, 28],
  gold:    [66, 34, 20],
  steel:   [32, 46, 74],
  base:    [32, 22, 38],
};

// ============================================================================
// 3. 3D MATH & KINEMATICS
// ============================================================================
const vAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vMul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vLen = (a) => Math.hypot(a[0], a[1], a[2]);
const vNorm = (a) => {
  const l = vLen(a) || 1e-6;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function rotY(p, deg) {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
}

function rotX(p, deg) {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
}

function solveArmIK(sh, target, L1, L2, elbowHintDir) {
  const diff = vSub(target, sh);
  const dRaw = vLen(diff);
  const d = Math.max(Math.abs(L1 - L2) + 0.05, Math.min(L1 + L2 - 0.05, dRaw));
  const u = vNorm(diff);
  const hProj = vSub(elbowHintDir, vMul(u, vDot(elbowHintDir, u)));
  const bendDir = vNorm(vLen(hProj) > 1e-4 ? hProj : [0, -1, -1]);
  const a = (L1 * L1 + d * d - L2 * L2) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  return vAdd(vAdd(sh, vMul(u, a)), vMul(bendDir, h));
}

function solveLegIK(hip, ank, L1, L2) {
  const dz = ank[2] - hip[2];
  const dy = ank[1] - hip[1];
  const maxD = L1 + L2 - 0.03;
  const minD = Math.abs(L1 - L2) + 0.03;
  const d = Math.max(minD, Math.min(maxD, Math.hypot(dz, dy)));
  const baseAng = Math.atan2(dz, -dy);
  const cosA = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
  const alpha = Math.acos(cosA);
  const thighAng = baseAng + alpha;
  return [
    hip[0] * 0.65 + ank[0] * 0.35,
    hip[1] - L1 * Math.cos(thighAng),
    hip[2] + L1 * Math.sin(thighAng),
  ];
}

const LEG_PHASE = [
  { ankZ: +3.9, ankY: 2.1,  footDeg: +16, mode: 'normal', grounded: true,  ballZ: +5.1 },
  { ankZ: +1.9, ankY: 1.85, footDeg: 0,   mode: 'normal', grounded: true,  ballZ: +3.1 },
  { ankZ: -0.1, ankY: 1.85, footDeg: 0,   mode: 'normal', grounded: true,  ballZ: +1.1 },
  { ankZ: -2.1, ankY: 2.3,  footDeg: -20, mode: 'toeoff', grounded: true,  ballZ: -0.9 },
  { ankZ: -3.9, ankY: 2.9,  footDeg: -32, mode: 'toeoff', grounded: true,  ballZ: -2.9 },
  { ankZ: -3.4, ankY: 4.7,  footDeg: -24, mode: 'normal', grounded: false, ballZ: -2.4 },
  { ankZ: -0.3, ankY: 4.2,  footDeg: -10, mode: 'normal', grounded: false, ballZ: +0.9 },
  { ankZ: +2.9, ankY: 3.1,  footDeg: +10, mode: 'normal', grounded: false, ballZ: +4.1 },
];

const WALK_BOB_Y      = [-0.25, -1.15, +0.2, +0.95, -0.25, -1.15, +0.2, +0.95];
const WALK_SWAY_X     = [-0.35, -0.75, -0.8, -0.35, +0.35, +0.75, +0.8, +0.35];
const WALK_PELVIS_YAW = [+12, +9, 0, -7, -12, -9, 0, +7];
const WALK_SH_YAW     = [-18, -20, -5, +12, +18, +20, +5, -12];
const WALK_ARM_R_DEG  = [-32, -36, -8, +22, +32, +36, +8, -22];
const WALK_ARM_L_DEG  = [+32, +36, +8, -22, -32, -36, -8, +22];
const WALK_TORSO_LEAN = [4.5, 5.5, 4.0, 3.5, 4.5, 5.5, 4.0, 3.5];

// Shared sturdy base rig constants (keeps hero / base / partmap & all future characters consistent!)
const RIG = {
  pelvisY: 9.4,
  shX: 3.15,
  hipX: 1.68,
  legL1: 4.15,
  legL2: 4.05,
  armL1: 3.55,
  armL2: 3.35,
};

// Dedicated 8-frame athletic RUN leg cycle (true flight phase + wide stride + bold forward sprint lean!)
const RUN_LEG_PHASE = [
  { ankZ: +4.5, ankY: 2.2,  footDeg: +22, mode: 'normal', grounded: true,  ballZ: +5.5 }, // 0: Contact (front strike)
  { ankZ: +1.1, ankY: 1.85, footDeg: 0,   mode: 'normal', grounded: true,  ballZ: +2.4 }, // 1: Down / absorb
  { ankZ: -3.8, ankY: 2.6,  footDeg: -34, mode: 'toeoff', grounded: true,  ballZ: -2.6 }, // 2: Explosive push-off
  { ankZ: -5.8, ankY: 5.8,  footDeg: -46, mode: 'normal', grounded: false, ballZ: -4.8 }, // 3: Flight (high back kick!)
  { ankZ: -4.9, ankY: 6.5,  footDeg: -38, mode: 'normal', grounded: false, ballZ: -3.9 }, // 4: High tuck recovery
  { ankZ: -0.9, ankY: 5.6,  footDeg: -16, mode: 'normal', grounded: false, ballZ: +0.2 }, // 5: High knee drive forward
  { ankZ: +3.0, ankY: 4.4,  footDeg: +8,  mode: 'normal', grounded: false, ballZ: +4.0 }, // 6: Reaching forward
  { ankZ: +4.7, ankY: 3.4,  footDeg: +20, mode: 'normal', grounded: false, ballZ: +5.7 }, // 7: Flight reach pre-strike
];

const RUN_BOB_Y      = [-0.45, -1.65, +0.35, +1.75, -0.45, -1.65, +0.35, +1.75];
const RUN_SWAY_X     = [-0.55, -0.95, -0.5, 0, +0.55, +0.95, +0.5, 0];
const RUN_PELVIS_YAW = [+18, +14, 0, -10, -18, -14, 0, +10];
const RUN_SH_YAW     = [-26, -24, -4, +16, +26, +24, +4, -16];
const RUN_ARM_R_DEG  = [-56, -50, -8, +42, +56, +50, +8, -42];
const RUN_ARM_L_DEG  = [+56, +50, +8, -42, -56, -50, -8, +42];
const RUN_TORSO_LEAN = [29, 32, 30, 27, 29, 32, 30, 27];

// Standard idle / walk / run / carry-idle / carry-walk skeleton
function buildSkeleton(poseType, frameIdx = 0) {
  const isRun = poseType === 'run';
  const isCarry = poseType === 'carry-idle' || poseType === 'carry-walk';
  const isIdle = poseType === 'idle' || poseType === 'carry-idle';
  const bobY = (isIdle ? 0 : isRun ? RUN_BOB_Y[frameIdx] : WALK_BOB_Y[frameIdx]) + (isCarry ? -0.45 : isRun ? -0.65 : 0);
  const swayX = isIdle ? 0 : (isRun ? RUN_SWAY_X[frameIdx] : WALK_SWAY_X[frameIdx]) * (isCarry ? 0.65 : 1);
  const pelvisYaw = isIdle ? 0 : (isRun ? RUN_PELVIS_YAW[frameIdx] : WALK_PELVIS_YAW[frameIdx]) * (isCarry ? 0.6 : 1);
  const shYaw = isIdle ? 0 : (isRun ? RUN_SH_YAW[frameIdx] : WALK_SH_YAW[frameIdx]) * (isCarry ? 0.25 : 1);
  const leanDeg = isIdle ? (isCarry ? 2.5 : 0) : isRun ? RUN_TORSO_LEAN[frameIdx] : WALK_TORSO_LEAN[frameIdx];
  const leanRad = (leanDeg * Math.PI) / 180;

  const pelvis = [swayX, RIG.pelvisY + bobY, isRun ? -1.65 : 0.0];
  const waist  = [swayX * 0.85, pelvis[1] + 2.0 * Math.cos(leanRad), pelvis[2] + 2.0 * Math.sin(leanRad)];
  const chest  = [swayX * 0.65, waist[1] + 2.45 * Math.cos(leanRad), waist[2] + 2.45 * Math.sin(leanRad)];
  const neck   = [swayX * 0.45, chest[1] + (isRun ? 1.75 : 2.0), chest[2] + (isRun ? 1.15 : 0.2)];
  const head   = [swayX * 0.35, neck[1] + (isRun ? 3.55 : 3.85), neck[2] + (isRun ? 1.35 : 0.25)];

  const shR = vAdd(chest, rotY([-RIG.shX, +0.9, 0], shYaw));
  const shL = vAdd(chest, rotY([+RIG.shX, +0.9, 0], shYaw));

  const hipR = vAdd(pelvis, rotY([-RIG.hipX, -0.35, 0], pelvisYaw));
  const hipL = vAdd(pelvis, rotY([+RIG.hipX, -0.35, 0], pelvisYaw));

  const poseR = isIdle
    ? { ankZ: 0, ankY: 1.85, footDeg: 0, mode: 'normal', grounded: true, ballZ: 1.2 }
    : isRun
      ? RUN_LEG_PHASE[frameIdx]
      : LEG_PHASE[frameIdx];
  const poseL = isIdle
    ? { ankZ: 0, ankY: 1.85, footDeg: 0, mode: 'normal', grounded: true, ballZ: 1.2 }
    : isRun
      ? RUN_LEG_PHASE[(frameIdx + 4) % 8]
      : LEG_PHASE[(frameIdx + 4) % 8];

  // Wider grounded stance + subtle outward swing clearance so front/back legs read clearly as two boots!
  const stanceX = isIdle ? (isCarry ? 2.1 : 1.98) : isRun ? 2.0 : 1.92;
  const swingOutR = isIdle ? 0 : (poseR.grounded ? 0.12 : isRun ? 0.50 : 0.38);
  const swingOutL = isIdle ? 0 : (poseL.grounded ? 0.12 : isRun ? 0.50 : 0.38);
  const ankR = [-stanceX - swingOutR + (isIdle ? 0 : swayX * 0.25), poseR.ankY, poseR.ankZ];
  const ankL = [+stanceX + swingOutL + (isIdle ? 0 : swayX * 0.25), poseL.ankY, poseL.ankZ];
  const kneeR = solveLegIK(hipR, ankR, RIG.legL1, RIG.legL2);
  const kneeL = solveLegIK(hipL, ankL, RIG.legL1, RIG.legL2);
  kneeR[0] -= isRun ? 0.35 : 0.25;
  kneeL[0] += isRun ? 0.35 : 0.25;

  let elR, handR, elL, handL;
  if (isCarry) {
    const liftY = head[1] + 2.8;
    handR = [head[0] - 4.7, liftY, head[2] + 0.9];
    handL = [head[0] + 4.7, liftY, head[2] + 0.9];
    elR = solveArmIK(shR, handR, RIG.armL1, RIG.armL2, [-1.0, -0.35, 0.35]);
    elL = solveArmIK(shL, handL, RIG.armL1, RIG.armL2, [+1.0, -0.35, 0.35]);
  } else if (isRun) {
    // True athletic runner arms: elbows sharply bent ~82°, pumping vigorously forward & back-out!
    const buildRunArm = (sh, deg, sideSign) => {
      const r1 = (deg * Math.PI) / 180;
      const swingFrac = Math.min(1, Math.abs(deg) / 52);
      const elOut = 1.25 + swingFrac * 1.15;
      const el = [
        sh[0] + sideSign * elOut,
        sh[1] - RIG.armL1 * Math.cos(r1),
        sh[2] + RIG.armL1 * Math.sin(r1),
      ];
      // Bent runner forearm drives upward-forward when swinging forward, stays compactly tucked when driving back!
      const bendDeg = 76 + Math.max(0, deg) * 0.45;
      const r2 = ((deg + bendDeg) * Math.PI) / 180;
      const handOut = deg > 0 ? 0.15 : 0.45 + swingFrac * 0.4;
      const hand = [
        el[0] + sideSign * handOut,
        el[1] - RIG.armL2 * Math.cos(r2),
        el[2] + RIG.armL2 * Math.sin(r2),
      ];
      return { el, hand };
    };
    const armR = buildRunArm(shR, RUN_ARM_R_DEG[frameIdx], -1);
    const armL = buildRunArm(shL, RUN_ARM_L_DEG[frameIdx], +1);
    elR = armR.el; handR = armR.hand;
    elL = armL.el; handL = armL.hand;
  } else {
    // Natural A-frame arm hang + dynamic outward swing flare so front/back walks read lively & non-matchstick!
    const buildArm = (sh, deg, sideSign) => {
      const r1 = (deg * Math.PI) / 180;
      const swingFrac = isIdle ? 0 : Math.min(1, Math.abs(deg) / 34);
      const elOut = isIdle ? 0.82 : (0.85 + swingFrac * 0.95);
      const el = [
        sh[0] + sideSign * elOut,
        sh[1] - RIG.armL1 * Math.cos(r1),
        sh[2] + RIG.armL1 * Math.sin(r1),
      ];
      const bendDeg = isIdle ? 10 : (16 + Math.max(0, deg) * 0.55);
      const r2 = ((deg + bendDeg) * Math.PI) / 180;
      const handOut = isIdle ? 0.35 : (0.35 + swingFrac * 0.65);
      const hand = [
        el[0] + sideSign * handOut,
        el[1] - RIG.armL2 * Math.cos(r2),
        el[2] + RIG.armL2 * Math.sin(r2),
      ];
      return { el, hand };
    };
    const armR = buildArm(shR, isIdle ? -3 : WALK_ARM_R_DEG[frameIdx], -1);
    const armL = buildArm(shL, isIdle ? -3 : WALK_ARM_L_DEG[frameIdx], +1);
    elR = armR.el; handR = armR.hand;
    elL = armL.el; handL = armL.hand;
  }

  return {
    pelvis, waist, chest, neck, head,
    shR, shL, hipR, hipL,
    kneeR, kneeL, ankR, ankL, poseR, poseL,
    elR, handR, elL, handL,
    pelvisYaw, shYaw, bobY,
    capeAnchor: [chest[0], chest[1] + 1.1, chest[2] - 1.7],
    scarfLift: isRun ? 2.5 + Math.sin((frameIdx / 8) * Math.PI * 4) * 0.45 : 0,
    sword: null,
  };
}

// 4-frame dynamic sword-slash skeleton (48x48 cell)
function buildAttackSkeleton(atkIdx = 0) {
  const specs = [
    {
      lungeZ: -0.6, bobY: -0.5, shYaw: -36, pelYaw: -16, leanDeg: 4,
      ankRZ: -1.8, ankLZ: +1.6,
      handR: [-5.4, 15.8, -1.8],
      swordDir: vNorm([-0.62, +0.62, -0.48]),
      handL: [+3.4, 12.6, +3.6],
    },
    {
      lungeZ: +1.6, bobY: -1.1, shYaw: +16, pelYaw: +8, leanDeg: 14,
      ankRZ: +3.2, ankLZ: -2.4,
      handR: [-1.4, 13.0, +6.2],
      swordDir: vNorm([-0.32, +0.06, +0.94]),
      handL: [+4.4, 12.2, -0.8],
    },
    {
      lungeZ: +1.2, bobY: -0.7, shYaw: +44, pelYaw: +20, leanDeg: 10,
      ankRZ: +2.8, ankLZ: -2.1,
      handR: [+4.2, 12.6, +5.2],
      swordDir: vNorm([+0.88, -0.10, +0.46]),
      handL: [+4.6, 11.4, -2.0],
    },
    {
      lungeZ: +0.4, bobY: -0.2, shYaw: +18, pelYaw: +8, leanDeg: 5,
      ankRZ: +1.4, ankLZ: -1.0,
      handR: [-2.4, 11.8, +4.4],
      swordDir: vNorm([-0.15, +0.25, +0.95]),
      handL: [+3.4, 10.6, +1.0],
    },
  ];
  const sp = specs[atkIdx];
  const leanRad = (sp.leanDeg * Math.PI) / 180;

  const pelvis = [0, RIG.pelvisY + sp.bobY, sp.lungeZ];
  const waist  = [0, pelvis[1] + 2.0 * Math.cos(leanRad), pelvis[2] + 2.0 * Math.sin(leanRad)];
  const chest  = [0, waist[1] + 2.45 * Math.cos(leanRad), waist[2] + 2.45 * Math.sin(leanRad)];
  const neck   = [0, chest[1] + 2.0, chest[2] + 0.25];
  const head   = [0, neck[1] + 3.85, neck[2] + 0.35];

  const shR = vAdd(chest, rotY([-RIG.shX, +0.9, 0], sp.shYaw));
  const shL = vAdd(chest, rotY([+RIG.shX, +0.9, 0], sp.shYaw));
  const hipR = vAdd(pelvis, rotY([-RIG.hipX, -0.35, 0], sp.pelYaw));
  const hipL = vAdd(pelvis, rotY([+RIG.hipX, -0.35, 0], sp.pelYaw));

  const poseR = { ankZ: sp.ankRZ, ankY: 1.85, footDeg: 0, mode: 'normal', grounded: true, ballZ: sp.ankRZ + 1.2 };
  const poseL = { ankZ: sp.ankLZ, ankY: 1.85, footDeg: 0, mode: 'normal', grounded: true, ballZ: sp.ankLZ + 1.2 };
  const ankR = [-2.0, 1.85, sp.ankRZ];
  const ankL = [+2.0, 1.85, sp.ankLZ];
  const kneeR = solveLegIK(hipR, ankR, RIG.legL1, RIG.legL2);
  const kneeL = solveLegIK(hipL, ankL, RIG.legL1, RIG.legL2);

  const elR = solveArmIK(shR, sp.handR, RIG.armL1, RIG.armL2, [-0.8, -0.5, -0.3]);
  const elL = solveArmIK(shL, sp.handL, RIG.armL1, RIG.armL2, [+0.8, -0.5, -0.4]);

  return {
    pelvis, waist, chest, neck, head,
    shR, shL, hipR, hipL,
    kneeR, kneeL, ankR, ankL, poseR, poseL,
    elR, handR: sp.handR,
    elL, handL: sp.handL,
    pelvisYaw: sp.pelYaw, shYaw: sp.shYaw, bobY: sp.bobY,
    capeAnchor: [chest[0], chest[1] + 1.1, chest[2] - 1.7],
    scarfLift: 0,
    sword: {
      hand: sp.handR,
      dir: sp.swordDir,
      len: 10.6,
    },
  };
}

// NEW: 4-frame 8-direction Dash-Thrust Lunge (ダッシュ突き — 48x48 cell!)
// 0: Coiled Hip-Draw Prep, 1: Explosive Straight Lunge Thrust, 2: Full-Extension Piercing Hold, 3: Crisp Recovery
function buildThrustSkeleton(atkIdx = 0) {
  const specs = [
    // 0: Coiled forward-leaning prep — blade drawn tight at right side pointing dead-ahead!
    {
      lungeZ: -1.4, bobY: -1.2, shYaw: -28, pelYaw: -16, leanDeg: 20,
      ankRZ: -2.6, ankLZ: +2.4,
      handR: [-4.2, 11.4, -1.6],
      handL: [+3.2, 12.6, +3.4],
      swordDir: vNorm([+0.03, +0.02, +1.0]),
      swordLen: 10.6,
      scarfLift: 2.2,
    },
    // 1: Explosive straight lunge thrust — right arm & broadsword rocketing straight forward along shoulder line!
    {
      lungeZ: +2.4, bobY: -1.7, shYaw: +22, pelYaw: +14, leanDeg: 29,
      ankRZ: +3.8, ankLZ: -3.6,
      handR: [-2.6, 12.2, +7.6],
      handL: [+4.4, 12.0, -3.0],
      swordDir: vNorm([-0.04, -0.06, +0.997]),
      swordLen: 12.4,
      scarfLift: 3.4,
    },
    // 2: Peak piercing follow-through — full forward extension with dramatic counterweight arm!
    {
      lungeZ: +2.8, bobY: -1.5, shYaw: +25, pelYaw: +16, leanDeg: 27,
      ankRZ: +4.0, ankLZ: -3.4,
      handR: [-2.5, 12.4, +8.0],
      handL: [+4.6, 11.6, -3.4],
      swordDir: vNorm([-0.04, -0.05, +0.998]),
      swordLen: 12.0,
      scarfLift: 3.1,
    },
    // 3: Snappy pull-back recovery to balanced guard
    {
      lungeZ: +0.8, bobY: -0.5, shYaw: +8, pelYaw: +4, leanDeg: 11,
      ankRZ: +2.0, ankLZ: -1.6,
      handR: [-2.6, 12.0, +3.8],
      handL: [+3.4, 11.4, +0.6],
      swordDir: vNorm([-0.04, +0.16, +0.98]),
      swordLen: 10.4,
      scarfLift: 1.2,
    },
  ];

  const sp = specs[atkIdx];
  const leanRad = (sp.leanDeg * Math.PI) / 180;

  const pelvis = [0, RIG.pelvisY + sp.bobY, sp.lungeZ];
  const waist  = [0, pelvis[1] + 2.0 * Math.cos(leanRad), pelvis[2] + 2.0 * Math.sin(leanRad)];
  const chest  = [0, waist[1] + 2.45 * Math.cos(leanRad), waist[2] + 2.45 * Math.sin(leanRad)];
  const neck   = [0, chest[1] + 1.95 * Math.cos(leanRad * 0.5), chest[2] + 1.95 * Math.sin(leanRad * 0.5) + 0.2];
  const head   = [0, neck[1] + 3.8, neck[2] + 0.5];

  const shR  = vAdd(chest, rotY([-RIG.shX, +0.85, 0], sp.shYaw));
  const shL  = vAdd(chest, rotY([+RIG.shX, +0.85, 0], sp.shYaw));
  const hipR = vAdd(pelvis, rotY([-RIG.hipX, -0.35, 0], sp.pelYaw));
  const hipL = vAdd(pelvis, rotY([+RIG.hipX, -0.35, 0], sp.pelYaw));

  const poseR = { ankZ: sp.ankRZ, ankY: 1.85, footDeg: 0, mode: 'normal', grounded: true, ballZ: sp.ankRZ + 1.2 };
  const poseL = { ankZ: sp.ankLZ, ankY: 1.85, footDeg: 0, mode: 'normal', grounded: true, ballZ: sp.ankLZ + 1.2 };
  const ankR  = [-2.0, 1.85, sp.ankRZ];
  const ankL  = [+2.0, 1.85, sp.ankLZ];
  const kneeR = solveLegIK(hipR, ankR, RIG.legL1, RIG.legL2);
  const kneeL = solveLegIK(hipL, ankL, RIG.legL1, RIG.legL2);

  const elR = solveArmIK(shR, sp.handR, RIG.armL1, RIG.armL2, [-0.85, -0.45, -0.25]);
  const elL = solveArmIK(shL, sp.handL, RIG.armL1, RIG.armL2, [+0.85, -0.45, -0.35]);

  return {
    pelvis, waist, chest, neck, head,
    shR, shL, hipR, hipL,
    kneeR, kneeL, ankR, ankL, poseR, poseL,
    elR, handR: sp.handR,
    elL, handL: sp.handL,
    pelvisYaw: sp.pelYaw, shYaw: sp.shYaw, bobY: sp.bobY,
    capeAnchor: [chest[0], chest[1] + 1.05, chest[2] - 1.75],
    scarfLift: sp.scarfLift,
    sword: {
      hand: sp.handR,
      dir: sp.swordDir,
      len: sp.swordLen,
    },
  };
}

// NEW: 4-frame 8-direction Jump Plunge / Helm-Breaker Cleave (ジャンプ斬り落とし — 48x48 cell!)
// 0: Mid-air Overhead Raise, 1: Diving Vertical Cleave, 2: Ground Impact Slam, 3: Crisp Pull-up Recovery
function buildAirAttackSkeleton(atkIdx = 0) {
  const specs = [
    // 0: Mid-air Wind-up — knees tucked in air, BOTH hands hoisting broadsword high overhead!
    {
      lungeZ: -0.4, bobY: +1.8, shYaw: -8, pelYaw: 0, leanDeg: -6,
      ankR: [-1.8, 5.0, +2.4], poseR: { footDeg: -22, mode: 'normal', grounded: false },
      ankL: [+1.8, 4.4, -2.0], poseL: { footDeg: -24, mode: 'normal', grounded: false },
      handR: [-1.2, 22.8, -0.4],
      handL: [+1.2, 22.6, -0.4],
      swordDir: vNorm([0.0, +0.86, -0.51]),
      scarfLift: +1.8,
    },
    // 1: Rapid Diving Vertical Cleave — body pitched forward, blade sweeping vertically downward!
    {
      lungeZ: +1.2, bobY: +0.6, shYaw: +6, pelYaw: +4, leanDeg: 22,
      ankR: [-1.9, 5.2, -1.8], poseR: { footDeg: -32, mode: 'normal', grounded: false },
      ankL: [+1.9, 4.4, -3.2], poseL: { footDeg: -36, mode: 'normal', grounded: false },
      handR: [-0.9, 13.4, +5.8],
      handL: [+1.1, 13.8, +5.4],
      swordDir: vNorm([0.0, -0.62, +0.78]),
      scarfLift: +3.0,
    },
    // 2: Ground Impact Slam — deep heroic knee-bend crouch driving blade straight into the earth!
    {
      lungeZ: +1.8, bobY: -2.6, shYaw: +8, pelYaw: +6, leanDeg: 26,
      ankR: [-2.2, 1.85, +2.4], poseR: { footDeg: 0, mode: 'normal', grounded: true },
      ankL: [+2.2, 1.85, -2.2], poseL: { footDeg: -10, mode: 'normal', grounded: true },
      handR: [-0.8, 9.2, +5.8],
      handL: [+1.0, 9.6, +5.4],
      swordDir: vNorm([0.0, -0.84, +0.54]),
      scarfLift: +1.6,
    },
    // 3: Crisp Recovery — lifting blade cleanly out of impact crouch
    {
      lungeZ: +0.8, bobY: -0.9, shYaw: +6, pelYaw: +4, leanDeg: 12,
      ankR: [-2.0, 1.85, +1.5], poseR: { footDeg: 0, mode: 'normal', grounded: true },
      ankL: [+2.0, 1.85, -1.2], poseL: { footDeg: 0, mode: 'normal', grounded: true },
      handR: [-1.8, 11.4, +4.8],
      handL: [+3.4, 10.6, +1.6],
      swordDir: vNorm([-0.10, -0.25, +0.96]),
      scarfLift: +0.6,
    },
  ];
  const sp = specs[atkIdx];
  const leanRad = (sp.leanDeg * Math.PI) / 180;

  const pelvis = [0, RIG.pelvisY + sp.bobY, sp.lungeZ];
  const waist  = [0, pelvis[1] + 2.0 * Math.cos(leanRad), pelvis[2] + 2.0 * Math.sin(leanRad)];
  const chest  = [0, waist[1] + 2.45 * Math.cos(leanRad), waist[2] + 2.45 * Math.sin(leanRad)];
  const neck   = [0, chest[1] + 2.0, chest[2] + 0.25];
  const head   = [0, neck[1] + 3.85, neck[2] + 0.35];

  const shR = vAdd(chest, rotY([-RIG.shX, +0.9, 0], sp.shYaw));
  const shL = vAdd(chest, rotY([+RIG.shX, +0.9, 0], sp.shYaw));
  const hipR = vAdd(pelvis, rotY([-RIG.hipX, -0.35, 0], sp.pelYaw));
  const hipL = vAdd(pelvis, rotY([+RIG.hipX, -0.35, 0], sp.pelYaw));

  const kneeR = solveLegIK(hipR, sp.ankR, RIG.legL1, RIG.legL2);
  const kneeL = solveLegIK(hipL, sp.ankL, RIG.legL1, RIG.legL2);

  const elHintR = atkIdx === 0 ? [-1.0, +0.2, +0.4] : [-0.9, +0.4, -0.3];
  const elHintL = atkIdx === 0 ? [+1.0, +0.2, +0.4] : [+0.9, +0.4, -0.3];
  const elR = solveArmIK(shR, sp.handR, RIG.armL1, RIG.armL2, elHintR);
  const elL = solveArmIK(shL, sp.handL, RIG.armL1, RIG.armL2, elHintL);

  return {
    pelvis, waist, chest, neck, head,
    shR, shL, hipR, hipL,
    kneeR, kneeL, ankR: sp.ankR, ankL: sp.ankL, poseR: sp.poseR, poseL: sp.poseL,
    elR, handR: sp.handR,
    elL, handL: sp.handL,
    pelvisYaw: sp.pelYaw, shYaw: sp.shYaw, bobY: sp.bobY,
    capeAnchor: [chest[0], chest[1] + 1.1, chest[2] - 1.7],
    scarfLift: sp.scarfLift,
    sword: {
      hand: sp.handR,
      dir: sp.swordDir,
      len: 11.4,
    },
  };
}

// NEW: 3-frame dynamic Jump skeleton (0: Takeoff rise, 1: Mid-air tuck/apex, 2: Landing squash)
function buildJumpSkeleton(frameIdx = 0) {
  const specs = [
    // 0: Takeoff — stretching upward, right knee driving high, left toe pushing off, arms raised joyfully!
    {
      bobY: +1.2, leanDeg: 6, shYaw: -10, pelYaw: +8,
      ankR: [-1.5, 4.8, +2.6], poseR: { footDeg: -14, mode: 'normal', grounded: false },
      ankL: [+1.5, 2.2, -2.5], poseL: { footDeg: -28, mode: 'normal', grounded: false },
      handR: [-4.4, 19.6, +2.8],
      handL: [+4.6, 17.8, -1.8],
      scarfLift: -1.4,
    },
    // 1: Mid-air Apex — classic cheerful hero jump tuck! Knees bent up, arms out wide for balance, scarf trailing!
    {
      bobY: +0.6, leanDeg: 10, shYaw: +8, pelYaw: -6,
      ankR: [-1.7, 5.2, +3.1], poseR: { footDeg: -22, mode: 'normal', grounded: false },
      ankL: [+1.7, 4.6, -2.4], poseL: { footDeg: -25, mode: 'normal', grounded: false },
      handR: [-5.2, 16.4, +1.8],
      handL: [+5.2, 16.4, -0.6],
      scarfLift: +1.8,
    },
    // 2: Landing Squash — crisp cushioned athletic crouch!
    {
      bobY: -2.2, leanDeg: 16, shYaw: 0, pelYaw: 0,
      ankR: [-2.0, 1.85, +1.2], poseR: { footDeg: 0, mode: 'normal', grounded: true },
      ankL: [+2.0, 1.85, -0.8], poseL: { footDeg: 0, mode: 'normal', grounded: true },
      handR: [-4.8, 10.4, +2.2],
      handL: [+4.8, 10.4, +2.2],
      scarfLift: +0.8,
    },
  ];
  const sp = specs[frameIdx];
  const leanRad = (sp.leanDeg * Math.PI) / 180;

  const pelvis = [0, RIG.pelvisY + sp.bobY, 0];
  const waist  = [0, pelvis[1] + 2.0 * Math.cos(leanRad), 2.0 * Math.sin(leanRad)];
  const chest  = [0, waist[1] + 2.45 * Math.cos(leanRad), waist[2] + 2.45 * Math.sin(leanRad)];
  const neck   = [0, chest[1] + 2.0, chest[2] + 0.25];
  const head   = [0, neck[1] + 3.85, neck[2] + 0.3];

  const shR = vAdd(chest, rotY([-RIG.shX, +0.9, 0], sp.shYaw));
  const shL = vAdd(chest, rotY([+RIG.shX, +0.9, 0], sp.shYaw));
  const hipR = vAdd(pelvis, rotY([-RIG.hipX, -0.35, 0], sp.pelYaw));
  const hipL = vAdd(pelvis, rotY([+RIG.hipX, -0.35, 0], sp.pelYaw));

  const kneeR = solveLegIK(hipR, sp.ankR, RIG.legL1, RIG.legL2);
  const kneeL = solveLegIK(hipL, sp.ankL, RIG.legL1, RIG.legL2);

  const elR = solveArmIK(shR, sp.handR, RIG.armL1, RIG.armL2, [-0.9, -0.3, -0.4]);
  const elL = solveArmIK(shL, sp.handL, RIG.armL1, RIG.armL2, [+0.9, -0.3, -0.4]);

  return {
    pelvis, waist, chest, neck, head,
    shR, shL, hipR, hipL,
    kneeR, kneeL, ankR: sp.ankR, ankL: sp.ankL,
    poseR: sp.poseR, poseL: sp.poseL,
    elR, handR: sp.handR, elL, handL: sp.handL,
    pelvisYaw: sp.pelYaw, shYaw: sp.shYaw, bobY: sp.bobY,
    capeAnchor: [chest[0], chest[1] + 1.1, chest[2] - 1.7],
    scarfLift: sp.scarfLift,
    sword: null,
  };
}

// NEW: 4-frame Grab / Lift / Throw skeleton
// 0: Crouch Grab, 1: Lift Hoist, 2: Throw Release, 3: Throw Follow-Through
function buildThrowSkeleton(frameIdx = 0) {
  const specs = [
    // 0: Crouch Grab — deep bend forward, reaching both hands out low to grab!
    {
      lungeZ: +0.6, bobY: -2.4, leanDeg: 26, shYaw: 0, pelYaw: 0,
      ankRZ: +1.4, ankLZ: -1.4,
      handR: [-2.6, 8.2, +5.4],
      handL: [+2.6, 8.2, +5.4],
      elHintR: [-0.9, +0.3, -0.3], elHintL: [+0.9, +0.3, -0.3],
    },
    // 1: Lift Hoist — rising strong, arms swinging up overhead!
    {
      lungeZ: +0.1, bobY: -0.8, leanDeg: 6, shYaw: 0, pelYaw: 0,
      ankRZ: +0.8, ankLZ: -0.8,
      handR: [-3.1, 20.6, +2.6],
      handL: [+3.1, 20.6, +2.6],
      elHintR: [-1.0, +0.1, +0.4], elHintL: [+1.0, +0.1, +0.4],
    },
    // 2: Dynamic Forward Throw Release!
    {
      lungeZ: +1.6, bobY: -1.0, leanDeg: 20, shYaw: +8, pelYaw: +6,
      ankRZ: +2.8, ankLZ: -2.3,
      handR: [-2.3, 15.8, +6.2],
      handL: [+2.3, 15.8, +6.2],
      elHintR: [-0.9, +0.3, -0.2], elHintL: [+0.9, +0.3, -0.2],
    },
    // 3: Crisp Follow-Through
    {
      lungeZ: +0.8, bobY: -0.4, leanDeg: 10, shYaw: +4, pelYaw: +4,
      ankRZ: +1.6, ankLZ: -1.2,
      handR: [-2.6, 11.4, +5.0],
      handL: [+2.6, 11.4, +5.0],
      elHintR: [-0.9, -0.2, -0.4], elHintL: [+0.9, -0.2, -0.4],
    },
  ];
  const sp = specs[frameIdx];
  const leanRad = (sp.leanDeg * Math.PI) / 180;

  const pelvis = [0, RIG.pelvisY + sp.bobY, sp.lungeZ];
  const waist  = [0, pelvis[1] + 2.0 * Math.cos(leanRad), pelvis[2] + 2.0 * Math.sin(leanRad)];
  const chest  = [0, waist[1] + 2.45 * Math.cos(leanRad), waist[2] + 2.45 * Math.sin(leanRad)];
  const neck   = [0, chest[1] + 2.0, chest[2] + 0.25];
  const head   = [0, neck[1] + 3.85, neck[2] + 0.35];

  const shR = vAdd(chest, rotY([-RIG.shX, +0.9, 0], sp.shYaw));
  const shL = vAdd(chest, rotY([+RIG.shX, +0.9, 0], sp.shYaw));
  const hipR = vAdd(pelvis, rotY([-RIG.hipX, -0.35, 0], sp.pelYaw));
  const hipL = vAdd(pelvis, rotY([+RIG.hipX, -0.35, 0], sp.pelYaw));

  const poseR = { ankZ: sp.ankRZ, ankY: 1.85, footDeg: 0, mode: 'normal', grounded: true };
  const poseL = { ankZ: sp.ankLZ, ankY: 1.85, footDeg: 0, mode: 'normal', grounded: true };
  const ankR = [-2.05, 1.85, sp.ankRZ];
  const ankL = [+2.05, 1.85, sp.ankLZ];
  const kneeR = solveLegIK(hipR, ankR, RIG.legL1, RIG.legL2);
  const kneeL = solveLegIK(hipL, ankL, RIG.legL1, RIG.legL2);

  const elR = solveArmIK(shR, sp.handR, RIG.armL1, RIG.armL2, sp.elHintR);
  const elL = solveArmIK(shL, sp.handL, RIG.armL1, RIG.armL2, sp.elHintL);

  return {
    pelvis, waist, chest, neck, head,
    shR, shL, hipR, hipL,
    kneeR, kneeL, ankR, ankL, poseR, poseL,
    elR, handR: sp.handR, elL, handL: sp.handL,
    pelvisYaw: sp.pelYaw, shYaw: sp.shYaw, bobY: sp.bobY,
    capeAnchor: [chest[0], chest[1] + 1.1, chest[2] - 1.7],
    scarfLift: frameIdx === 2 ? 1.5 : 0,
    sword: null,
  };
}

// NEW: 4-frame 8-way Dodge Roll / Tight Gymnast Somersault skeleton (compact round ball!)
function buildRollSkeleton(frameIdx = 0) {
  if (frameIdx === 0) {
    // 0: Low curved dive-in crouch — chin tucked, hands reaching forward to roll!
    const leanRad = (44 * Math.PI) / 180;
    const pelvis = [0, 6.8, -1.6];
    const waist  = [0, pelvis[1] + 1.8 * Math.cos(leanRad), pelvis[2] + 1.8 * Math.sin(leanRad)];
    const chest  = [0, waist[1] + 2.2 * Math.cos(leanRad), waist[2] + 2.2 * Math.sin(leanRad)];
    const neck   = [0, chest[1] + 1.1, chest[2] + 1.3];
    const head   = [0, neck[1] + 1.6, neck[2] + 2.2];
    const shR  = [-2.9, chest[1] + 0.4, chest[2] + 0.3];
    const shL  = [+2.9, chest[1] + 0.4, chest[2] + 0.3];
    const hipR = [-1.6, pelvis[1] - 0.3, pelvis[2]];
    const hipL = [+1.6, pelvis[1] - 0.3, pelvis[2]];
    const ankR = [-1.9, 2.0, -2.0];
    const ankL = [+1.9, 2.0, -0.6];
    const kneeR = solveLegIK(hipR, ankR, RIG.legL1, RIG.legL2);
    const kneeL = solveLegIK(hipL, ankL, RIG.legL1, RIG.legL2);
    const handR = [-2.5, 4.4, +3.8];
    const handL = [+2.5, 4.4, +3.8];
    const elR = solveArmIK(shR, handR, RIG.armL1, RIG.armL2, [-0.9, +0.4, -0.3]);
    const elL = solveArmIK(shL, handL, RIG.armL1, RIG.armL2, [+0.9, +0.4, -0.3]);
    return {
      pelvis, waist, chest, neck, head,
      shR, shL, hipR, hipL, kneeR, kneeL, ankR, ankL,
      poseR: { footDeg: -20, mode: 'normal', grounded: true },
      poseL: { footDeg: -10, mode: 'normal', grounded: true },
      elR, handR, elL, handL,
      pelvisYaw: 0, shYaw: 0, bobY: -2.4,
      capeAnchor: [chest[0], chest[1] + 1.1, chest[2] - 1.6],
      scarfLift: 2.0,
      rollPitch: 44,
      sword: null,
    };
  }

  if (frameIdx === 3) {
    // 3: Compact athletic crouch pop-up out of the roll!
    const leanRad = (22 * Math.PI) / 180;
    const pelvis = [0, 7.2, +0.2];
    const waist  = [0, pelvis[1] + 1.9 * Math.cos(leanRad), pelvis[2] + 1.9 * Math.sin(leanRad)];
    const chest  = [0, waist[1] + 2.3 * Math.cos(leanRad), waist[2] + 2.3 * Math.sin(leanRad)];
    const neck   = [0, chest[1] + 1.8, chest[2] + 0.6];
    const head   = [0, neck[1] + 3.4, neck[2] + 0.7];
    const shR  = [-3.0, chest[1] + 0.7, chest[2]];
    const shL  = [+3.0, chest[1] + 0.7, chest[2]];
    const hipR = [-1.7, pelvis[1] - 0.3, pelvis[2]];
    const hipL = [+1.7, pelvis[1] - 0.3, pelvis[2]];
    const ankR = [-2.1, 1.9, +1.8];
    const ankL = [+2.1, 1.9, -1.2];
    const kneeR = solveLegIK(hipR, ankR, RIG.legL1, RIG.legL2);
    const kneeL = solveLegIK(hipL, ankL, RIG.legL1, RIG.legL2);
    const handR = [-4.2, 8.8, +2.4];
    const handL = [+4.2, 8.8, +2.4];
    const elR = solveArmIK(shR, handR, RIG.armL1, RIG.armL2, [-0.9, -0.3, -0.4]);
    const elL = solveArmIK(shL, handL, RIG.armL1, RIG.armL2, [+0.9, -0.3, -0.4]);
    return {
      pelvis, waist, chest, neck, head,
      shR, shL, hipR, hipL, kneeR, kneeL, ankR, ankL,
      poseR: { footDeg: 0, mode: 'normal', grounded: true },
      poseL: { footDeg: -10, mode: 'normal', grounded: true },
      elR, handR, elL, handL,
      pelvisYaw: 0, shYaw: 0, bobY: -2.0,
      capeAnchor: [chest[0], chest[1] + 1.0, chest[2] - 1.6],
      scarfLift: 1.4,
      rollPitch: 338,
      sword: null,
    };
  }

  // Frames 1 & 2: FULL-VOLUME ROUND SOMERSAULT BALL (~16x16px, zero shrinking!)
  // Head, curved back, tucked knees, and boots form a chunky ring around the pivot
  // so 100% of the character's actual body mass is preserved while rolling roundly!
  const pivot = [0, 8.4, 0];
  const pitch = frameIdx === 1 ? 138 : 242;
  const tx = (rel) => {
    const r = rotX(rel, pitch);
    return [r[0], Math.max(2.0, r[1] + pivot[1]), r[2] + pivot[2]];
  };

  const pelvis = tx([0, -2.9, -2.5]);
  const waist  = tx([0,  0.2, -3.5]); // full arched green back!
  const chest  = tx([0, +3.1, -2.0]);
  const neck   = tx([0, +3.7, +0.4]);
  const head   = tx([0, +2.6, +2.8]); // full-size head tucked cleanly toward knees!

  const shR  = tx([-3.1, +2.7, -1.2]);
  const shL  = tx([+3.1, +2.7, -1.2]);
  const hipR = tx([-1.9, -2.8, -1.8]);
  const hipL = tx([+1.9, -2.8, -1.8]);

  const kneeR = tx([-2.3, -1.0, +3.5]); // curled knees framing the round silhouette!
  const kneeL = tx([+2.3, -1.0, +3.5]);
  const ankR  = tx([-2.0, -4.1, +0.8]); // tucked boots completing the rolling circle!
  const ankL  = tx([+2.0, -4.1, +0.8]);

  const elR   = tx([-3.9, +0.5, +1.3]);
  const elL   = tx([+3.9, +0.5, +1.3]);
  const handR = tx([-2.4, -1.3, +3.7]);
  const handL = tx([+2.4, -1.3, +3.7]);

  const capeAnchor = tx([0, +3.3, -3.4]);

  return {
    pelvis, waist, chest, neck, head,
    shR, shL, hipR, hipL,
    kneeR, kneeL, ankR, ankL,
    poseR: { footDeg: -20, mode: 'normal', grounded: false },
    poseL: { footDeg: -20, mode: 'normal', grounded: false },
    elR, handR, elL, handL,
    pelvisYaw: 0, shYaw: 0, bobY: -1.8,
    capeAnchor,
    scarfLift: 1.5,
    rollPitch: pitch,
    sword: null,
  };
}

// ============================================================================
// 4. PRIMITIVE SCENE BUILDER (base / partmap / hero)
// ============================================================================
function buildPrimitives(sk, variant = 'hero', frameIdx = 0, isIdle = false) {
  const prims = [];
  const add = (p) => prims.push(p);
  const isPM   = variant === 'partmap';
  const isHero = variant === 'hero';
  const isRolling = typeof sk.rollPitch === 'number' && sk.rollPitch > 60 && sk.rollPitch < 300;

  const rHead   = isPM ? RAMPS.pmHead   : isHero ? RAMPS.manaSkin  : RAMPS.skinBase;
  const rNeck   = isPM ? RAMPS.pmHead   : isHero ? RAMPS.manaSkin  : RAMPS.skinBase;
  const rChest  = isPM ? RAMPS.pmTorso  : isHero ? RAMPS.manaTunic : RAMPS.underTop;
  const rPelvis = isPM ? RAMPS.pmPelvis : isHero ? RAMPS.manaPants : RAMPS.underBtm;

  const rArmR    = isPM ? RAMPS.pmRight : isHero ? RAMPS.manaTunic    : RAMPS.skinBase;
  const rArmRFar = isPM ? RAMPS.pmRight : isHero ? RAMPS.manaTunicFar : RAMPS.skinBaseFar;
  const rForeR    = isPM ? RAMPS.pmRight : isHero ? RAMPS.manaSkin    : RAMPS.skinBase;
  const rForeRFar = isPM ? RAMPS.pmRight : isHero ? RAMPS.manaSkinFar : RAMPS.skinBaseFar;

  const rArmL    = isPM ? RAMPS.pmLeft  : isHero ? RAMPS.manaTunic    : RAMPS.skinBase;
  const rArmLFar = isPM ? RAMPS.pmLeft  : isHero ? RAMPS.manaTunicFar : RAMPS.skinBaseFar;
  const rForeL    = isPM ? RAMPS.pmLeft  : isHero ? RAMPS.manaSkin    : RAMPS.skinBase;
  const rForeLFar = isPM ? RAMPS.pmLeft  : isHero ? RAMPS.manaSkinFar : RAMPS.skinBaseFar;

  const rHandR   = isPM ? RAMPS.pmHandR : isHero ? RAMPS.manaSkin  : RAMPS.skinBase;
  const rHandL   = isPM ? RAMPS.pmHandL : isHero ? RAMPS.manaSkin  : RAMPS.skinBase;

  const rThighR    = isPM ? RAMPS.pmRight : isHero ? RAMPS.manaPants    : RAMPS.skinBase;
  const rThighRFar = isPM ? RAMPS.pmRight : isHero ? RAMPS.manaPantsFar : RAMPS.skinBaseFar;
  const rShinR     = isPM ? RAMPS.pmRight : isHero ? RAMPS.manaBoot     : RAMPS.skinBase;
  const rShinRFar  = isPM ? RAMPS.pmRight : isHero ? RAMPS.manaBootFar  : RAMPS.skinBaseFar;

  const rThighL    = isPM ? RAMPS.pmLeft  : isHero ? RAMPS.manaPants    : RAMPS.skinBase;
  const rThighLFar = isPM ? RAMPS.pmLeft  : isHero ? RAMPS.manaPantsFar : RAMPS.skinBaseFar;
  const rShinL     = isPM ? RAMPS.pmLeft  : isHero ? RAMPS.manaBoot     : RAMPS.skinBase;
  const rShinLFar  = isPM ? RAMPS.pmLeft  : isHero ? RAMPS.manaBootFar  : RAMPS.skinBaseFar;

  const rFootR   = isPM ? RAMPS.pmFootR : isHero ? RAMPS.manaBoot  : RAMPS.skinBase;
  const rFootL   = isPM ? RAMPS.pmFootL : isHero ? RAMPS.manaBoot  : RAMPS.skinBase;

  const mat = (heroMat) => (isHero ? heroMat : 'base');

  // --- HEAD (keep full head size during roll so body volume never shrinks!) ---
  const headRad = isHero ? [3.9, 4.05, 3.8] : [3.75, 3.95, 3.7];
  add({ kind: 'ellipsoid', c: sk.head, rad: headRad, yaw: sk.shYaw * 0.1, part: isRolling ? 'head_roll' : 'head', group: 'head', ramp: rHead, mat: mat('skin') });
  add({ kind: 'capsule', a: [sk.chest[0], sk.chest[1] + 0.8, sk.chest[2]], b: sk.neck, ra: 1.25, rb: 1.15, part: 'neck', group: 'torso', ramp: rNeck, mat: mat('skin') });

  // --- TORSO (sturdy classic RPG trapezoid — shared across hero / base / partmap!) ---
  add({ kind: 'ellipsoid', c: [sk.chest[0], sk.chest[1] + 0.15, sk.chest[2]], rad: isHero ? [3.15, 2.45, 2.15] : [2.85, 2.3, 1.95], yaw: sk.shYaw, part: 'torso', group: 'torso', ramp: rChest, mat: mat('tunic') });
  add({ kind: 'capsule', a: [sk.waist[0], sk.waist[1] - 0.5, sk.waist[2]], b: sk.chest, ra: isHero ? 2.45 : 2.2, rb: isHero ? 2.6 : 2.35, part: 'torso', group: 'torso', ramp: rChest, mat: mat('tunic') });
  add({ kind: 'ellipsoid', c: [sk.pelvis[0], sk.pelvis[1] + 0.1, sk.pelvis[2]], rad: isHero ? [2.85, 1.85, 2.05] : [2.6, 1.65, 1.85], yaw: sk.pelvisYaw, part: 'pelvis', group: 'torso', ramp: isHero ? RAMPS.manaTunic : rPelvis, mat: mat('tunic') });

  if (!isPM && !isHero) {
    const shortEndR = vAdd(sk.hipR, vMul(vSub(sk.kneeR, sk.hipR), 0.32));
    const shortEndL = vAdd(sk.hipL, vMul(vSub(sk.kneeL, sk.hipL), 0.32));
    add({ kind: 'capsule', a: sk.hipR, b: shortEndR, ra: 1.48, rb: 1.38, part: 'shortsR', group: 'legR', ramp: RAMPS.underBtm, mat: 'base' });
    add({ kind: 'capsule', a: sk.hipL, b: shortEndL, ra: 1.48, rb: 1.38, part: 'shortsL', group: 'legL', ramp: RAMPS.underBtm, mat: 'base' });
  }

  if (isHero && !isRolling) {
    add({ kind: 'ellipsoid', c: [sk.chest[0], sk.chest[1] + 1.6, sk.chest[2] + 0.25], rad: [3.1, 1.05, 2.25], yaw: sk.shYaw * 0.5, part: 'collar', group: 'torso', ramp: RAMPS.manaCream, mat: 'cream' });
    add({ kind: 'ellipsoid', c: [sk.waist[0], sk.waist[1] - 0.65, sk.waist[2]], rad: [2.75, 0.72, 2.1], yaw: sk.pelvisYaw * 0.5, part: 'belt', group: 'torso', ramp: RAMPS.manaBoot, mat: 'boot' });
    const bucklePos = vAdd([sk.waist[0], sk.waist[1] - 0.65, sk.waist[2]], rotY([0, 0, 2.12], sk.pelvisYaw * 0.5));
    add({ kind: 'sphere', c: bucklePos, r: 0.72, part: 'buckle', group: 'torso', ramp: RAMPS.manaGold, mat: 'gold' });
  }

  // --- ARMS ---
  const addArm = (sh, el, hand, partPrefix, group, rUp, rUpFar, rFo, rFoFar, rHand) => {
    const shR = isHero ? 1.35 : 1.15;
    add({ kind: 'sphere', c: sh, r: shR, part: partPrefix + '_sh', group, ramp: rUp, farRamp: rUpFar, checkFar: true, mat: mat('tunic') });
    add({ kind: 'capsule', a: sh, b: el, ra: isHero ? 1.2 : 1.05, rb: isHero ? 1.0 : 0.90, part: partPrefix + '_ua', group, ramp: rUp, farRamp: rUpFar, checkFar: true, mat: mat('tunic') });
    add({ kind: 'capsule', a: el, b: hand, ra: 0.92, rb: 0.80, part: partPrefix + '_fa', group, ramp: rFo, farRamp: rFoFar, checkFar: true, mat: mat('skin') });
    add({ kind: 'sphere', c: hand, r: 0.96, part: partPrefix + '_hand', group, ramp: rHand, farRamp: rFoFar, checkFar: true, mat: mat('skin') });
  };
  addArm(sk.shR, sk.elR, sk.handR, 'armR', 'armR', rArmR, rArmRFar, rForeR, rForeRFar, rHandR);
  addArm(sk.shL, sk.elL, sk.handL, 'armL', 'armL', rArmL, rArmLFar, rForeL, rForeLFar, rHandL);

  // --- LEGS & BOOTS ---
  const addLeg = (hip, knee, ank, pose, partPrefix, group, rTh, rThFar, rSh, rShFar, rFt) => {
    add({ kind: 'capsule', a: hip, b: knee, ra: 1.32, rb: 1.12, part: partPrefix + '_th', group, ramp: rTh, farRamp: rThFar, checkFar: true, mat: mat('pants') });
    add({ kind: 'sphere', c: knee, r: isHero ? 1.12 : 1.05, part: partPrefix + '_kn', group, ramp: isHero ? RAMPS.manaBoot : rTh, farRamp: isHero ? RAMPS.manaBootFar : rThFar, checkFar: true, mat: mat('boot') });
    add({ kind: 'capsule', a: knee, b: ank, ra: isHero ? 1.14 : 1.05, rb: isHero ? 0.96 : 0.88, part: partPrefix + '_sh', group, ramp: rSh, farRamp: rShFar, checkFar: true, mat: mat('boot') });

    const footR = isHero ? 0.88 : 0.84;
    if (pose.mode === 'toeoff') {
      const heel = [ank[0], Math.max(1.55, ank[1] - 0.45), ank[2] - 0.55];
      const ball = [ank[0], 1.50, pose.ballZ];
      const toe  = [ank[0], 1.48, pose.ballZ + 1.25];
      add({ kind: 'capsule', a: ank, b: heel, ra: 0.88, rb: footR, part: partPrefix + '_ft', group, ramp: rFt, farRamp: rShFar, checkFar: true, mat: mat('boot') });
      add({ kind: 'capsule', a: heel, b: ball, ra: footR, rb: footR * 0.94, part: partPrefix + '_ft', group, ramp: rFt, farRamp: rShFar, checkFar: true, mat: mat('boot') });
      add({ kind: 'capsule', a: ball, b: toe, ra: footR * 0.9, rb: 0.72, part: partPrefix + '_ft', group, ramp: rFt, farRamp: rShFar, checkFar: true, mat: mat('boot') });
    } else {
      const rad = ((pose.footDeg || 0) * Math.PI) / 180;
      const c = Math.cos(rad), s = Math.sin(rad);
      const heel = [ank[0], ank[1] - 0.45 * c - 0.5 * s, ank[2] - 0.5 * c + 0.45 * s];
      const toe  = [ank[0], ank[1] - 0.45 * c + 1.75 * s, ank[2] + 1.75 * c + 0.45 * s];
      if (pose.grounded) {
        heel[1] = Math.max(1.78, heel[1]);
        toe[1]  = Math.max(1.78, toe[1]);
      }
      add({ kind: 'capsule', a: ank, b: heel, ra: 0.88, rb: footR, part: partPrefix + '_ft', group, ramp: rFt, farRamp: rShFar, checkFar: true, mat: mat('boot') });
      add({ kind: 'capsule', a: heel, b: toe, ra: footR, rb: 0.72, part: partPrefix + '_ft', group, ramp: rFt, farRamp: rShFar, checkFar: true, mat: mat('boot') });
    }
  };
  addLeg(sk.hipR, sk.kneeR, sk.ankR, sk.poseR, 'legR', 'legR', rThighR, rThighRFar, rShinR, rShinRFar, rFootR);
  addLeg(sk.hipL, sk.kneeL, sk.ankL, sk.poseL, 'legL', 'legL', rThighL, rThighLFar, rShinL, rShinLFar, rFootL);

  // --- SECRET OF MANA ADVENTURER HAIR, BANDANA & SHORT CAPELET ---
  if (isHero) {
    const hy = sk.shYaw * 0.1;
    const hC = sk.head;
    if (isRolling) {
      // Full-size hair & bandana wrapped cleanly around rolling head (zero volume shrink!)
      add({ kind: 'sphere', c: hC, r: 4.15, part: 'hair', group: 'head', ramp: RAMPS.manaHair, mat: 'hair' });
      add({ kind: 'ellipsoid', c: [hC[0], hC[1] + 0.4, hC[2]], rad: [4.4, 1.0, 4.4], yaw: 0, part: 'bandana', group: 'head', ramp: RAMPS.manaRed, mat: 'bandana' });
      const scTip = [sk.capeAnchor[0], sk.capeAnchor[1] + 1.0, sk.capeAnchor[2] - 3.2];
      add({ kind: 'capsule', a: sk.capeAnchor, b: scTip, ra: 1.2, rb: 0.75, part: 'scarf', group: 'cape', ramp: RAMPS.manaRed, mat: 'bandana' });
    } else {
      add({ kind: 'ellipsoid', c: [hC[0], hC[1] + 1.95, hC[2] - 0.6], rad: [4.3, 3.55, 4.25], yaw: hy, part: 'hair', group: 'head', ramp: RAMPS.manaHair, mat: 'hair' });
      add({ kind: 'ellipsoid', c: [hC[0] + 0.2, hC[1] + 3.6, hC[2] - 0.4], rad: [3.2, 1.85, 3.4], yaw: hy, part: 'hair', group: 'head', ramp: RAMPS.manaHair, mat: 'hair' });
      add({ kind: 'capsule', a: [hC[0], hC[1] + 2.95, hC[2] - 1.2], b: [hC[0], hC[1] + 3.5, hC[2] - 4.3], ra: 1.85, rb: 0.95, part: 'hair', group: 'head', ramp: RAMPS.manaHair, mat: 'hair' });
      add({ kind: 'ellipsoid', c: [hC[0], hC[1] - 0.25, hC[2] - 2.3], rad: [3.85, 2.75, 2.45], yaw: hy, part: 'hair', group: 'head', ramp: RAMPS.manaHair, mat: 'hair' });
      add({ kind: 'sphere', c: vAdd(hC, rotY([-3.65, -0.1, +0.05], hy)), r: 1.48, part: 'hair', group: 'head', ramp: RAMPS.manaHair, mat: 'hair' });
      add({ kind: 'sphere', c: vAdd(hC, rotY([+3.65, -0.1, +0.05], hy)), r: 1.48, part: 'hair', group: 'head', ramp: RAMPS.manaHair, mat: 'hair' });
      add({ kind: 'sphere', c: vAdd(hC, rotY([-0.2, +1.55, +3.65], hy)), r: 0.95, part: 'hair', group: 'head', ramp: RAMPS.manaHair, mat: 'hair' });

      // Signature bandana positioned cleanly on the brow so the face & eyes stay wide open under 18° pitch!
      add({ kind: 'ellipsoid', c: [hC[0], hC[1] + 2.25, hC[2] + 0.0], rad: [4.58, 0.98, 4.52], yaw: hy, part: 'bandana', group: 'head', ramp: RAMPS.manaRed, mat: 'bandana' });
      const tailWave = isIdle ? 0 : Math.sin((frameIdx / 8) * Math.PI * 2) * 0.45;
      const sl = sk.scarfLift || 0;
      const knot = vAdd(hC, rotY([0, +1.55, -4.35], hy));
      const tailTip = vAdd(hC, rotY([+0.8 + tailWave, +0.05 + sk.bobY * 0.2 + sl * 0.5, -5.95], hy));
      add({ kind: 'sphere', c: knot, r: 1.0, part: 'bandana', group: 'head', ramp: RAMPS.manaRed, mat: 'bandana' });
      add({ kind: 'capsule', a: knot, b: tailTip, ra: 0.82, rb: 0.56, part: 'bandana', group: 'head', ramp: RAMPS.manaRed, mat: 'bandana' });

      const scTip = [sk.capeAnchor[0] - 0.3 - tailWave * 0.5, sk.capeAnchor[1] - 3.4 + sk.bobY * 0.2 + sl, sk.capeAnchor[2] - 2.1 - Math.abs(sl) * 0.4];
      add({ kind: 'capsule', a: sk.capeAnchor, b: scTip, ra: 1.25, rb: 0.85, part: 'scarf', group: 'cape', ramp: RAMPS.manaRed, mat: 'bandana' });
    }
  }

  // --- MANA BROADSWORD ---
  if (sk.sword) {
    const d = sk.sword.dir;
    const pommel = vSub(sk.sword.hand, vMul(d, 1.8));
    const guardC = vAdd(sk.sword.hand, vMul(d, 1.5));
    const bladeTip = vAdd(guardC, vMul(d, sk.sword.len));
    const side = vNorm([d[2], 0, -d[0]]);
    const gA = vAdd(guardC, vMul(side, 2.2));
    const gB = vSub(guardC, vMul(side, 2.2));

    add({ kind: 'capsule', a: pommel, b: guardC, ra: 0.65, rb: 0.72, part: 'hilt', group: 'weapon', ramp: isPM ? RAMPS.pmHandR : RAMPS.manaBoot, mat: mat('boot') });
    add({ kind: 'sphere', c: pommel, r: 0.82, part: 'pommel', group: 'weapon', ramp: isPM ? RAMPS.pmHandR : RAMPS.manaGold, mat: mat('gold') });
    add({ kind: 'capsule', a: gA, b: gB, ra: 0.72, rb: 0.72, part: 'guard', group: 'weapon', ramp: isPM ? RAMPS.pmHandR : RAMPS.manaGold, mat: mat('gold') });
    add({ kind: 'capsule', a: guardC, b: bladeTip, ra: 1.18, rb: 0.45, part: 'blade', group: 'weapon', ramp: isPM ? RAMPS.pmHead : RAMPS.manaSteel, mat: mat('steel') });
  }

  return prims;
}

// ============================================================================
// 5. ANALYTICAL ORTHOGRAPHIC RASTERIZER + SELECTIVE COLORED OUTLINING
// ============================================================================
function worldToCam(p, yawDeg) {
  const r = rotY(p, yawDeg);
  return [
    r[0],
    r[1] * COS_E - r[2] * SIN_E,
    r[2] * COS_E + r[1] * SIN_E,
  ];
}

function camDirToWorld(d, yawDeg) {
  const y1 = d[1] * COS_E + d[2] * SIN_E;
  const z1 = -d[1] * SIN_E + d[2] * COS_E;
  return rotY([d[0], y1, z1], -yawDeg);
}

function intersectSphere(O, D, C, r) {
  const oc = vSub(O, C);
  const b = vDot(oc, D);
  const c = vDot(oc, oc) - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  const hit = vAdd(O, vMul(D, t));
  return { t, hit, n: vNorm(vSub(hit, C)) };
}

function intersectEllipsoid(O, D, C, rad, yawDeg = 0) {
  let oc = vSub(O, C);
  let dl = D;
  if (yawDeg) {
    oc = rotY(oc, -yawDeg);
    dl = rotY(dl, -yawDeg);
  }
  const ox = oc[0] / rad[0], oy = oc[1] / rad[1], oz = oc[2] / rad[2];
  const dx = dl[0] / rad[0], dy = dl[1] / rad[1], dz = dl[2] / rad[2];
  const a = dx * dx + dy * dy + dz * dz;
  const b = ox * dx + oy * dy + oz * dz;
  const c = ox * ox + oy * oy + oz * oz - 1;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  const hx = ox + dx * t, hy = oy + dy * t, hz = oz + dz * t;
  let n = vNorm([hx / rad[0], hy / rad[1], hz / rad[2]]);
  if (yawDeg) n = rotY(n, yawDeg);
  return { t, hit: vAdd(O, vMul(D, t)), n };
}

function intersectCapsule(O, D, A, B, ra, rb) {
  let best = null;
  const check = (res) => { if (res && (!best || res.t < best.t)) best = res; };
  check(intersectSphere(O, D, A, ra));
  check(intersectSphere(O, D, B, rb));
  const ba = vSub(B, A);
  const len = vLen(ba);
  if (len > 1e-4) {
    const axis = vMul(ba, 1 / len);
    const oa = vSub(O, A);
    const dDotA = vDot(D, axis);
    const oaDotA = vDot(oa, axis);
    const dPerp = vSub(D, vMul(axis, dDotA));
    const oaPerp = vSub(oa, vMul(axis, oaDotA));
    const dr = (rb - ra) / len;
    const r0 = ra + oaDotA * dr;
    const rSlope = dDotA * dr;
    const a = vDot(dPerp, dPerp) - rSlope * rSlope;
    const b = vDot(oaPerp, dPerp) - r0 * rSlope;
    const c = vDot(oaPerp, oaPerp) - r0 * r0;
    const disc = b * b - a * c;
    if (disc >= 0 && Math.abs(a) > 1e-6) {
      const t = (-b - Math.sqrt(disc)) / a;
      const s = oaDotA + t * dDotA;
      if (s >= 0 && s <= len) {
        const hit = vAdd(O, vMul(D, t));
        const proj = vAdd(A, vMul(axis, s));
        const n = vNorm(vSub(vNorm(vSub(hit, proj)), vMul(axis, dr)));
        check({ t, hit, n });
      }
    }
  }
  return best;
}

function renderSprite(
  sk,
  yawDeg,
  variant = 'hero',
  frameIdx = 0,
  isIdle = false,
  cellSize = CFG.cellSize,
  anchorX = CFG.anchorX,
  groundY = CFG.groundY,
) {
  const W = cellSize, H = cellSize;
  const prims = buildPrimitives(sk, variant, frameIdx, isIdle);
  const isHero = variant === 'hero';

  const lightCam = vNorm([-0.34, +0.76, +0.55]);
  const lightWorld = camDirToWorld(lightCam, yawDeg);
  const rayDir = vNorm(camDirToWorld([0, 0, -1], yawDeg));
  const torsoCamZ = worldToCam(sk.chest, yawDeg)[2];

  const hitZ = new Float32Array(W * H).fill(-1e9);
  const hitGroup = new Array(W * H).fill(null);
  const hitMat = new Array(W * H).fill(null);
  const outImg = makeCanvas(W, H);

  for (let sy = 0; sy < H; sy++) {
    const cy = groundY - sy;
    for (let sx = 0; sx < W; sx++) {
      const cx = sx - anchorX;
      const O = camDirToWorld([cx, cy, +50], yawDeg);

      let best = null, bestP = null;
      for (let i = 0; i < prims.length; i++) {
        const pr = prims[i];
        let res = null;
        if (pr.kind === 'sphere') res = intersectSphere(O, rayDir, pr.c, pr.r);
        else if (pr.kind === 'ellipsoid') res = intersectEllipsoid(O, rayDir, pr.c, pr.rad, pr.yaw || 0);
        else if (pr.kind === 'capsule') res = intersectCapsule(O, rayDir, pr.a, pr.b, pr.ra, pr.rb);
        if (res && (!best || res.t < best.t)) {
          best = res;
          bestP = pr;
        }
      }

      if (!best) continue;
      const idx = sy * W + sx;
      const cz = 50 - best.t;
      hitZ[idx] = cz;
      hitGroup[idx] = bestP.group;
      hitMat[idx] = bestP.mat || 'base';

      let ramp = bestP.ramp;
      if (bestP.checkFar && bestP.farRamp && cz < torsoCamZ - 0.35) {
        ramp = bestP.farRamp;
      }

      const ndl = vDot(best.n, lightWorld);
      let shadeIdx;
      if (ndl > 0.56) shadeIdx = 3;
      else if (ndl > 0.12) shadeIdx = 2;
      else if (ndl > -0.32) shadeIdx = 1;
      else shadeIdx = 0;

      let col = ramp[shadeIdx];
      setPx(outImg, sx, sy, col);
    }
  }

  // Pass 1.5: Pixel-Locked RPG Eyes (generic for ALL characters: hero / base / partmap!)
  // Projects exact 3D eye centers into integer pixel space so eyes NEVER squash, blink, or vanish
  // from sub-pixel raycast aliasing during front/diagonal walks!
  const isRollingHead = typeof sk.rollPitch === 'number' && sk.rollPitch > 60 && sk.rollPitch < 300;
  if (!isRollingHead) {
    const headYaw = sk.shYaw * 0.08;
    const headCam = worldToCam(sk.head, yawDeg);
    const faceBaseY = Math.round(groundY - headCam[1]);
    const eyeOffsets = [
      { local: [-1.72, -0.62, 3.65], normal: vNorm([-0.30, 0, 0.95]) },
      { local: [+1.72, -0.62, 3.65], normal: vNorm([+0.30, 0, 0.95]) },
    ];
    const camViewWorld = vNorm(camDirToWorld([0, 0, +1], yawDeg));
    const headCenterSX = Math.round(anchorX + headCam[0]);

    // Ensure symmetric horizontal spacing when facing straight South (yawDeg === 0)
    if (yawDeg === 0) {
      const eyeY = faceBaseY + 1;
      for (const dx of [-2, +2]) {
        const ex = headCenterSX + dx;
        for (let dy = 0; dy < 2; dy++) {
          const py = eyeY + dy;
          if (ex >= 0 && ex < W && py >= 0 && py < H && hitGroup[py * W + ex] === 'head') {
            setPx(outImg, ex, py, RAMPS.eyeDark);
          }
        }
      }
    } else {
      for (const eo of eyeOffsets) {
        const nWorld = rotY(eo.normal, headYaw);
        const facing = vDot(nWorld, camViewWorld);
        if (facing < 0.34) continue;
        const posW = vAdd(sk.head, rotY(eo.local, headYaw));
        const posC = worldToCam(posW, yawDeg);
        const ex = Math.round(anchorX + posC[0]);
        const ey = faceBaseY + 1;
        for (let dy = 0; dy < 2; dy++) {
          const py = ey + dy;
          if (ex < 0 || ex >= W || py < 0 || py >= H) continue;
          const idx = py * W + ex;
          // Only stamp on head surface (foreground arms/weapons naturally occlude!)
          if (hitGroup[idx] === 'head' && posC[2] >= hitZ[idx] - 1.4) {
            setPx(outImg, ex, py, RAMPS.eyeDark);
          }
        }
      }
    }
  }

  // Interior depth-break shadow
  const interiorEdge = [];
  const dirs4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (!hitGroup[i]) continue;
      const g = hitGroup[i];
      const z = hitZ[i];
      for (const [dx, dy] of dirs4) {
        const ni = (y + dy) * W + (x + dx);
        if (hitGroup[ni] && hitGroup[ni] !== g && (hitZ[ni] - z) > 1.25) {
          interiorEdge.push(i);
          break;
        }
      }
    }
  }
  for (const i of interiorEdge) {
    const p = i * 4;
    outImg.px[p]     = Math.max(20, Math.round(outImg.px[p] * 0.68));
    outImg.px[p + 1] = Math.max(18, Math.round(outImg.px[p + 1] * 0.66));
    outImg.px[p + 2] = Math.max(28, Math.round(outImg.px[p + 2] * 0.78));
  }

  // Selective colored 1px outline
  const outlinePts = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (outImg.px[(y * W + x) * 4 + 3] > 0) continue;
      let neighborMat = null;
      let bestZ = -1e9;
      for (const [dx, dy] of dirs4) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        const ni = ny * W + nx;
        if (outImg.px[ni * 4 + 3] > 0 && hitZ[ni] > bestZ) {
          bestZ = hitZ[ni];
          neighborMat = hitMat[ni] || 'base';
        }
      }
      if (neighborMat) {
        const outCol = isHero
          ? (SELECTIVE_OUTLINE[neighborMat] || RAMPS.outlineBase)
          : RAMPS.outlineBase;
        outlinePts.push([x, y, outCol]);
      }
    }
  }
  for (const [x, y, col] of outlinePts) setPx(outImg, x, y, col);

  return outImg;
}

function measureBBox(img) {
  let minX = 999, maxX = -1, minY = 999, maxY = -1;
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (img.px[(y * img.w + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, maxX, minY, maxY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function generateSheetSet(actionName, skeletons, cellSize, anchorX, groundY, isIdleFlag = false) {
  const frames = skeletons.length;
  const variants = ['hero', 'base', 'partmap'];
  const heroCells = Array.from({ length: 8 }, () => []);
  const baseCells = Array.from({ length: 8 }, () => []);

  for (const variant of variants) {
    const sheet = makeCanvas(cellSize * 8, cellSize * frames);
    for (let d = 0; d < 8; d++) {
      const dir = DIRS[d];
      for (let f = 0; f < frames; f++) {
        const sp = renderSprite(skeletons[f], dir.yawDeg, variant, f, isIdleFlag, cellSize, anchorX, groundY);
        composite(sheet, sp, d * cellSize, f * cellSize);
        if (variant === 'hero') heroCells[d].push(sp);
        if (variant === 'base') baseCells[d].push(sp);
      }
    }
    const filename = `${variant}-${actionName}-8way.png`;
    fs.writeFileSync(path.join(OUT_DIR, filename), encodePng(sheet));
  }
  return { heroCells, baseCells };
}

function saveInspectGrid(cellsByDir, cellSize, groundY, scale, outName) {
  const frames = cellsByDir[0].length;
  const img = makeCanvas(cellSize * scale * 8, cellSize * scale * frames);
  fillRect(img, 0, 0, img.w, img.h, [130, 198, 108]);
  for (let d = 0; d < 8; d++) {
    for (let f = 0; f < frames; f++) {
      const ox = d * cellSize * scale;
      const oy = f * cellSize * scale;
      fillRect(img, ox, oy + (groundY + 1) * scale, cellSize * scale, 1, [48, 118, 62]);
      composite(img, scaleNN(cellsByDir[d][f], scale), ox, oy);
    }
  }
  fs.writeFileSync(path.join(WORK_DIR, outName), encodePng(img));
}

function main() {
  const S = CFG.cellSize;
  const AS = 48;
  const ATK_ANCHOR_X = 24;
  const ATK_GROUND_Y = 36;

  const skIdle      = [buildSkeleton('idle', 0)];
  const skWalk      = Array.from({ length: 8 }, (_, f) => buildSkeleton('walk', f));
  const skRun       = Array.from({ length: 8 }, (_, f) => buildSkeleton('run', f));
  const skAtk       = Array.from({ length: 4 }, (_, f) => buildAttackSkeleton(f));
  const skThrust    = Array.from({ length: 4 }, (_, f) => buildThrustSkeleton(f));
  const skAirAtk    = Array.from({ length: 4 }, (_, f) => buildAirAttackSkeleton(f));
  const skJump      = Array.from({ length: 3 }, (_, f) => buildJumpSkeleton(f));
  const skCarryIdle = [buildSkeleton('carry-idle', 0)];
  const skCarryWalk = Array.from({ length: 8 }, (_, f) => buildSkeleton('carry-walk', f));
  const skThrow     = Array.from({ length: 4 }, (_, f) => buildThrowSkeleton(f));
  const skRoll      = Array.from({ length: 4 }, (_, f) => buildRollSkeleton(f));

  console.log('Generating Adventure 2 8-way hero sheets (hero / base / partmap)...');
  const { heroCells: heroIdle }                       = generateSheetSet('idle',       skIdle,      S, CFG.anchorX, CFG.groundY, true);
  const { heroCells: heroWalk, baseCells: baseWalk }  = generateSheetSet('walk',       skWalk,      S, CFG.anchorX, CFG.groundY, false);
  const { heroCells: heroRun,  baseCells: baseRun }   = generateSheetSet('run',        skRun,       S, CFG.anchorX, CFG.groundY, false);
  const { heroCells: heroAtk }                        = generateSheetSet('attack',     skAtk,       AS, ATK_ANCHOR_X, ATK_GROUND_Y, false);
  const { heroCells: heroThrust, baseCells: baseThrust } = generateSheetSet('thrust',  skThrust,    AS, ATK_ANCHOR_X, ATK_GROUND_Y, false);
  const { heroCells: heroAirAtk }                     = generateSheetSet('air-attack', skAirAtk,    AS, ATK_ANCHOR_X, ATK_GROUND_Y, false);
  const { heroCells: heroJump }                       = generateSheetSet('jump',       skJump,      S, CFG.anchorX, CFG.groundY, false);
  const { heroCells: heroCarryIdle }                  = generateSheetSet('carry-idle', skCarryIdle, S, CFG.anchorX, CFG.groundY, true);
  const { heroCells: heroCarryWalk }                  = generateSheetSet('carry-walk', skCarryWalk, S, CFG.anchorX, CFG.groundY, false);
  const { heroCells: heroThrow }                      = generateSheetSet('throw',      skThrow,     S, CFG.anchorX, CFG.groundY, false);
  const { heroCells: heroRoll, baseCells: baseRoll }  = generateSheetSet('roll',       skRoll,      S, CFG.anchorX, CFG.groundY, false);
  void heroAtk;

  // Inspection sheets for walk, run, roll (hero & base mannequin!) & new Adventure 2 moves!
  saveInspectGrid(heroIdle,      S, CFG.groundY, 4, 'inspect-hero-idle-4x.png');
  saveInspectGrid(heroWalk,      S, CFG.groundY, 4, 'inspect-hero-walk-all-4x.png');
  saveInspectGrid(heroRun,       S, CFG.groundY, 4, 'inspect-hero-run-all-4x.png');
  saveInspectGrid(baseWalk,      S, CFG.groundY, 4, 'inspect-base-walk-all-4x.png');
  saveInspectGrid(baseRun,       S, CFG.groundY, 4, 'inspect-base-run-all-4x.png');
  saveInspectGrid(heroJump,      S, CFG.groundY, 4, 'inspect-hero-jump-4x.png');
  saveInspectGrid(heroThrust,    AS, ATK_GROUND_Y, 3, 'inspect-hero-thrust-3x.png');
  saveInspectGrid(baseThrust,    AS, ATK_GROUND_Y, 3, 'inspect-base-thrust-3x.png');
  saveInspectGrid(heroAirAtk,    AS, ATK_GROUND_Y, 3, 'inspect-hero-air-attack-3x.png');
  saveInspectGrid(heroCarryIdle, S, CFG.groundY, 4, 'inspect-hero-carry-idle-4x.png');
  saveInspectGrid(heroCarryWalk, S, CFG.groundY, 3, 'inspect-hero-carry-walk-3x.png');
  saveInspectGrid(heroThrow,     S, CFG.groundY, 4, 'inspect-hero-throw-4x.png');
  saveInspectGrid(heroRoll,      S, CFG.groundY, 4, 'inspect-hero-roll-4x.png');
  saveInspectGrid(baseRoll,      S, CFG.groundY, 4, 'inspect-base-roll-4x.png');

  console.log('BBox checks:');
  console.log('  Idle S:', measureBBox(heroIdle[0][0]));
  console.log('  Run E f0/f3:', measureBBox(heroRun[6][0]), measureBBox(heroRun[6][3]));
  console.log('  Run S f0/f3:', measureBBox(heroRun[0][0]), measureBBox(heroRun[0][3]));
  console.log('  Jump S f0/f1/f2:', measureBBox(heroJump[0][0]), measureBBox(heroJump[0][1]), measureBBox(heroJump[0][2]));
  console.log('  CarryIdle S/E:', measureBBox(heroCarryIdle[0][0]), measureBBox(heroCarryIdle[6][0]));
  console.log('  Throw E f0/f2:', measureBBox(heroThrow[6][0]), measureBBox(heroThrow[6][2]));
  console.log('  Roll E f1/f2:', measureBBox(heroRoll[6][1]), measureBBox(heroRoll[6][2]));
  console.log('  Thrust E f0/f1/f2:', measureBBox(heroThrust[6][0]), measureBBox(heroThrust[6][1]), measureBBox(heroThrust[6][2]));
  console.log('  AirAtk E f0/f1/f2:', measureBBox(heroAirAtk[6][0]), measureBBox(heroAirAtk[6][1]), measureBBox(heroAirAtk[6][2]));
  console.log('Done! Generated 33 8-way sprite sheets in:', OUT_DIR);
}

main();
