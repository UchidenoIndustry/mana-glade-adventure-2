import {
  TERRACE_HEIGHT_PX,
  type BombBushState,
  type BounceShroomState,
  type BridgeState,
  type ChestState,
  type CircleCollider,
  type CrackedRockState,
  type CrystalSwitchState,
  type CuttablePlacement,
  type EnemySpawn,
  type FloorSwitchState,
  type PropPlacement,
  type RampDef,
  type RectArea,
  type SealItem,
  type ShardItem,
  type StepStoneDef,
  type TerraceDef,
  type ThrowableSpawn,
} from './types';

export const WORLD_SIZE = 40; // -20 .. +20
export const PLAYABLE_BOUNDS = {
  minX: -17.4,
  maxX: 17.4,
  minZ: -17.6,
  maxZ: 16.4,
};

export const PLAYER_SPAWN = { x: 0, z: 5.5 };

export const TERRACES: readonly TerraceDef[] = [
  { id: 'sanctuary', minX: -8.5,  maxX: 8.5,   minZ: -18.2, maxZ: -10.0 },
  { id: 'west',      minX: -17.5, maxX: -10.2, minZ: -8.8,  maxZ: -1.2  },
  { id: 'east',      minX: 10.2,  maxX: 17.5,  minZ: -8.8,  maxZ: -1.2  },
];

export const WATER_AREAS: readonly RectArea[] = [
  { minX: -10.2, maxX: 10.2, minZ: -10.0, maxZ: -6.4 }, // Northern Sanctuary Moat
  { minX: -10.2, maxX: -6.6, minZ: -6.4,  maxZ: 14.2 }, // West Creek
  { minX: 6.6,   maxX: 10.2, minZ: -6.4,  maxZ: 3.6  }, // East Creek
];

export const STEP_STONES: readonly StepStoneDef[] = [
  { x: -8.4, z: 8.2,  r: 1.18 }, // West Creek south jump crossing
  { x: -8.4, z: 2.0,  r: 1.18 }, // West Creek mid crossing
  { x: -8.4, z: -3.8, r: 1.18 }, // West Terrace return jump stone
  { x: -8.4, z: 12.5, r: 1.25 }, // South treasure stone island!
  { x: 8.4,  z: 2.0,  r: 1.18 }, // East Creek crossing
  { x: 8.4,  z: -3.2, r: 0.95 }, // Crystal switch islet
];

export const RAMPS: readonly RampDef[] = [
  // East Stone Stairs (always walkable: Z=+1.0 at y=0 -> Z=-1.2 at y=24)
  {
    id: 'east-stairs',
    minX: 12.6,
    maxX: 15.0,
    minZ: -1.4,
    maxZ: 1.0,
    axis: 'z',
    lowCoord: 1.0,
    highCoord: -1.2,
    lowY: 0,
    highY: TERRACE_HEIGHT_PX,
  },
  // Sanctuary Seal Bridge (opens when 3 Seals collected or in Free Mode!)
  {
    id: 'sanctuary-bridge',
    minX: -1.8,
    maxX: 1.8,
    minZ: -10.2,
    maxZ: -6.2,
    axis: 'z',
    lowCoord: -6.2,
    highCoord: -10.2,
    lowY: 0,
    highY: TERRACE_HEIGHT_PX,
    requiresBridge: 'sanctuary',
  },
  // East Magic Bridge (opens when Crystal Switch on islet is struck!)
  {
    id: 'east-bridge',
    minX: 6.4,
    maxX: 10.4,
    minZ: -5.8,
    maxZ: -4.2,
    axis: 'x',
    lowCoord: 6.4,
    highCoord: 10.4,
    lowY: 0,
    highY: TERRACE_HEIGHT_PX,
    requiresBridge: 'east',
  },
];

// Solid ancient stone walls encircling the Southeast Bomb Alcove (opening at X=11.0 sealed by Cracked Rocks!)
export const SE_ALCOVE_WALLS: readonly RectArea[] = [
  { minX: 10.8, maxX: 17.6, minZ: 8.8,  maxZ: 9.8  }, // North wall
  { minX: 10.8, maxX: 17.6, minZ: 15.0, maxZ: 16.0 }, // South wall
  { minX: 16.5, maxX: 17.6, minZ: 9.0,  maxZ: 15.8 }, // East wall
  { minX: 10.7, maxX: 11.4, minZ: 9.2,  maxZ: 10.5 }, // West top jamb
  { minX: 10.7, maxX: 11.4, minZ: 14.3, maxZ: 15.5 }, // West bottom jamb
];

export interface TerrainInfo {
  groundY: number; // height in logical px (0..24)
  isWater: boolean;
  onTerrace: boolean;
  onRamp: boolean;
  onStepStone: boolean;
}

function inRect(x: number, z: number, r: RectArea): boolean {
  return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
}

export function getTerrainInfo(x: number, z: number, bridges: BridgeState): TerrainInfo {
  // 1. Check active ramps / stairs / magic bridges first (they override water & cliff seam!)
  for (const ramp of RAMPS) {
    if (ramp.requiresBridge === 'sanctuary' && !bridges.sanctuaryOpen) continue;
    if (ramp.requiresBridge === 'east' && !bridges.eastOpen) continue;
    if (inRect(x, z, ramp)) {
      const coord = ramp.axis === 'z' ? z : x;
      const t = Math.max(0, Math.min(1, (coord - ramp.lowCoord) / (ramp.highCoord - ramp.lowCoord)));
      return {
        groundY: ramp.lowY + t * (ramp.highY - ramp.lowY),
        isWater: false,
        onTerrace: t > 0.85,
        onRamp: true,
        onStepStone: false,
      };
    }
  }

  // 2. Check elevated terraces
  for (const t of TERRACES) {
    if (inRect(x, z, t)) {
      return {
        groundY: TERRACE_HEIGHT_PX,
        isWater: false,
        onTerrace: true,
        onRamp: false,
        onStepStone: false,
      };
    }
  }

  // 3. Check river stepping stones (safe dry ground over water!)
  for (const st of STEP_STONES) {
    if (Math.hypot(x - st.x, z - st.z) <= st.r) {
      return {
        groundY: 1,
        isWater: false,
        onTerrace: false,
        onRamp: false,
        onStepStone: true,
      };
    }
  }

  // 4. Check water channels
  for (const w of WATER_AREAS) {
    if (inRect(x, z, w)) {
      return {
        groundY: -2,
        isWater: true,
        onTerrace: false,
        onRamp: false,
        onStepStone: false,
      };
    }
  }

  return {
    groundY: 0,
    isWater: false,
    onTerrace: false,
    onRamp: false,
    onStepStone: false,
  };
}

export interface WorldMapData {
  props: PropPlacement[];
  colliders: CircleCollider[];
  cuttables: CuttablePlacement[];
  throwableSpawns: ThrowableSpawn[];
  bombBushes: () => BombBushState[];
  bounceShrooms: () => BounceShroomState[];
  floorSwitches: () => FloorSwitchState[];
  crystalSwitches: () => CrystalSwitchState[];
  crackedRocks: () => CrackedRockState[];
  chests: () => ChestState[];
  seals: () => SealItem[];
  shards: () => ShardItem[];
  enemySpawns: EnemySpawn[];
  lanternPositions: Array<{ x: number; z: number; elev: 0 | 1 }>;
  plazaPos: { x: number; z: number };
  arenaPillars: Array<{ x: number; z: number; r: number }>;
}

export function buildWorldMap(): WorldMapData {
  const arenaPillars = [
    { x: -5.4, z: -16.0, r: 0.62 },
    { x: 5.4,  z: -16.0, r: 0.62 },
    { x: -5.4, z: -11.8, r: 0.62 },
    { x: 5.4,  z: -11.8, r: 0.62 },
  ];

  const props: PropPlacement[] = [
    // Tutorial / Hint wooden signposts (gentle 1-line tips when interacting!)
    {
      kind: 'signpost',
      x: 2.3,
      z: 6.2,
      elev: 0,
      colliderR: 0.34,
      signText: '🪧 [Space]ジャンプ / [E・X・右クリック]持つ＆投げる / [Q]回避ロール！',
    },
    {
      kind: 'signpost',
      x: -4.8,
      z: 7.4,
      elev: 0,
      colliderR: 0.34,
      signText: '🪧 西のせせらぎ：飛び石をジャンプで渡り、ボヨンキノコで高台へ！',
    },
    {
      kind: 'signpost',
      x: 11.4,
      z: 2.4,
      elev: 0,
      colliderR: 0.34,
      signText: '🪧 東の遺跡庭：重石をスイッチに載せよう！川向こうの赤い結晶にはツボ投げ！',
    },
    {
      kind: 'signpost',
      x: 7.4,
      z: 10.6,
      elev: 0,
      colliderR: 0.34,
      signText: '🪧 南東のボム庭園：赤いボム実を摘んでひび割れ岩に投げよう！',
    },

    // Sanctuary Arena 4 Ruin Stone Pillars (cover & Boss crash stun targets!)
    ...arenaPillars.map((p) => ({
      kind: 'ruin-pillar' as const,
      x: p.x,
      z: p.z,
      elev: 1 as const,
      colliderR: p.r,
    })),

    // Fairy Lanterns illuminating key landmarks
    { kind: 'lantern', x: -3.2, z: -0.2, elev: 0, colliderR: 0.32 },
    { kind: 'lantern', x: 3.2,  z: -0.2, elev: 0, colliderR: 0.32 },
    { kind: 'lantern', x: -11.2, z: -2.2, elev: 1, colliderR: 0.32 },
    { kind: 'lantern', x: 11.2, z: -2.2, elev: 1, colliderR: 0.32 },
    { kind: 'lantern', x: -3.4, z: -10.8, elev: 1, colliderR: 0.32 },
    { kind: 'lantern', x: 3.4,  z: -10.8, elev: 1, colliderR: 0.32 },
    { kind: 'lantern', x: 9.6,  z: 12.2, elev: 0, colliderR: 0.32 },

    // Scenic Perimeter & Inner Grove Trees
    { kind: 'tree-blossom', x: -4.8,  z: 12.5, elev: 0, colliderR: 0.72 },
    { kind: 'tree-mana',    x: 4.6,   z: 13.8, elev: 0, colliderR: 0.72 },
    { kind: 'tree-blossom', x: -15.8, z: 12.4, elev: 0, colliderR: 0.72 },
    { kind: 'tree-mana',    x: -16.4, z: 4.5,  elev: 0, colliderR: 0.72 },
    { kind: 'tree-blossom', x: -16.2, z: -7.6, elev: 1, colliderR: 0.72 },
    { kind: 'tree-mana',    x: 16.4,  z: -7.8, elev: 1, colliderR: 0.72 },
    { kind: 'tree-blossom', x: 16.2,  z: 4.2,  elev: 0, colliderR: 0.72 },
    // Outer ring lush forest backdrop
    { kind: 'tree-mana',    x: -18.5, z: -13.0, elev: 0, colliderR: 0.85 },
    { kind: 'tree-blossom', x: -13.0, z: -14.5, elev: 0, colliderR: 0.85 },
    { kind: 'tree-mana',    x: 13.0,  z: -14.5, elev: 0, colliderR: 0.85 },
    { kind: 'tree-blossom', x: 18.5,  z: -13.0, elev: 0, colliderR: 0.85 },
    { kind: 'tree-mana',    x: -18.8, z: 0.0,   elev: 0, colliderR: 0.85 },
    { kind: 'tree-mana',    x: 18.8,  z: 0.0,   elev: 0, colliderR: 0.85 },
    { kind: 'tree-blossom', x: -12.0, z: 17.6,  elev: 0, colliderR: 0.85 },
    { kind: 'tree-mana',    x: -3.5,  z: 17.8,  elev: 0, colliderR: 0.85 },
    { kind: 'tree-mana',    x: 3.5,   z: 17.8,  elev: 0, colliderR: 0.85 },
    { kind: 'tree-blossom', x: 12.0,  z: 17.8,  elev: 0, colliderR: 0.85 },
    { kind: 'tree-mana',    x: -10.5, z: -19.0, elev: 1 },
    { kind: 'tree-blossom', x: -4.0,  z: -19.2, elev: 1 },
    { kind: 'tree-mana',    x: 4.0,   z: -19.2, elev: 1 },
    { kind: 'tree-blossom', x: 10.5,  z: -19.0, elev: 1 },

    // Swaying wildflowers
    { kind: 'flower-0', x: -2.2, z: 7.4,  elev: 0, sway: true },
    { kind: 'flower-1', x: 2.8,  z: 8.6,  elev: 0, sway: true },
    { kind: 'flower-2', x: -12.2, z: 10.2, elev: 0, sway: true },
    { kind: 'flower-0', x: -15.0, z: 2.8,  elev: 0, sway: true },
    { kind: 'flower-1', x: -14.8, z: -3.4, elev: 1, sway: true },
    { kind: 'flower-2', x: 12.2,  z: 6.4,  elev: 0, sway: true },
    { kind: 'flower-0', x: 14.8,  z: -3.8, elev: 1, sway: true },
    { kind: 'flower-1', x: -4.6,  z: 1.8,  elev: 0, sway: true },
    { kind: 'flower-2', x: 4.6,   z: 1.8,  elev: 0, sway: true },
  ];

  // Cuttable grass & berry bushes
  const cuttables: CuttablePlacement[] = [
    // South practice lawn
    { kind: 'grass', x: -1.8, z: 10.4, elev: 0 },
    { kind: 'grass', x: -2.8, z: 11.0, elev: 0 },
    { kind: 'grass', x: -1.9, z: 11.6, elev: 0 },
    { kind: 'grass', x: 2.4,  z: 10.8, elev: 0 },
    { kind: 'grass', x: 3.4,  z: 11.4, elev: 0 },
    { kind: 'bush-berry', x: -4.6, z: 9.8, elev: 0, colliderR: 0.48 },
    { kind: 'bush-berry', x: 4.8,  z: 8.4, elev: 0, colliderR: 0.48 },
    // West meadow & terrace
    { kind: 'grass', x: -12.0, z: 5.2, elev: 0 },
    { kind: 'grass', x: -13.0, z: 5.8, elev: 0 },
    { kind: 'grass', x: -14.2, z: 4.8, elev: 0 },
    { kind: 'bush-berry', x: -15.4, z: 6.8, elev: 0, colliderR: 0.48 },
    { kind: 'grass', x: -12.2, z: -6.4, elev: 1 },
    { kind: 'grass', x: -13.4, z: -6.8, elev: 1 },
    // East & SE
    { kind: 'grass', x: 11.8, z: 4.0, elev: 0 },
    { kind: 'grass', x: 12.8, z: 3.4, elev: 0 },
    { kind: 'bush',  x: 15.6, z: 2.0, elev: 0, colliderR: 0.48 },
    { kind: 'bush-berry', x: 15.2, z: 10.6, elev: 0, colliderR: 0.48 },
  ];

  // Carryable & Throwable Objects!
  const throwableSpawns: ThrowableSpawn[] = [
    // Practice Clay Pots right next to Spawn & Plaza!
    { kind: 'pot',  x: -2.6, z: 4.8, elev: 0, respawnSec: 12 },
    { kind: 'pot',  x: -3.5, z: 5.4, elev: 0, respawnSec: 12 },
    { kind: 'pot',  x: 3.4,  z: 4.2, elev: 0, respawnSec: 12 },
    // Pots on West Meadow & West Terrace
    { kind: 'pot',  x: -11.4, z: 7.4, elev: 0, respawnSec: 14 },
    { kind: 'pot',  x: -11.4, z: -3.6, elev: 1, respawnSec: 14 },
    // East Courtyard: Heavy Moss Boulders (for Weight Switch!) + Pots (to throw at Crystal Switch across creek!)
    { kind: 'rock', x: 11.6, z: -2.2, elev: 1 },
    { kind: 'rock', x: 15.4, z: -3.2, elev: 1 },
    { kind: 'pot',  x: 11.2, z: -3.4, elev: 1, respawnSec: 8 },
    { kind: 'pot',  x: 11.2, z: -4.2, elev: 1, respawnSec: 8 },
    // Center Hub East bank pot (can also hit Crystal Switch from Center!)
    { kind: 'pot',  x: 5.4,  z: -3.2, elev: 0, respawnSec: 8 },
    // Sanctuary Boss Arena respawning Clay Pots!
    { kind: 'pot',  x: -3.8, z: -11.4, elev: 1, respawnSec: 10 },
    { kind: 'pot',  x: 3.8,  z: -11.4, elev: 1, respawnSec: 10 },
  ];

  const bombBushes = (): BombBushState[] => [
    // Southeast Bomb Cove bushes (right outside Cracked Rocks!)
    { id: 1, x: 8.6,  z: 10.4, elev: 0, hasFruit: true, regrowTimer: 0 },
    { id: 2, x: 8.8,  z: 14.0, elev: 0, hasFruit: true, regrowTimer: 0 },
    // Sanctuary Boss Arena Bomb Bushes (west & east wings — essential for cracking イワゴロン!)
    { id: 3, x: -7.1, z: -14.0, elev: 1, hasFruit: true, regrowTimer: 0 },
    { id: 4, x: 7.1,  z: -14.0, elev: 1, hasFruit: true, regrowTimer: 0 },
  ];

  const bounceShrooms = (): BounceShroomState[] => [
    // 1. SW Meadow -> launches UP onto West Wind Terrace!
    { id: 1, x: -13.6, z: 0.2,  elev: 0, animTimer: 0 },
    // 2. Center-West fun practice bounce shroom!
    { id: 2, x: -4.8,  z: 3.2,  elev: 0, animTimer: 0 },
    // 3. East-South fun bounce shroom -> quick leap over toward East Terrace!
    { id: 3, x: 15.6,  z: 0.4,  elev: 0, animTimer: 0 },
  ];

  const floorSwitches = (): FloorSwitchState[] => [
    {
      id: 'east-weight',
      x: 12.2,
      z: -6.4,
      elev: 1,
      pressed: false,
      lockedByWeight: false,
    },
  ];

  const crystalSwitches = (): CrystalSwitchState[] => [
    {
      id: 'east-crystal',
      x: 8.4,
      z: -3.2,
      elev: 0,
      activated: false,
      cooldown: 0,
      lastHitSlashId: -1,
    },
  ];

  const crackedRocks = (): CrackedRockState[] => [
    { id: 1, x: 11.0, z: 11.2, elev: 0, r: 0.72, broken: false },
    { id: 2, x: 11.0, z: 12.4, elev: 0, r: 0.72, broken: false },
    { id: 3, x: 11.0, z: 13.6, elev: 0, r: 0.72, broken: false },
  ];

  const chests = (): ChestState[] => [
    { id: 1, x: -15.6, z: -6.2, elev: 1, opened: false, areaName: '西の風の段丘' },
    { id: 2, x: 15.4,  z: 13.8, elev: 0, opened: false, areaName: '南東のボム遺跡' },
  ];

  const seals = (): SealItem[] => [
    { id: 'wind',  index: 0, name: '風の紋章',   x: -13.5, z: -5.2, elev: 1, collected: false },
    { id: 'earth', index: 1, name: '大地の紋章', x: 15.2,  z: -6.4, elev: 1, collected: false, lockedBySwitchId: 'east-weight' },
    { id: 'flame', index: 2, name: '炎の紋章',   x: 14.2,  z: 11.8, elev: 0, collected: false },
  ];

  const shards = (): ShardItem[] => [
    { id: 0, x: 0.0,   z: 12.2, elev: 0, collected: false, visible: true,  phaseOffset: 0.0, areaName: '南の試練小道' },
    { id: 1, x: -8.4,  z: 12.5, elev: 0, collected: false, visible: true,  phaseOffset: 0.8, areaName: '西川の飛び石小島' },
    { id: 2, x: -14.8, z: 8.8,  elev: 0, collected: false, visible: true,  phaseOffset: 1.6, areaName: '南西の花咲く草地' },
    { id: 3, x: -11.4, z: -7.4, elev: 1, collected: false, visible: true,  phaseOffset: 2.4, areaName: '西の高台見晴らし' },
    { id: 4, x: 5.2,   z: -4.8, elev: 0, collected: false, visible: false, phaseOffset: 3.2, areaName: '魔法橋の隠し宝' }, // revealed by Crystal Switch!
    { id: 5, x: 13.8,  z: 6.8,  elev: 0, collected: false, visible: true,  phaseOffset: 4.0, areaName: '東の庭園入口' },
    { id: 6, x: 16.0,  z: -2.0, elev: 1, collected: false, visible: true,  phaseOffset: 4.8, areaName: '東の段丘テラス' },
    { id: 7, x: 12.6,  z: 14.0, elev: 0, collected: false, visible: true,  phaseOffset: 5.6, areaName: '南東のボム遺跡' },
  ];

  const enemySpawns: EnemySpawn[] = [
    // South entry practice zone (safe distance from spawn so idle players aren't ambushed!)
    { variant: 'beetle',  x: -1.8,  z: 10.8, elev: 0 },
    { variant: 'acorn',   x: 2.5,   z: 11.4, elev: 0 },
    // West meadow & terrace
    { variant: 'frog',    x: -11.6, z: 9.6,  elev: 0 },
    { variant: 'acorn',   x: -13.6, z: 4.2,  elev: 0 },
    { variant: 'beetle',  x: -15.0, z: -2.8, elev: 1 },
    { variant: 'wisp',    x: -12.0, z: -4.8, elev: 1 },
    // East courtyard & terrace
    { variant: 'shroom',  x: 11.4,  z: 5.6,  elev: 0 },
    { variant: 'frog',    x: 6.2,   z: 2.4,  elev: 0 },
    { variant: 'potcrab', x: 13.8,  z: -4.4, elev: 1 },
    { variant: 'wisp',    x: 15.6,  z: -5.2, elev: 1 },
    // Southeast Bomb Cove
    { variant: 'acorn',   x: 7.4,   z: 12.2, elev: 0 },
    { variant: 'potcrab', x: 13.6,  z: 12.8, elev: 0 },
  ];

  const colliders: CircleCollider[] = [];
  const lanternPositions: Array<{ x: number; z: number; elev: 0 | 1 }> = [];

  for (const p of props) {
    if (p.colliderR) {
      const kindMap: Record<PropPlacement['kind'], CircleCollider['kind']> = {
        'tree-mana': 'tree',
        'tree-blossom': 'tree',
        lantern: 'lantern',
        signpost: 'sign',
        'ruin-pillar': 'pillar',
        'flower-0': 'tree',
        'flower-1': 'tree',
        'flower-2': 'tree',
      };
      colliders.push({ x: p.x, z: p.z, r: p.colliderR, elev: p.elev ?? 0, kind: kindMap[p.kind] });
    }
    if (p.kind === 'lantern') {
      lanternPositions.push({ x: p.x + 0.16, z: p.z, elev: p.elev ?? 0 });
    }
  }

  // Add Bomb Bush colliders
  for (const b of bombBushes()) {
    colliders.push({ x: b.x, z: b.z, r: 0.45, elev: b.elev, kind: 'bomb-bush' });
  }

  return {
    props,
    colliders,
    cuttables,
    throwableSpawns,
    bombBushes,
    bounceShrooms,
    floorSwitches,
    crystalSwitches,
    crackedRocks,
    chests,
    seals,
    shards,
    enemySpawns,
    lanternPositions,
    plazaPos: { x: 0, z: -2.5 },
    arenaPillars,
  };
}
