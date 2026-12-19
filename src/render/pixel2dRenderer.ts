import { dirIndexToVector } from '../game/direction';
import {
  RAMPS,
  SE_ALCOVE_WALLS,
  STEP_STONES,
  TERRACES,
  WORLD_SIZE,
  type WorldMapData,
} from '../game/worldMap';
import {
  TERRACE_HEIGHT_PX,
  type AvatarVariant,
  type BombBushState,
  type BossGolemState,
  type BounceShroomState,
  type BridgeState,
  type CameraPreset,
  type ChestState,
  type CrackedRockState,
  type CrystalSwitchState,
  type CuttableState,
  type EnemyState,
  type EnemyVariant,
  type FloatingPopup,
  type FloorSwitchState,
  type GamePhase,
  type GrandRelicState,
  type PickupDrop,
  type PlayerSnapshot,
  type PropKind,
  type SealItem,
  type ShardItem,
  type ShockwaveRing,
  type ThrowableObject,
} from '../game/types';
import type { InteractPrompt } from '../game/worldSim';

const PX_PER_UNIT = 16;
const HALF_WORLD = WORLD_SIZE / 2; // 20
const CAMERA_DEADZONE_X = 0.85;
const CAMERA_DEADZONE_Z = 0.55;

const TARGET_LOGICAL_H: Record<CameraPreset, number> = {
  standard: 224,
  cinematic: 168,
  classic: 288,
};

const PROP_META: Record<
  PropKind,
  { file: string; footPadPx: number; shadowRx: number; shadowRy: number; isTree?: boolean }
> = {
  'tree-mana':    { file: 'tree-mana.png',    footPadPx: 4, shadowRx: 22, shadowRy: 11, isTree: true },
  'tree-blossom': { file: 'tree-blossom.png', footPadPx: 4, shadowRx: 22, shadowRy: 11, isTree: true },
  lantern:        { file: 'lantern.png',      footPadPx: 2, shadowRx: 7,  shadowRy: 4 },
  signpost:       { file: 'signpost.png',     footPadPx: 2, shadowRx: 7,  shadowRy: 4 },
  'ruin-pillar':  { file: 'ruin-pillar.png',  footPadPx: 3, shadowRx: 12, shadowRy: 6 },
  'flower-0':     { file: 'flowers-0.png',    footPadPx: 2, shadowRx: 5,  shadowRy: 3 },
  'flower-1':     { file: 'flowers-1.png',    footPadPx: 2, shadowRx: 5,  shadowRy: 3 },
  'flower-2':     { file: 'flowers-2.png',    footPadPx: 2, shadowRx: 5,  shadowRy: 3 },
};

interface Particle2D {
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  vy: number;
  gravity: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  flutter?: boolean;
}

interface Firefly2D {
  baseX: number;
  baseZ: number;
  heightPx: number;
  speed: number;
  phase: number;
  color: string;
  size: number;
}

interface PlungeWave2D {
  x: number;
  z: number;
  y: number;
  age: number;
  maxAge: number;
  maxRadius: number;
  isPower: boolean;
  tintHex?: [string, string];
}

interface Afterimage2D {
  x: number;
  z: number;
  y: number;
  sheet: 'attack' | 'thrust' | 'airAttack' | 'roll' | 'run';
  cellW: number;
  cellH: number;
  col: number;
  row: number;
  ox: number;
  oy: number;
  tint: string;
  age: number;
  maxAge: number;
}

interface BiomeMote2D {
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  vy: number;
  age: number;
  maxAge: number;
  color: string;
  w: number;
  h: number;
  kind: 'petal' | 'wind' | 'pollen' | 'ember' | 'mana';
}

interface CameraCinematic {
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  elapsed: number;
  panInSec: number;
  holdSec: number;
  panOutSec: number;
  bannerText: string;
}

interface DrawItem {
  sortKey: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

interface HeroSheetSet {
  idle: HTMLImageElement;
  walk: HTMLImageElement;
  run: HTMLImageElement;
  attack: HTMLImageElement;
  thrust: HTMLImageElement;
  airAttack: HTMLImageElement;
  jump: HTMLImageElement;
  carryIdle: HTMLImageElement;
  carryWalk: HTMLImageElement;
  throwAct: HTMLImageElement;
  roll: HTMLImageElement;
}

export interface WorldRenderState {
  cuttables: readonly CuttableState[];
  throwables: readonly ThrowableObject[];
  bombBushes: readonly BombBushState[];
  bounceShrooms: readonly BounceShroomState[];
  floorSwitches: readonly FloorSwitchState[];
  crystalSwitches: readonly CrystalSwitchState[];
  crackedRocks: readonly CrackedRockState[];
  chests: readonly ChestState[];
  seals: readonly SealItem[];
  shards: readonly ShardItem[];
  relic: GrandRelicState;
  bridges: BridgeState;
  enemies: readonly EnemyState[];
  boss: BossGolemState;
  shockwaves: readonly ShockwaveRing[];
  drops: readonly PickupDrop[];
  popups: readonly FloatingPopup[];
  nearestPrompt: InteractPrompt | null;
  throwPreview: { x: number; z: number; y: number } | null;
}

function loadImage(src: string): HTMLImageElement {
  const img = new Image();
  img.src = src;
  return img;
}

export class Pixel2dRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly flashCanvas: HTMLCanvasElement;
  private readonly flashCtx: CanvasRenderingContext2D;
  private readonly mapData: WorldMapData;

  private readonly groundImg: HTMLImageElement;
  private readonly cliffImg: HTMLImageElement;
  private readonly bushImg: HTMLImageElement;
  private readonly bushBerryImg: HTMLImageElement;
  private readonly bushBombImg: HTMLImageElement;
  private readonly bushStumpImg: HTMLImageElement;
  private readonly cutGrassImg: HTMLImageElement;
  private readonly cutGrassStumpImg: HTMLImageElement;
  private readonly candyImg: HTMLImageElement;
  private readonly potImg: HTMLImageElement;
  private readonly rockImg: HTMLImageElement;
  private readonly bombImg: HTMLImageElement;
  private readonly beetleShellImg: HTMLImageElement;
  private readonly bounceShroomImg: HTMLImageElement;
  private readonly floorSwitchImg: HTMLImageElement;
  private readonly crystalSwitchImg: HTMLImageElement;
  private readonly crackedRockImg: HTMLImageElement;
  private readonly chestImg: HTMLImageElement;
  private readonly stepStoneImg: HTMLImageElement;
  private readonly shardImg: HTMLImageElement;
  private readonly sealOrbsImg: HTMLImageElement;
  private readonly relicImg: HTMLImageElement;
  private readonly bossGolemImg: HTMLImageElement;
  private readonly enemyImgs: Record<EnemyVariant, HTMLImageElement>;
  private readonly propImgs = new Map<PropKind, HTMLImageElement>();
  private readonly heroSheets: Record<AvatarVariant, HeroSheetSet>;

  private avatarVariant: AvatarVariant = 'hero';
  private cameraPreset: CameraPreset = 'standard';
  private atmosphereEnabled = true;

  private anchorX = 0;
  private anchorZ = 5.5;
  private camX = 0;
  private camZ = 5.5;

  private shakeTimer = 0;
  private shakeAmp = 0;

  private cinematic: CameraCinematic | null = null;
  private letterboxAmt = 0;
  private screenFlashAlpha = 0;
  private screenFlashColor = '#ffffff';
  private actionHintLabel = 'E';
  private afterimageSpawnCooldown = 0;
  private biomeMoteCooldown = 0;
  private biomeWeights = { wind: 0, earth: 0, flame: 0, sanctuary: 0, boss: 0 };

  private readonly particles: Particle2D[] = [];
  private readonly plungeWaves: PlungeWave2D[] = [];
  private readonly afterimages: Afterimage2D[] = [];
  private readonly biomeMotes: BiomeMote2D[] = [];
  private readonly fireflies: Firefly2D[] = [];

  constructor(canvas: HTMLCanvasElement, mapData: WorldMapData) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Failed to acquire 2D canvas context');
    this.ctx = ctx;
    this.mapData = mapData;

    this.flashCanvas = document.createElement('canvas');
    this.flashCanvas.width = 48;
    this.flashCanvas.height = 48;
    this.flashCtx = this.flashCanvas.getContext('2d')!;
    this.flashCtx.imageSmoothingEnabled = false;

    this.groundImg = loadImage('./assets/world/ground-map.png');
    this.cliffImg = loadImage('./assets/world/cliff-wall.png');
    this.bushImg = loadImage('./assets/world/bush.png');
    this.bushBerryImg = loadImage('./assets/world/bush-berry.png');
    this.bushBombImg = loadImage('./assets/world/bush-bomb.png');
    this.bushStumpImg = loadImage('./assets/world/bush-stump.png');
    this.cutGrassImg = loadImage('./assets/world/cut-grass.png');
    this.cutGrassStumpImg = loadImage('./assets/world/cut-grass-stump.png');
    this.candyImg = loadImage('./assets/world/candy-drop.png');
    this.potImg = loadImage('./assets/world/obj-pot.png');
    this.rockImg = loadImage('./assets/world/obj-rock.png');
    this.bombImg = loadImage('./assets/world/obj-bomb.png');
    this.beetleShellImg = loadImage('./assets/world/obj-beetle-shell.png');
    this.bounceShroomImg = loadImage('./assets/world/bounce-shroom.png');
    this.floorSwitchImg = loadImage('./assets/world/switch-floor.png');
    this.crystalSwitchImg = loadImage('./assets/world/switch-crystal.png');
    this.crackedRockImg = loadImage('./assets/world/cracked-rock.png');
    this.chestImg = loadImage('./assets/world/chest.png');
    this.stepStoneImg = loadImage('./assets/world/step-stone.png');
    this.shardImg = loadImage('./assets/world/shard-sheet.png');
    this.sealOrbsImg = loadImage('./assets/world/seal-orbs.png');
    this.relicImg = loadImage('./assets/world/mana-relic.png');
    this.bossGolemImg = loadImage('./assets/world/boss-golem.png');

    this.enemyImgs = {
      acorn: loadImage('./assets/world/enemy-acorn.png'),
      shroom: loadImage('./assets/world/enemy-shroom.png'),
      beetle: loadImage('./assets/world/enemy-beetle.png'),
      frog: loadImage('./assets/world/enemy-frog.png'),
      wisp: loadImage('./assets/world/enemy-wisp.png'),
      potcrab: loadImage('./assets/world/enemy-potcrab.png'),
    };

    (Object.keys(PROP_META) as PropKind[]).forEach((kind) => {
      this.propImgs.set(kind, loadImage(`./assets/world/${PROP_META[kind].file}`));
    });

    const loadHeroSet = (prefix: AvatarVariant): HeroSheetSet => ({
      idle: loadImage(`./assets/hero/${prefix}-idle-8way.png`),
      walk: loadImage(`./assets/hero/${prefix}-walk-8way.png`),
      run: loadImage(`./assets/hero/${prefix}-run-8way.png`),
      attack: loadImage(`./assets/hero/${prefix}-attack-8way.png`),
      thrust: loadImage(`./assets/hero/${prefix}-thrust-8way.png`),
      airAttack: loadImage(`./assets/hero/${prefix}-air-attack-8way.png`),
      jump: loadImage(`./assets/hero/${prefix}-jump-8way.png`),
      carryIdle: loadImage(`./assets/hero/${prefix}-carry-idle-8way.png`),
      carryWalk: loadImage(`./assets/hero/${prefix}-carry-walk-8way.png`),
      throwAct: loadImage(`./assets/hero/${prefix}-throw-8way.png`),
      roll: loadImage(`./assets/hero/${prefix}-roll-8way.png`),
    });

    this.heroSheets = {
      hero: loadHeroSet('hero'),
      base: loadHeroSet('base'),
      partmap: loadHeroSet('partmap'),
    };

    for (let i = 0; i < 64; i++) {
      const isMana = i % 3 === 0;
      this.fireflies.push({
        baseX: (Math.random() - 0.5) * 34,
        baseZ: (Math.random() - 0.5) * 32,
        heightPx: 10 + Math.random() * 34,
        speed: 0.45 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        color: isMana ? '#a4fff2' : '#fff4b0',
        size: i % 5 === 0 ? 2 : 1,
      });
    }

    this.resize();
    window.addEventListener('resize', this.resize);
  }

  private resize = (): void => {
    const targetH = TARGET_LOGICAL_H[this.cameraPreset];
    const pixelScale = Math.max(2, Math.round(window.innerHeight / targetH));
    this.canvas.width = Math.max(240, Math.ceil(window.innerWidth / pixelScale));
    this.canvas.height = Math.max(150, Math.ceil(window.innerHeight / pixelScale));
    this.ctx.imageSmoothingEnabled = false;
  };

  public setAvatarVariant(variant: AvatarVariant): void {
    this.avatarVariant = variant;
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraPreset = preset;
    this.resize();
  }

  public setLightingEnabled(enabled: boolean): void {
    this.atmosphereEnabled = enabled;
  }

  public resetCameraAnchor(x: number, z: number): void {
    this.anchorX = x;
    this.anchorZ = z;
    this.camX = x;
    this.camZ = z;
    this.cinematic = null;
    this.letterboxAmt = 0;
    this.afterimages.length = 0;
  }

  public setActionHintLabel(label: string): void {
    this.actionHintLabel = label;
  }

  public isCinematicActive(): boolean {
    return this.cinematic !== null;
  }

  /** Smooth SFC mini-camera pan to spotlight a newly opened bridge, switch, or awakened boss! */
  public startCinematicPan(
    targetX: number,
    targetZ: number,
    holdSec = 0.85,
    bannerText = '',
    panInSec = 0.48,
    panOutSec = 0.45,
  ): void {
    this.cinematic = {
      startX: this.camX,
      startZ: this.camZ,
      targetX,
      targetZ,
      elapsed: 0,
      panInSec,
      holdSec,
      panOutSec,
      bannerText,
    };
  }

  public triggerScreenFlash(color: string, alpha = 0.24): void {
    this.screenFlashColor = color;
    this.screenFlashAlpha = Math.max(this.screenFlashAlpha, alpha);
  }

  public triggerShake(ampPx: number, durationSec = 0.12): void {
    if (ampPx >= this.shakeAmp || this.shakeTimer <= 0) {
      this.shakeAmp = ampPx;
      this.shakeTimer = durationSec;
    }
  }

  public spawnSpinBurst(x: number, z: number, y: number, isPower: boolean): void {
    this.plungeWaves.push({
      x,
      z,
      y: y + 2,
      age: 0,
      maxAge: 0.34,
      maxRadius: isPower ? 2.45 : 2.1,
      isPower,
      tintHex: isPower ? ['#ff9a38', '#fff8b8'] : ['#4ee8dc', '#eaffff'],
    });
    const colors = isPower
      ? ['#ffffff', '#fff29c', '#ffd048', '#ff8c38']
      : ['#ffffff', '#a6fff4', '#4ee8dc', '#ffe88a'];
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const spd = 2.0 + Math.random() * 2.1;
      this.particles.push({
        x,
        z,
        y: y + 8,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.72,
        vy: 14 + Math.random() * 18,
        gravity: 48,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.14,
        color: colors[i % colors.length],
        size: i % 2 === 0 ? 2 : 1,
      });
    }
  }

  public spawnJustCounterBurst(x: number, z: number, y: number, dirIndex: number): void {
    const [fx, fz] = dirIndexToVector(dirIndex);
    this.triggerScreenFlash('#fff6b8', 0.24);
    this.plungeWaves.push({
      x: x + fx * 0.65,
      z: z + fz * 0.65,
      y: y + 4,
      age: 0,
      maxAge: 0.28,
      maxRadius: 2.0,
      isPower: true,
      tintHex: ['#ffe054', '#ffffff'],
    });
    const colors = ['#ffffff', '#fff8b8', '#ffd048', '#8effea'];
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const spd = 1.8 + Math.random() * 2.4;
      this.particles.push({
        x,
        z,
        y: y + 10,
        vx: Math.cos(ang) * spd + fx * 1.4,
        vz: Math.sin(ang) * spd * 0.72 + fz * 1.4,
        vy: 14 + Math.random() * 22,
        gravity: 42,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.14,
        color: colors[i % colors.length],
        size: i % 2 === 0 ? 2 : 1,
      });
    }
  }

  public spawnJustDodgeBurst(x: number, z: number, y: number): void {
    this.triggerScreenFlash('#b8fff8', 0.22);
    this.plungeWaves.push({
      x,
      z,
      y: y + 4,
      age: 0,
      maxAge: 0.32,
      maxRadius: 2.1,
      isPower: false,
      tintHex: ['#68f4e8', '#ffffff'],
    });
    const colors = ['#ffffff', '#98fff4', '#ffe878', '#52e0d4'];
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const spd = 1.6 + Math.random() * 2.2;
      this.particles.push({
        x,
        z,
        y: y + 10,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.75,
        vy: 16 + Math.random() * 22,
        gravity: 34,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.15,
        color: colors[i % colors.length],
        size: i % 2 === 0 ? 2 : 1,
      });
    }
  }

  // ===========================================================================
  // PARTICLE SPAWNERS
  // ===========================================================================
  public spawnPlungeImpact(x: number, z: number, y: number, dirIndex: number, isPower: boolean): void {
    const [fx, fz] = dirIndexToVector(dirIndex);
    const ix = x + fx * 0.65;
    const iz = z + fz * 0.65;
    this.plungeWaves.push({
      x: ix,
      z: iz,
      y,
      age: 0,
      maxAge: isPower ? 0.30 : 0.24,
      maxRadius: isPower ? 2.25 : 1.72,
      isPower,
    });
    const colors = isPower
      ? ['#ffffff', '#fff49c', '#ffd048', '#ff8c38', '#f6ecc4']
      : ['#ffffff', '#a6fff4', '#58e2d4', '#e8f4cc'];
    const count = isPower ? 20 : 13;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.25;
      const spd = (isPower ? 2.2 : 1.5) + Math.random() * 2.0;
      this.particles.push({
        x: ix,
        z: iz,
        y: y + 3,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.72,
        vy: 22 + Math.random() * 26,
        gravity: 85,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.16,
        color: colors[i % colors.length],
        size: i % 2 === 0 ? 2 : 1,
      });
    }
  }

  public spawnSprintDust(x: number, z: number, y: number, dirIndex: number): void {
    const [fx, fz] = dirIndexToVector(dirIndex);
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        x: x - fx * 0.25 + (Math.random() - 0.5) * 0.22,
        z: z - fz * 0.25 + (Math.random() - 0.5) * 0.18,
        y: y + 1 + Math.random() * 2,
        vx: -fx * (1.1 + Math.random() * 0.9) + (Math.random() - 0.5) * 0.45,
        vz: -fz * (1.1 + Math.random() * 0.9) + (Math.random() - 0.5) * 0.35,
        vy: 14 + Math.random() * 12,
        gravity: 52,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.1,
        color: i === 0 ? '#fff6d4' : '#e6ecc0',
        size: i < 2 ? 2 : 1,
      });
    }
  }

  public spawnFootDust(x: number, z: number, y: number, big: boolean): void {
    const count = big ? 6 : 2;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = big ? 0.8 + Math.random() * 1.1 : 0.4;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.25,
        z: z + (Math.random() - 0.5) * 0.18,
        y: y + 1 + Math.random() * 2,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.65,
        vy: (big ? 16 : 10) + Math.random() * 10,
        gravity: 48,
        life: 0,
        maxLife: big ? 0.34 : 0.24,
        color: big ? '#f6ecc4' : '#d6f0a8',
        size: big && i % 2 === 0 ? 2 : 1,
      });
    }
  }

  public spawnWaterSplash(x: number, z: number): void {
    const colors = ['#ffffff', '#c8fcff', '#62d4ee', '#36a4cc'];
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 0.9 + Math.random() * 1.8;
      this.particles.push({
        x, z, y: 2,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.7,
        vy: 30 + Math.random() * 28,
        gravity: 110,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.2,
        color: colors[i % colors.length],
        size: i % 2 === 0 ? 2 : 1,
      });
    }
  }

  public spawnBounceSparks(x: number, z: number, y: number): void {
    const colors = ['#ffffff', '#ff9ad6', '#ffe478', '#ff64aa'];
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      this.particles.push({
        x, z, y: y + 6,
        vx: Math.cos(ang) * 1.5,
        vz: Math.sin(ang) * 1.0,
        vy: 26 + Math.random() * 28,
        gravity: 55,
        life: 0,
        maxLife: 0.42,
        color: colors[i % colors.length],
        size: i % 2 === 0 ? 2 : 1,
      });
    }
  }

  public spawnPotBreak(x: number, z: number, y: number): void {
    const colors = ['#fce4b8', '#e4905e', '#bc6240', '#863e2e', '#d6d4cc'];
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.2 + Math.random() * 2.2;
      this.particles.push({
        x, z, y: y + 6,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.7,
        vy: 24 + Math.random() * 26,
        gravity: 95,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.2,
        color: colors[i % colors.length],
        size: i % 3 === 0 ? 3 : 2,
      });
    }
  }

  public spawnExplosion(x: number, z: number, y: number): void {
    const colors = ['#ffffff', '#fff29c', '#ffb642', '#f25838', '#8a3242'];
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 1.4 + Math.random() * 3.6;
      this.particles.push({
        x, z, y: y + 8,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.72,
        vy: 22 + Math.random() * 38,
        gravity: 65,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.28,
        color: colors[i % colors.length],
        size: i % 3 === 0 ? 4 : i % 2 === 0 ? 3 : 2,
      });
    }
  }

  public spawnLeafBurst(x: number, z: number, y: number, kind: CuttableState['kind']): void {
    const colors =
      kind === 'bush-berry'
        ? ['#cef67c', '#86da5a', '#4cb052', '#2a7e4c', '#f24c4c', '#ff9884']
        : ['#cef67c', '#86da5a', '#4cb052', '#2a7e4c'];
    const count = kind === 'grass' ? 8 : 12;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 0.8 + Math.random() * 1.9;
      this.particles.push({
        x, z, y: y + 5,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.65,
        vy: 18 + Math.random() * 20,
        gravity: 54,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.26,
        color: colors[i % colors.length],
        size: i % 2 === 0 ? 2 : 1,
        flutter: true,
      });
    }
  }

  public spawnHitSparks(x: number, z: number, y: number, isPower: boolean, armorClang = false): void {
    const colors = armorClang
      ? ['#ffffff', '#c8e4ff', '#86b8e8']
      : isPower
        ? ['#ffffff', '#fff49c', '#ffd048', '#ff8c38']
        : ['#ffffff', '#a6fff4', '#58e2d4'];
    const count = isPower ? 14 : 8;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = (isPower ? 1.8 : 1.1) + Math.random() * 2.2;
      this.particles.push({
        x, z, y: y + 9,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.7,
        vy: 16 + Math.random() * 24,
        gravity: 65,
        life: 0,
        maxLife: isPower ? 0.38 : 0.26,
        color: colors[i % colors.length],
        size: isPower && i % 2 === 0 ? 2 : 1,
      });
    }
  }

  public spawnCrystalBurst(x: number, z: number, y: number): void {
    const colors = ['#ffffff', '#9cffef', '#4de6dc', '#ffe878'];
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 1.0 + Math.random() * 2.2;
      this.particles.push({
        x, z, y: y + 12,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.7,
        vy: 24 + Math.random() * 28,
        gravity: 48,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.28,
        color: colors[i % colors.length],
        size: i % 3 === 0 ? 2 : 1,
      });
    }
  }

  public spawnCelebrationRain(centerX: number, centerZ: number, y: number): void {
    const colors = ['#ffffff', '#fff29c', '#9cffef', '#9cf4a6', '#ffb4cc'];
    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 1.4 + Math.random() * 3.8;
      this.particles.push({
        x: centerX + (Math.random() - 0.5) * 1.4,
        z: centerZ + (Math.random() - 0.5) * 1.2,
        y: y + 12 + Math.random() * 14,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd * 0.75,
        vy: 30 + Math.random() * 38,
        gravity: 42,
        life: 0,
        maxLife: 0.8 + Math.random() * 0.4,
        color: colors[i % colors.length],
        size: i % 2 === 0 ? 2 : 1,
        flutter: true,
      });
    }
  }

  // ===========================================================================
  // PIXEL DRAWING HELPERS
  // ===========================================================================
  private drawPixelOval(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    fill: string,
  ): void {
    if (rx <= 0 || ry <= 0) return;
    ctx.fillStyle = fill;
    const x0 = Math.round(cx);
    const y0 = Math.round(cy);
    for (let dy = -ry; dy <= ry; dy++) {
      const span = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry + 0.01))));
      if (span > 0) ctx.fillRect(x0 - span, y0 + dy, span * 2, 1);
    }
  }

  private drawSteppedGlow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    rgb: string,
    maxAlpha: number,
  ): void {
    const rings = [
      { r: radius, a: maxAlpha * 0.28 },
      { r: Math.round(radius * 0.66), a: maxAlpha * 0.45 },
      { r: Math.round(radius * 0.36), a: maxAlpha * 0.7 },
    ];
    for (const ring of rings) {
      this.drawPixelOval(ctx, cx, cy, ring.r, Math.round(ring.r * 0.78), `rgba(${rgb}, ${ring.a})`);
    }
  }

  private drawPixelRing(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    colOuter: string,
    colInner: string,
  ): void {
    const steps = Math.max(24, Math.round(rx * 2.5));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = Math.round(cx + Math.cos(a) * rx);
      const py = Math.round(cy + Math.sin(a) * ry);
      ctx.fillStyle = colOuter;
      ctx.fillRect(px - 1, py - 1, 3, 3);
      ctx.fillStyle = colInner;
      ctx.fillRect(px, py, 2, 1);
    }
  }

  private drawPlungeStreak(
    ctx: CanvasRenderingContext2D,
    heroSX: number,
    heroSY: number,
    dirIndex: number,
    isPower: boolean,
  ): void {
    const [fx, fz] = dirIndexToVector(dirIndex);
    const bx = heroSX + Math.round(fx * 9);
    const by = heroSY - 10 + Math.round(fz * 4);
    const colCore = isPower ? '#fffce0' : '#ffffff';
    const colMid = isPower ? '#ffd44c' : '#9cffef';
    const colOuter = isPower ? '#ff8438' : '#3ec8c4';
    // Vertical downward cleave streak lines trailing above the plunging blade!
    for (let dy = 0; dy < 16; dy++) {
      const w = dy < 6 ? 3 : dy < 11 ? 2 : 1;
      ctx.fillStyle = dy < 5 ? colCore : dy < 10 ? colMid : colOuter;
      ctx.fillRect(bx - Math.floor(w / 2), by - dy, w, 1);
    }
  }

  private drawSlashCrescent(
    ctx: CanvasRenderingContext2D,
    heroSX: number,
    heroSY: number,
    dirIndex: number,
    progress: number,
    isPower: boolean,
    isAir: boolean,
  ): void {
    const [fx, fz] = dirIndexToVector(dirIndex);
    const centerAngle = Math.atan2(fz, fx);
    const cx = heroSX + Math.round(fx * 3);
    const cy = heroSY - 11 + Math.round(fz * 2);
    const outerR = isPower ? 22 : isAir ? 19 : 17;
    const innerR = isPower ? 12 : 10;
    const halfArc = isPower ? 1.42 : isAir ? 1.32 : 1.16;

    const u = Math.max(0, Math.min(1, (progress - 0.16) / 0.62));
    const headAng = centerAngle - halfArc + halfArc * 2 * Math.min(1, u * 1.25);
    const tailAng = centerAngle - halfArc + halfArc * 2 * Math.max(0, u - 0.32);

    const colCore = isPower ? '#fffce0' : '#ffffff';
    const colMid = isPower ? '#ffd44c' : isAir ? '#b8f4ff' : '#9cffef';
    const colOuter = isPower ? '#ff8438' : isAir ? '#58a8ff' : '#3ec8c4';

    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = tailAng + (headAng - tailAng) * t;
      const taper = Math.sin(t * Math.PI);
      const thickness = Math.max(1, Math.round((outerR - innerR) * taper));
      for (let r = outerR - thickness; r <= outerR; r += 1) {
        const px = Math.round(cx + Math.cos(a) * r);
        const py = Math.round(cy + Math.sin(a) * r * 0.82);
        const edgeFrac = (r - (outerR - thickness)) / Math.max(1, thickness);
        ctx.fillStyle = edgeFrac > 0.68 ? colCore : edgeFrac > 0.32 ? colMid : colOuter;
        ctx.fillRect(px, py, 1, 1);
      }
    }
  }

  private drawSpinVortex(
    ctx: CanvasRenderingContext2D,
    heroSX: number,
    heroSY: number,
    progress: number,
    isPower: boolean,
  ): void {
    const cx = heroSX;
    const cy = heroSY - 10;
    const outerR = isPower ? 34 : 29;
    const innerR = isPower ? 18 : 15;
    const baseAngle = progress * Math.PI * 4.5;
    const alpha = progress < 0.15 ? progress / 0.15 : progress > 0.82 ? (1 - progress) / 0.18 : 1;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    const colCore = isPower ? '#fffce0' : '#ffffff';
    const colMid = isPower ? '#ffd44c' : '#9cffef';
    const colOuter = isPower ? '#ff8438' : '#3ec8c4';

    // Two opposing swirling crescent arcs creating a full 360° whirlwind blade!
    for (let arm = 0; arm < 2; arm++) {
      const startA = baseAngle + arm * Math.PI;
      const arcSpan = Math.PI * 1.15;
      const steps = 26;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = startA + t * arcSpan;
        const taper = Math.sin(t * Math.PI);
        const thickness = Math.max(1, Math.round((outerR - innerR) * taper * 0.62));
        for (let r = outerR - thickness; r <= outerR; r += 2) {
          const px = Math.round(cx + Math.cos(a) * r);
          const py = Math.round(cy + Math.sin(a) * r * 0.74);
          const edgeFrac = (r - (outerR - thickness)) / Math.max(1, thickness);
          ctx.fillStyle = edgeFrac > 0.68 ? colCore : edgeFrac > 0.32 ? colMid : colOuter;
          ctx.fillRect(px, py, 2, 1);
        }
      }
    }
    ctx.restore();
  }

  private drawThrustFlash(
    ctx: CanvasRenderingContext2D,
    heroSX: number,
    heroSY: number,
    dirIndex: number,
    progress: number,
    isPower: boolean,
  ): void {
    const [fx, fz] = dirIndexToVector(dirIndex);
    const pxDir = -fz;
    const pzDir = fx;
    const u = Math.max(0, Math.min(1, (progress - 0.12) / 0.62));
    const alpha = Math.sin(u * Math.PI);
    if (alpha <= 0.04) return;

    const reach = Math.round((isPower ? 30 : 25) * (0.45 + 0.55 * Math.min(1, u * 1.5)));
    const sx = heroSX + Math.round(fx * 8);
    const sy = heroSY - 11 + Math.round(fz * 5);

    const colCore = isPower ? '#fffce0' : '#ffffff';
    const colMid = isPower ? '#ffd44c' : '#96fff4';
    const colOuter = isPower ? '#ff8438' : '#3ec8dc';

    ctx.save();
    ctx.globalAlpha = alpha;

    // 1. Razor-sharp tapered lance flash extending straight forward from the blade
    for (let i = 0; i <= reach; i++) {
      const t = i / Math.max(1, reach);
      const cx = Math.round(sx + fx * i);
      const cy = Math.round(sy + fz * i * 0.82);
      const halfW = t > 0.78 ? 0 : t > 0.35 ? 1 : 2;
      for (let off = -halfW; off <= halfW; off++) {
        const bx = Math.round(cx + pxDir * off);
        const by = Math.round(cy + pzDir * off * 0.82);
        ctx.fillStyle = off === 0 && t > 0.15 ? colCore : Math.abs(off) <= 1 ? colMid : colOuter;
        ctx.fillRect(bx, by, 1, 1);
      }
    }

    // 2. Twin flanking high-speed wind streaks parallel to the thrust
    for (const side of [-1, 1]) {
      const len = Math.round(reach * 0.62);
      const startOff = Math.round(reach * 0.14);
      for (let i = 0; i <= len; i += 2) {
        const bx = Math.round(sx + fx * (startOff + i) + pxDir * side * 4.5);
        const by = Math.round(sy + fz * (startOff + i) * 0.82 + pzDir * side * 3.6);
        ctx.fillStyle = i > len * 0.5 ? colCore : colMid;
        ctx.fillRect(bx, by, 1, 1);
      }
    }

    // 3. Crisp perpendicular wind-break shock ring near thrust origin
    const ringDist = 6 + u * 5;
    const ringR = 4 + Math.round(u * 4);
    const rcx = sx + fx * ringDist;
    const rcy = sy + fz * ringDist * 0.82;
    for (let k = -ringR; k <= ringR; k++) {
      const bx = Math.round(rcx + pxDir * k);
      const by = Math.round(rcy + pzDir * k * 0.75);
      ctx.fillStyle = Math.abs(k) >= ringR - 1 ? colCore : colMid;
      ctx.fillRect(bx, by, 1, 1);
    }

    ctx.restore();
  }

  private drawTintedSprite(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    tintColor: string,
    flipX = false,
  ): void {
    const fctx = this.flashCtx;
    fctx.clearRect(0, 0, sw, sh);
    fctx.globalCompositeOperation = 'source-over';
    fctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    fctx.globalCompositeOperation = 'source-in';
    fctx.fillStyle = tintColor;
    fctx.fillRect(0, 0, sw, sh);
    fctx.globalCompositeOperation = 'source-over';

    if (flipX) {
      ctx.save();
      ctx.translate(dx + sw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(this.flashCanvas, 0, 0, sw, sh, 0, 0, sw, sh);
      ctx.restore();
    } else {
      ctx.drawImage(this.flashCanvas, 0, 0, sw, sh, dx, dy, sw, sh);
    }
  }

  private drawWhiteFlashedSprite(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    flipX = false,
  ): void {
    this.drawTintedSprite(ctx, img, sx, sy, sw, sh, dx, dy, '#fffdf0', flipX);
  }

  private drawThrowableSprite(
    ctx: CanvasRenderingContext2D,
    obj: ThrowableObject,
    sx: number,
    sy: number,
    timeSec: number,
  ): void {
    if (obj.kind === 'pot' && this.potImg.complete) {
      ctx.drawImage(this.potImg, sx - 9, sy - 16);
    } else if (obj.kind === 'rock' && this.rockImg.complete) {
      ctx.drawImage(this.rockImg, sx - 10, sy - 16);
    } else if (obj.kind === 'bomb' && this.bombImg.complete) {
      let frame = 0;
      if (obj.fuseTimer > 0) {
        const fast = obj.fuseTimer < 1.25 ? 14 : 7;
        frame = Math.floor(timeSec * fast) % 2 === 0 ? 1 : 2;
      }
      ctx.drawImage(this.bombImg, frame * 18, 0, 18, 18, sx - 9, sy - 16, 18, 18);
    } else if (obj.kind === 'beetle-shell' && this.beetleShellImg.complete) {
      const frame = Math.floor(obj.spinPhase) % 2;
      ctx.drawImage(this.beetleShellImg, frame * 18, 0, 18, 18, sx - 9, sy - 16, 18, 18);
    }
  }

  // ===========================================================================
  // MAIN FRAME RENDER
  // ===========================================================================
  public render(
    dt: number,
    timeSec: number,
    player: PlayerSnapshot,
    world: WorldRenderState,
    phase: GamePhase,
  ): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.imageSmoothingEnabled = false;

    // 1. Calm deadzone camera OR Mini Cinematic Camera Pan!
    const smoothstep = (t: number): number => {
      const c = Math.max(0, Math.min(1, t));
      return c * c * (3 - 2 * c);
    };

    if (phase === 'title') {
      const smooth = 1 - Math.exp(-4.5 * dt);
      this.anchorX = player.x;
      this.anchorZ = player.z;
      const desiredX = Math.sin(timeSec * 0.32) * 3.8;
      const desiredZ = 0.5 + Math.cos(timeSec * 0.24) * 2.2;
      this.camX += (desiredX - this.camX) * smooth;
      this.camZ += (desiredZ - this.camZ) * smooth;
      this.letterboxAmt = Math.max(0, this.letterboxAmt - dt * 4);
    } else if (this.cinematic) {
      const cin = this.cinematic;
      cin.elapsed += dt;
      this.anchorX = player.x;
      this.anchorZ = player.z;
      const total = cin.panInSec + cin.holdSec + cin.panOutSec;
      if (cin.elapsed < cin.panInSec) {
        const u = smoothstep(cin.elapsed / Math.max(0.05, cin.panInSec));
        this.camX = cin.startX + (cin.targetX - cin.startX) * u;
        this.camZ = cin.startZ + (cin.targetZ - cin.startZ) * u;
        this.letterboxAmt = Math.min(1, u * 1.4);
      } else if (cin.elapsed < cin.panInSec + cin.holdSec) {
        this.camX = cin.targetX;
        this.camZ = cin.targetZ;
        this.letterboxAmt = 1;
      } else if (cin.elapsed < total) {
        const u = smoothstep((cin.elapsed - cin.panInSec - cin.holdSec) / Math.max(0.05, cin.panOutSec));
        this.camX = cin.targetX + (this.anchorX - cin.targetX) * u;
        this.camZ = cin.targetZ + (this.anchorZ - cin.targetZ) * u;
        this.letterboxAmt = Math.max(0, 1 - u);
      } else {
        this.camX = this.anchorX;
        this.camZ = this.anchorZ;
        this.letterboxAmt = 0;
        this.cinematic = null;
      }
    } else {
      const dx = player.x - this.anchorX;
      if (dx > CAMERA_DEADZONE_X) this.anchorX = player.x - CAMERA_DEADZONE_X;
      else if (dx < -CAMERA_DEADZONE_X) this.anchorX = player.x + CAMERA_DEADZONE_X;

      const dz = player.z - this.anchorZ;
      if (dz > CAMERA_DEADZONE_Z) this.anchorZ = player.z - CAMERA_DEADZONE_Z;
      else if (dz < -CAMERA_DEADZONE_Z) this.anchorZ = player.z + CAMERA_DEADZONE_Z;

      const smooth = 1 - Math.exp(-7.5 * dt);
      this.camX += (this.anchorX - this.camX) * smooth;
      this.camZ += (this.anchorZ - this.camZ) * smooth;
      this.letterboxAmt = Math.max(0, this.letterboxAmt - dt * 4);
    }

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer / 0.12;
      shakeX = Math.round((Math.random() * 2 - 1) * this.shakeAmp * decay);
      shakeY = Math.round((Math.random() * 2 - 1) * this.shakeAmp * decay);
    }

    const camPxX = Math.round(this.camX * PX_PER_UNIT) + shakeX;
    const camPxY = Math.round(this.camZ * PX_PER_UNIT) + shakeY;
    const halfW = Math.floor(W / 2);
    const halfH = Math.floor(H / 2);

    const worldToScreenX = (wx: number): number => Math.round(wx * PX_PER_UNIT) - camPxX + halfW;
    const worldToScreenY = (wz: number): number => Math.round(wz * PX_PER_UNIT) - camPxY + halfH;

    // 2. Outer lush forest fill + 640x640 Ground Map (-20..+20)
    ctx.fillStyle = '#276d49';
    ctx.fillRect(0, 0, W, H);
    const mapOriginX = worldToScreenX(-HALF_WORLD);
    const mapOriginY = worldToScreenY(-HALF_WORLD);
    if (this.groundImg.complete && this.groundImg.naturalWidth > 0) {
      ctx.drawImage(this.groundImg, mapOriginX, mapOriginY);
    }

    // 3. Animated 16-bit Water Sparkles across Sanctuary Moat & Creeks
    for (let i = 0; i < 18; i++) {
      const gx = i < 6 ? -8.4 + Math.sin(i * 2.1) * 1.0 : i < 12 ? -7 + (i - 6) * 2.6 : 8.4 + Math.cos(i * 1.9) * 0.9;
      const gz = i < 6 ? -4.5 + i * 3.1 : i < 12 ? -8.2 + Math.sin(i * 1.7) * 0.8 : -4.6 + (i - 12) * 1.3;
      const wave = Math.sin(timeSec * 2.5 + i * 1.4);
      if (wave > 0.2) {
        const sx = worldToScreenX(gx) + Math.round(Math.sin(timeSec * 1.2 + i) * 2);
        const sy = worldToScreenY(gz);
        ctx.fillStyle = wave > 0.75 ? '#f4ffff' : '#a8f4ff';
        ctx.fillRect(sx, sy, wave > 0.75 ? 4 : 3, 1);
      }
    }

    // 4. River Stepping Stones (drawn cleanly on water surface!)
    if (this.stepStoneImg.complete && this.stepStoneImg.naturalWidth > 0) {
      for (const st of STEP_STONES) {
        const sx = worldToScreenX(st.x);
        const sy = worldToScreenY(st.z);
        ctx.drawImage(this.stepStoneImg, sx - 18, sy - 12);
      }
    }

    // 5. Elevated High Terraces (drawn shifted UP by TERRACE_HEIGHT_PX with crisp 24px cliff faces!)
    if (this.groundImg.complete && this.groundImg.naturalWidth > 0) {
      for (const t of TERRACES) {
        const srcX = Math.round((t.minX + HALF_WORLD) * PX_PER_UNIT);
        const srcY = Math.round((t.minZ + HALF_WORLD) * PX_PER_UNIT);
        const srcW = Math.round((t.maxX - t.minX) * PX_PER_UNIT);
        const srcH = Math.round((t.maxZ - t.minZ) * PX_PER_UNIT);
        const dstX = worldToScreenX(t.minX);
        const dstY = worldToScreenY(t.minZ) - TERRACE_HEIGHT_PX;

        // Draw crisp front cliff wall right beneath the terrace's southern lip!
        const cliffY = worldToScreenY(t.maxZ) - TERRACE_HEIGHT_PX;
        if (this.cliffImg.complete && this.cliffImg.naturalWidth > 0) {
          const tileW = this.cliffImg.naturalWidth;
          for (let ox = 0; ox < srcW; ox += tileW) {
            const drawW = Math.min(tileW, srcW - ox);
            ctx.drawImage(this.cliffImg, 0, 0, drawW, TERRACE_HEIGHT_PX, dstX + ox, cliffY, drawW, TERRACE_HEIGHT_PX);
          }
          // Subtle base cliff shadow
          ctx.fillStyle = 'rgba(18, 46, 54, 0.30)';
          ctx.fillRect(dstX, cliffY + TERRACE_HEIGHT_PX, srcW, 3);
        }

        // Draw elevated sunlit terrace top surface!
        ctx.drawImage(this.groundImg, srcX, srcY, srcW, srcH, dstX, dstY, srcW, srcH);

        // Crisp 1px selective dark-teal cliff lip border along top/left/right edges
        ctx.fillStyle = '#205248';
        ctx.fillRect(dstX, dstY, srcW, 1);
        ctx.fillRect(dstX, dstY, 2, srcH);
        ctx.fillRect(dstX + srcW - 2, dstY, 2, srcH);
        ctx.fillStyle = '#a8e678';
        ctx.fillRect(dstX + 2, dstY + 1, srcW - 4, 1);
      }
    }

    // 6. Ramps: East Stone Stairs, Sanctuary Seal Bridge, East Magic Bridge!
    this.drawRampsAndBridges(ctx, timeSec, world.bridges, worldToScreenX, worldToScreenY);

    // 7. Central Echo 3-Seal Plaza Rune Sockets (visually light up as Seals are collected!)
    this.drawPlazaSealSockets(ctx, timeSec, world.seals, worldToScreenX, worldToScreenY);

    // 8. Puzzle Connection Rune Line (East Floor Switch -> Earth Seal Barrier!)
    this.drawPuzzleRuneLines(ctx, timeSec, world.floorSwitches, world.seals, worldToScreenX, worldToScreenY);

    // 9. Floor Switches & Cut Grass/Bush Stumps (flat on ground/terrace)
    for (const sw of world.floorSwitches) {
      if (!this.floorSwitchImg.complete) continue;
      const sx = worldToScreenX(sw.x);
      const sy = worldToScreenY(sw.z) - sw.elev * TERRACE_HEIGHT_PX;
      const frame = sw.pressed || sw.lockedByWeight ? 1 : 0;
      ctx.drawImage(this.floorSwitchImg, frame * 24, 0, 24, 24, sx - 12, sy - 12, 24, 24);
    }

    for (const item of world.cuttables) {
      if (!item.cut) continue;
      const sx = worldToScreenX(item.x);
      const sy = worldToScreenY(item.z) - item.elev * TERRACE_HEIGHT_PX;
      if (item.kind === 'grass' && this.cutGrassStumpImg.complete) {
        ctx.drawImage(this.cutGrassStumpImg, sx - 12, sy - 18);
      } else if (item.kind !== 'grass' && this.bushStumpImg.complete) {
        ctx.drawImage(this.bushStumpImg, sx - 16, sy - 26);
      }
    }

    // 10. Expanding Boss Shockwave Rings & Hero Jump-Plunge Impact Rings!
    for (const wave of world.shockwaves) {
      const wx = worldToScreenX(wave.x);
      const wy = worldToScreenY(wave.z) - wave.elev * TERRACE_HEIGHT_PX;
      const rx = Math.round(wave.radius * PX_PER_UNIT);
      const ry = Math.round(wave.radius * PX_PER_UNIT * 0.78);
      this.drawPixelRing(ctx, wx, wy, rx, ry, '#ff8e38', '#fff49c');
    }

    for (let i = this.plungeWaves.length - 1; i >= 0; i--) {
      const pw = this.plungeWaves[i];
      pw.age += dt;
      if (pw.age >= pw.maxAge) {
        this.plungeWaves.splice(i, 1);
        continue;
      }
      const u = pw.age / pw.maxAge;
      const curR = (0.35 + u * 0.65) * pw.maxRadius;
      const wx = worldToScreenX(pw.x);
      const wy = worldToScreenY(pw.z) - Math.round(pw.y);
      const rx = Math.round(curR * PX_PER_UNIT);
      const ry = Math.round(curR * PX_PER_UNIT * 0.72);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - u);
      this.drawPixelRing(
        ctx,
        wx,
        wy,
        rx,
        ry,
        pw.tintHex ? pw.tintHex[0] : pw.isPower ? '#ff9438' : '#3ec8c4',
        pw.tintHex ? pw.tintHex[1] : pw.isPower ? '#fff8b8' : '#e6fffc',
      );
      ctx.restore();
    }

    // 11. Throw Landing Preview Reticle (while carrying an object!)
    if (world.throwPreview) {
      const px = worldToScreenX(world.throwPreview.x);
      const py = worldToScreenY(world.throwPreview.z) - Math.round(world.throwPreview.y);
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 8);
      this.drawPixelRing(
        ctx,
        px,
        py,
        7 + Math.round(pulse),
        4 + Math.round(pulse * 0.5),
        'rgba(255, 214, 92, 0.72)',
        'rgba(255, 252, 224, 0.92)',
      );
      // Dotted arc from hero hands to landing point
      const hx = worldToScreenX(player.x);
      const hy = worldToScreenY(player.z) - Math.round(player.y) - 22;
      ctx.fillStyle = 'rgba(255, 248, 200, 0.72)';
      for (let i = 1; i <= 5; i++) {
        const t = i / 6;
        const ax = Math.round(hx + (px - hx) * t);
        const ay = Math.round(hy + (py - hy) * t - Math.sin(t * Math.PI) * 14);
        ctx.fillRect(ax, ay, 2, 2);
      }
    }

    // 12. Ground Contact Shadows (locked cleanly to groundY so 2D height is crystal clear!)
    const shadowCol = 'rgba(18, 48, 56, 0.30)';
    for (const p of this.mapData.props) {
      const meta = PROP_META[p.kind];
      const sx = worldToScreenX(p.x);
      const sy = worldToScreenY(p.z) - (p.elev ?? 0) * TERRACE_HEIGHT_PX;
      if (sx < -60 || sx > W + 60 || sy < -60 || sy > H + 60) continue;
      this.drawPixelOval(ctx, sx, sy + 1, meta.shadowRx, meta.shadowRy, shadowCol);
    }

    for (const e of world.enemies) {
      if (!e.alive) continue;
      const ex = worldToScreenX(e.x);
      const ey = worldToScreenY(e.z) - Math.round(e.groundY);
      const s = Math.max(0.5, 1 - e.hopY * 0.028);
      this.drawPixelOval(ctx, ex, ey, Math.round(7 * s), Math.round(3 * s), 'rgba(16, 44, 52, 0.34)');
    }

    if (!world.boss.defeated) {
      const bx = worldToScreenX(world.boss.x);
      const by = worldToScreenY(world.boss.z) - Math.round(world.boss.groundY);
      const s = Math.max(0.55, 1 - world.boss.hopY * 0.015);
      this.drawPixelOval(ctx, bx, by + 2, Math.round(16 * s), Math.round(7 * s), 'rgba(16, 40, 52, 0.38)');
    }

    for (const obj of world.throwables) {
      if (obj.state === 'broken' || obj.state === 'held') continue;
      const ox = worldToScreenX(obj.x);
      const terrainY = obj.state === 'idle' ? obj.y : Math.min(obj.y, Math.max(0, obj.homeElev * TERRACE_HEIGHT_PX));
      const oy = worldToScreenY(obj.z) - Math.round(terrainY);
      const air = Math.max(0, obj.y - terrainY);
      const s = Math.max(0.5, 1 - air * 0.02);
      this.drawPixelOval(ctx, ox, oy + 1, Math.round(6 * s), Math.round(3 * s), 'rgba(16, 44, 52, 0.32)');
    }

    // Hero dynamic height shadow (shrinks cleanly as you jump high!)
    const heroSX = worldToScreenX(player.x);
    const heroGroundSY = worldToScreenY(player.z) - Math.round(player.groundY);
    const heroSY = worldToScreenY(player.z) - Math.round(player.y);
    const heroAirScale = Math.max(0.45, 1 - player.airY * 0.016);
    this.drawPixelOval(
      ctx,
      heroSX,
      heroGroundSY,
      Math.round(7 * heroAirScale),
      Math.round(3 * heroAirScale),
      `rgba(16, 44, 52, ${0.38 * heroAirScale})`,
    );

    // =========================================================================
    // 13. Y-SORTED & ELEVATION-SORTED ENTITY DRAW LIST
    // =========================================================================
    const drawList: DrawItem[] = [];
    const makeSortKey = (z: number, elevBias = 0): number => z + elevBias * 0.01;

    // Southeast Alcove Ruin Stone Walls (solid mossy stone blocks)
    for (const wall of SE_ALCOVE_WALLS) {
      const x0 = worldToScreenX(wall.minX);
      const x1 = worldToScreenX(wall.maxX);
      const zMid = (wall.minZ + wall.maxZ) * 0.5;
      const yTop = worldToScreenY(wall.minZ) - 14;
      const yBot = worldToScreenY(wall.maxZ);
      drawList.push({
        sortKey: makeSortKey(zMid),
        draw: (c2d) => {
          const bw = Math.max(8, x1 - x0);
          const bh = Math.max(12, yBot - yTop);
          c2d.fillStyle = '#2c3044';
          c2d.fillRect(x0 - 1, yTop - 1, bw + 2, bh + 2);
          c2d.fillStyle = '#5a6480';
          c2d.fillRect(x0, yTop, bw, bh);
          c2d.fillStyle = '#9aa2b2';
          c2d.fillRect(x0 + 1, yTop + 1, bw - 2, Math.max(4, Math.floor(bh * 0.45)));
          c2d.fillStyle = '#c8cec8';
          c2d.fillRect(x0 + 2, yTop + 1, bw - 4, 2);
          // Moss tufts
          c2d.fillStyle = '#6ec46a';
          for (let mx = x0 + 4; mx < x1 - 6; mx += 14) {
            c2d.fillRect(mx, yTop + 1, 5, 2);
          }
        },
      });
    }

    // Static Props
    for (const p of this.mapData.props) {
      const img = this.propImgs.get(p.kind);
      if (!img || !img.complete || img.naturalWidth === 0) continue;
      const meta = PROP_META[p.kind];
      const elevPx = (p.elev ?? 0) * TERRACE_HEIGHT_PX;
      const sx = worldToScreenX(p.x);
      const sy = worldToScreenY(p.z) - elevPx;
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (sx + w < -20 || sx - w > W + 20 || sy + 20 < -20 || sy - h > H + 20) continue;

      const swayPx = p.sway ? Math.round(Math.sin(timeSec * 2.2 + p.x * 1.1 + p.z) * 0.7) : 0;
      const heroBehind =
        Boolean(meta.isTree) &&
        Math.abs(player.x - p.x) < 1.85 &&
        player.z < p.z &&
        player.z > p.z - 3.6;

      drawList.push({
        sortKey: makeSortKey(p.z, p.elev ?? 0),
        draw: (c2d) => {
          const drawX = Math.round(sx - w / 2) + swayPx;
          const drawY = Math.round(sy - h + meta.footPadPx);
          if (heroBehind) {
            c2d.save();
            c2d.globalAlpha = 0.6;
            c2d.drawImage(img, drawX, drawY);
            c2d.restore();
          } else {
            c2d.drawImage(img, drawX, drawY);
          }
        },
      });
    }

    // Uncut Grass & Bushes
    for (const item of world.cuttables) {
      if (item.cut) continue;
      const img = item.kind === 'grass' ? this.cutGrassImg : item.kind === 'bush-berry' ? this.bushBerryImg : this.bushImg;
      if (!img.complete || img.naturalWidth === 0) continue;
      const sx = worldToScreenX(item.x);
      const sy = worldToScreenY(item.z) - item.elev * TERRACE_HEIGHT_PX;
      const swayPx = item.kind === 'grass' ? Math.round(Math.sin(timeSec * 2.5 + item.x + item.z) * 0.6) : 0;
      drawList.push({
        sortKey: makeSortKey(item.z, item.elev),
        draw: (c2d) => {
          c2d.drawImage(img, Math.round(sx - img.naturalWidth / 2) + swayPx, Math.round(sy - img.naturalHeight + 2));
        },
      });
    }

    // Bomb Bushes (with ripe Bomb Fruit visibly nestled on top when ready!)
    for (const bush of world.bombBushes) {
      if (!this.bushBombImg.complete) continue;
      const sx = worldToScreenX(bush.x);
      const sy = worldToScreenY(bush.z) - bush.elev * TERRACE_HEIGHT_PX;
      drawList.push({
        sortKey: makeSortKey(bush.z, bush.elev),
        draw: (c2d) => {
          c2d.drawImage(this.bushBombImg, sx - 16, sy - 26);
          if (bush.hasFruit && this.bombImg.complete) {
            const bob = Math.round(Math.sin(timeSec * 4 + bush.id) * 1.0);
            c2d.drawImage(this.bombImg, 0, 0, 18, 18, sx - 9, sy - 26 + bob, 18, 18);
          }
        },
      });
    }

    // Bounce Mushrooms (3 spring frames!)
    for (const sh of world.bounceShrooms) {
      if (!this.bounceShroomImg.complete) continue;
      const sx = worldToScreenX(sh.x);
      const sy = worldToScreenY(sh.z) - sh.elev * TERRACE_HEIGHT_PX;
      let frame = 0;
      if (sh.animTimer > 0.22) frame = 1;
      else if (sh.animTimer > 0) frame = 2;
      drawList.push({
        sortKey: makeSortKey(sh.z, sh.elev),
        draw: (c2d) => {
          c2d.drawImage(this.bounceShroomImg, frame * 32, 0, 32, 32, sx - 16, sy - 28, 32, 32);
        },
      });
    }

    // Crystal Switches
    for (const cs of world.crystalSwitches) {
      if (!this.crystalSwitchImg.complete) continue;
      const sx = worldToScreenX(cs.x);
      const sy = worldToScreenY(cs.z) - cs.elev * TERRACE_HEIGHT_PX;
      const frame = cs.activated ? 1 : 0;
      drawList.push({
        sortKey: makeSortKey(cs.z, cs.elev),
        draw: (c2d) => {
          c2d.drawImage(this.crystalSwitchImg, frame * 24, 0, 24, 32, sx - 12, sy - 28, 24, 32);
        },
      });
    }

    // Cracked Ruin Rocks
    for (const cr of world.crackedRocks) {
      if (cr.broken || !this.crackedRockImg.complete) continue;
      const sx = worldToScreenX(cr.x);
      const sy = worldToScreenY(cr.z) - cr.elev * TERRACE_HEIGHT_PX;
      drawList.push({
        sortKey: makeSortKey(cr.z, cr.elev),
        draw: (c2d) => {
          c2d.drawImage(this.crackedRockImg, sx - 16, sy - 24);
        },
      });
    }

    // Treasure Chests
    for (const ch of world.chests) {
      if (!this.chestImg.complete) continue;
      const sx = worldToScreenX(ch.x);
      const sy = worldToScreenY(ch.z) - ch.elev * TERRACE_HEIGHT_PX;
      const frame = ch.opened ? 1 : 0;
      drawList.push({
        sortKey: makeSortKey(ch.z, ch.elev),
        draw: (c2d) => {
          c2d.drawImage(this.chestImg, frame * 24, 0, 24, 24, sx - 12, sy - 20, 24, 24);
        },
      });
    }

    // 3 Ancient Seal Orbs (plus glowing Magic Barrier dome on locked Earth Seal!)
    if (this.sealOrbsImg.complete) {
      for (const seal of world.seals) {
        if (seal.collected) continue;
        const sx = worldToScreenX(seal.x);
        const sy = worldToScreenY(seal.z) - seal.elev * TERRACE_HEIGHT_PX;
        const bob = Math.round(Math.sin(timeSec * 3.4 + seal.index * 1.6) * 2.5);
        const locked = seal.lockedBySwitchId
          ? !world.floorSwitches.some((sw) => sw.id === seal.lockedBySwitchId && sw.lockedByWeight)
          : false;
        drawList.push({
          sortKey: makeSortKey(seal.z, seal.elev),
          draw: (c2d) => {
            c2d.drawImage(this.sealOrbsImg, seal.index * 24, 0, 24, 28, sx - 12, sy - 28 + bob, 24, 28);
            if (locked) {
              // Shimmering turquoise magic barrier dome!
              const a = 0.25 + 0.1 * Math.sin(timeSec * 5);
              this.drawPixelOval(c2d, sx, sy - 12, 16, 16, `rgba(116, 246, 255, ${a})`);
              this.drawPixelRing(c2d, sx, sy - 12, 16, 16, '#2898b8', '#b8ffff');
            }
          },
        });
      }
    }

    // Collectible Mana Shards
    if (this.shardImg.complete) {
      for (const sh of world.shards) {
        if (sh.collected || !sh.visible) continue;
        const sx = worldToScreenX(sh.x);
        const sy = worldToScreenY(sh.z) - sh.elev * TERRACE_HEIGHT_PX;
        const bob = Math.round(Math.sin(timeSec * 3.2 + sh.phaseOffset) * 2.2);
        const frame = Math.floor((timeSec * 5.5 + sh.phaseOffset) % 4);
        drawList.push({
          sortKey: makeSortKey(sh.z, sh.elev),
          draw: (c2d) => {
            c2d.drawImage(this.shardImg, frame * 16, 0, 16, 24, sx - 8, sy - 24 + bob, 16, 24);
          },
        });
      }
    }

    // Grand Mana Relic (after defeating Boss!)
    if (world.relic.spawned && !world.relic.collected && this.relicImg.complete) {
      const rx = worldToScreenX(world.relic.x);
      const ry = worldToScreenY(world.relic.z) - world.relic.elev * TERRACE_HEIGHT_PX - Math.round(world.relic.hopY);
      const bob = Math.round(Math.sin(timeSec * 4.2) * 3);
      const frame = Math.floor((timeSec * 6) % 4);
      drawList.push({
        sortKey: makeSortKey(world.relic.z, 1),
        draw: (c2d) => {
          const ba = 0.18 + 0.08 * Math.sin(timeSec * 5);
          c2d.fillStyle = `rgba(255, 246, 152, ${ba})`;
          c2d.fillRect(rx - 6, ry - 70, 12, 70);
          c2d.drawImage(this.relicImg, frame * 24, 0, 24, 32, rx - 12, ry - 32 + bob, 24, 32);
        },
      });
    }

    // Idle & Thrown Carryable Objects (held object is drawn directly with the Hero!)
    for (const obj of world.throwables) {
      if (obj.state === 'broken' || obj.state === 'held') continue;
      const ox = worldToScreenX(obj.x);
      const oy = worldToScreenY(obj.z) - Math.round(obj.y);
      drawList.push({
        sortKey: makeSortKey(obj.z, obj.y >= 16 ? 1 : 0) + (obj.state === 'thrown' ? 0.35 : 0),
        draw: (c2d) => {
          this.drawThrowableSprite(c2d, obj, ox, oy, timeSec);
        },
      });
    }

    // Candy Drops
    if (this.candyImg.complete) {
      for (const d of world.drops) {
        const dx = worldToScreenX(d.x);
        const dy = worldToScreenY(d.z) - Math.round(d.groundY + d.hopY);
        const bob = d.hopY <= 0.1 ? Math.round(Math.sin(timeSec * 5 + d.id) * 1.2) : 0;
        drawList.push({
          sortKey: makeSortKey(d.z),
          draw: (c2d) => c2d.drawImage(this.candyImg, dx - 8, dy - 14 + bob),
        });
      }
    }

    // Forest Enemies
    for (const e of world.enemies) {
      if (!e.alive) continue;
      const img = this.enemyImgs[e.variant];
      if (!img.complete || img.naturalWidth === 0) continue;
      const ex = worldToScreenX(e.x);
      const ey = worldToScreenY(e.z) - Math.round(e.groundY + e.hopY);
      const wispFloat = e.variant === 'wisp' ? Math.round(Math.sin(timeSec * 3.8 + e.id * 1.9) * 2.2) : 0;
      const drawX = ex - 12;
      const drawY = ey - 21 + wispFloat;
      const flipX = !e.facingRight;

      drawList.push({
        sortKey: makeSortKey(e.z, e.groundY >= 16 ? 1 : 0),
        draw: (c2d) => {
          if (e.flashTimer > 0) {
            this.drawWhiteFlashedSprite(c2d, img, e.frame * 24, 0, 24, 24, drawX, drawY, flipX);
          } else if (flipX) {
            c2d.save();
            c2d.translate(drawX + 24, drawY);
            c2d.scale(-1, 1);
            c2d.drawImage(img, e.frame * 24, 0, 24, 24, 0, 0, 24, 24);
            c2d.restore();
          } else {
            c2d.drawImage(img, e.frame * 24, 0, 24, 24, drawX, drawY, 24, 24);
          }

          // Compact HP bar above damaged creatures
          if (e.hp < e.maxHp) {
            const barW = e.maxHp * 4 - 1;
            const bx = ex - Math.floor(barW / 2);
            const by = drawY - 4;
            c2d.fillStyle = '#1a202c';
            c2d.fillRect(bx - 1, by - 1, barW + 2, 4);
            for (let p = 0; p < e.maxHp; p++) {
              c2d.fillStyle = p < e.hp ? '#ff6b72' : '#423648';
              c2d.fillRect(bx + p * 4, by, 3, 2);
            }
          }
        },
      });
    }

    // Mini-Boss: イワゴロン (48x48 x 5 frames!)
    if (!world.boss.defeated && this.bossGolemImg.complete && this.bossGolemImg.naturalWidth > 0) {
      const b = world.boss;
      const bx = worldToScreenX(b.x);
      const by = worldToScreenY(b.z) - Math.round(b.groundY + b.hopY);
      const shakeOff = b.aiState === 'stunned' ? Math.round(Math.sin(timeSec * 24) * 1) : 0;
      const drawX = bx - 24 + shakeOff;
      const drawY = by - 43;

      drawList.push({
        sortKey: makeSortKey(b.z, 1),
        draw: (c2d) => {
          if (b.flashTimer > 0) {
            this.drawWhiteFlashedSprite(c2d, this.bossGolemImg, b.frame * 48, 0, 48, 48, drawX, drawY);
          } else {
            c2d.drawImage(this.bossGolemImg, b.frame * 48, 0, 48, 48, drawX, drawY, 48, 48);
          }
        },
      });
    }

    // HERO (with all 10 Adventure 2 action sheets + afterimages + Spin/JustDodge auras!)
    const sheets = this.heroSheets[this.avatarVariant];
    const atk = player.attack;
    const heldObj = player.carryingId !== null ? world.throwables.find((o) => o.id === player.carryingId) ?? null : null;

    // Spawn crisp ghost afterimages during high-speed / special actions!
    this.afterimageSpawnCooldown = Math.max(0, this.afterimageSpawnCooldown - dt);
    const wantsAfterimage =
      dt > 0 &&
      ((atk.active &&
        (atk.kind === 'dash-thrust' ||
          atk.kind === 'roll-strike' ||
          atk.kind === 'just-counter' ||
          atk.kind === 'spin' ||
          atk.plungePhase === 'dive')) ||
        (player.rolling && player.justDodgeBuffTimer > 0));
    if (wantsAfterimage && this.afterimageSpawnCooldown <= 0) {
      this.afterimageSpawnCooldown = atk.kind === 'just-counter' ? 0.022 : atk.kind === 'spin' ? 0.045 : 0.036;
      const isPowerTint = atk.isPowerStrike || player.justDodgeBuffTimer > 0;
      const tint = atk.kind === 'just-counter' ? '#fff49c' : isPowerTint ? '#ffe878' : '#7ef8ec';
      if (atk.active && atk.plungePhase !== 'none') {
        this.afterimages.push({
          x: player.x, z: player.z, y: player.y,
          sheet: 'airAttack', cellW: 48, cellH: 48, col: atk.dirIndex, row: atk.frame, ox: -24, oy: -37,
          tint, age: 0, maxAge: 0.16,
        });
      } else if (atk.active && atk.kind === 'dash-thrust') {
        this.afterimages.push({
          x: player.x, z: player.z, y: player.y,
          sheet: 'thrust', cellW: 48, cellH: 48, col: atk.dirIndex, row: atk.frame, ox: -24, oy: -37,
          tint, age: 0, maxAge: 0.17,
        });
      } else if (atk.active) {
        this.afterimages.push({
          x: player.x, z: player.z, y: player.y,
          sheet: 'attack', cellW: 48, cellH: 48, col: atk.dirIndex, row: atk.frame, ox: -24, oy: -37,
          tint, age: 0, maxAge: 0.17,
        });
      } else if (player.rolling) {
        this.afterimages.push({
          x: player.x, z: player.z, y: player.y,
          sheet: 'roll', cellW: 32, cellH: 32, col: player.dirIndex, row: player.rollFrame, ox: -16, oy: -29,
          tint: '#7ef8ec', age: 0, maxAge: 0.22,
        });
      }
    }

    // Update & enqueue Hero Ghost Afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const ghost = this.afterimages[i];
      ghost.age += dt;
      if (ghost.age >= ghost.maxAge) {
        this.afterimages.splice(i, 1);
        continue;
      }
      const gx = worldToScreenX(ghost.x);
      const gy = worldToScreenY(ghost.z) - Math.round(ghost.y);
      const alpha = (1 - ghost.age / ghost.maxAge) * 0.56;
      const gImg =
        ghost.sheet === 'airAttack'
          ? sheets.airAttack
          : ghost.sheet === 'thrust'
            ? sheets.thrust
            : ghost.sheet === 'attack'
              ? sheets.attack
              : ghost.sheet === 'roll'
                ? sheets.roll
                : sheets.run;
      drawList.push({
        sortKey: makeSortKey(ghost.z, ghost.y >= 16 ? 1 : 0) + 0.005,
        draw: (c2d) => {
          if (!gImg.complete || gImg.naturalWidth === 0) return;
          c2d.save();
          c2d.globalAlpha = alpha;
          this.drawTintedSprite(
            c2d,
            gImg,
            ghost.col * ghost.cellW,
            ghost.row * ghost.cellH,
            ghost.cellW,
            ghost.cellH,
            gx + ghost.ox,
            gy + ghost.oy,
            ghost.tint,
          );
          c2d.restore();
        },
      });
    }

    drawList.push({
      sortKey: makeSortKey(player.z, player.y >= 16 ? 1 : 0) + 0.02,
      draw: (c2d) => {
        // Spin Charge & Just Dodge Counter Auras beneath/around Hero!
        if (player.spinCharge > 0) {
          const ready = player.spinCharge >= 1.0;
          const pulse = 0.5 + 0.5 * Math.sin(timeSec * (ready ? 18 : 10));
          const r = ready ? 13 + Math.round(pulse * 2) : Math.round(6 + player.spinCharge * 7);
          this.drawPixelRing(
            c2d,
            heroSX,
            heroSY - 2,
            r,
            Math.round(r * 0.6),
            ready ? '#ffaa38' : '#4ce6dc',
            ready ? '#fff8b8' : '#e0fffa',
          );
          // Converging charge sparkles
          const orbCount = ready ? 6 : 4;
          for (let i = 0; i < orbCount; i++) {
            const a = timeSec * (ready ? 9 : 6) + (i / orbCount) * Math.PI * 2;
            const dist = ready ? 12 : 16 - player.spinCharge * 6;
            const sx = Math.round(heroSX + Math.cos(a) * dist);
            const sy = Math.round(heroSY - 10 + Math.sin(a) * dist * 0.65);
            c2d.fillStyle = ready ? (i % 2 === 0 ? '#fffce0' : '#ffd048') : '#9cffef';
            c2d.fillRect(sx, sy, ready ? 2 : 1, ready ? 2 : 1);
          }
        } else if (player.justDodgeBuffTimer > 0) {
          // Shimmering cyan-gold Just-Dodge counter aura!
          const pulse = 0.5 + 0.5 * Math.sin(timeSec * 14);
          this.drawPixelRing(c2d, heroSX, heroSY - 2, 11 + Math.round(pulse), 6, '#58f2e8', '#fff8b8');
          for (let i = 0; i < 4; i++) {
            const a = timeSec * 7 + (i / 4) * Math.PI * 2;
            const sx = Math.round(heroSX + Math.cos(a) * 10);
            const sy = Math.round(heroSY - 11 + Math.sin(a) * 7);
            c2d.fillStyle = i % 2 === 0 ? '#fff8b8' : '#8effea';
            c2d.fillRect(sx, sy, 2, 2);
          }
        }

        const isPlunge = atk.active && atk.plungePhase !== 'none';
        const isSpin = atk.active && atk.kind === 'spin';
        const isDashThrust = atk.active && atk.kind === 'dash-thrust';
        const isJustCounter = atk.active && atk.kind === 'just-counter';
        const slashActive = atk.active && !isPlunge && !isSpin && !isDashThrust && (atk.frame === 1 || atk.frame === 2);
        const thrustActive = isDashThrust && (atk.frame === 1 || atk.frame === 2);
        const facingNorth = atk.dirIndex === 3 || atk.dirIndex === 4 || atk.dirIndex === 5;
        if (slashActive && facingNorth) {
          this.drawSlashCrescent(
            c2d,
            heroSX,
            heroSY,
            atk.dirIndex,
            atk.progress,
            atk.isPowerStrike || isJustCounter,
            atk.isAirSlash || atk.kind === 'roll-strike' || isJustCounter,
          );
        }
        if (thrustActive && facingNorth) {
          this.drawThrustFlash(c2d, heroSX, heroSY, atk.dirIndex, atk.progress, atk.isPowerStrike);
        }
        if (isPlunge && atk.plungePhase === 'dive' && facingNorth) {
          this.drawPlungeStreak(c2d, heroSX, heroSY, atk.dirIndex, atk.isPowerStrike);
        }

        const blinkDim = player.invulnTimer > 0 && player.justDodgeBuffTimer <= 0 && Math.floor(timeSec * 16) % 2 === 0;
        c2d.save();
        if (blinkDim) c2d.globalAlpha = 0.48;

        const drawCell = (img: HTMLImageElement, cellW: number, cellH: number, col: number, row: number, ox: number, oy: number) => {
          if (!img.complete || img.naturalWidth === 0) return;
          if (player.hurtFlashTimer > 0) {
            this.drawWhiteFlashedSprite(c2d, img, col * cellW, row * cellH, cellW, cellH, ox, oy);
          } else {
            c2d.drawImage(img, col * cellW, row * cellH, cellW, cellH, ox, oy, cellW, cellH);
          }
        };

        if (isPlunge) {
          drawCell(sheets.airAttack, 48, 48, atk.dirIndex, atk.frame, heroSX - 24, heroSY - 37);
        } else if (isDashThrust) {
          drawCell(sheets.thrust, 48, 48, atk.dirIndex, atk.frame, heroSX - 24, heroSY - 37);
        } else if (atk.active) {
          drawCell(sheets.attack, 48, 48, atk.dirIndex, atk.frame, heroSX - 24, heroSY - 37);
        } else if (player.rolling) {
          drawCell(sheets.roll, 32, 32, player.dirIndex, player.rollFrame, heroSX - 16, heroSY - 29);
        } else if (player.grabAnimTimer > 0 || player.throwAnimTimer > 0) {
          drawCell(sheets.throwAct, 32, 32, player.dirIndex, player.throwFrame, heroSX - 16, heroSY - 29);
        } else if (player.carryingId !== null) {
          if (player.isMoving && player.grounded) {
            drawCell(sheets.carryWalk, 32, 32, player.dirIndex, player.walkFrame, heroSX - 16, heroSY - 29);
          } else {
            drawCell(sheets.carryIdle, 32, 32, player.dirIndex, 0, heroSX - 16, heroSY - 29);
          }
        } else if (!player.grounded || player.landingSquashTimer > 0) {
          drawCell(sheets.jump, 32, 32, player.dirIndex, player.jumpFrame, heroSX - 16, heroSY - 29);
        } else if (player.isMoving) {
          const moveSheet = player.isDashing ? sheets.run : sheets.walk;
          drawCell(moveSheet, 32, 32, player.dirIndex, player.walkFrame, heroSX - 16, heroSY - 29);
        } else {
          drawCell(sheets.idle, 32, 32, player.dirIndex, 0, heroSX - 16, heroSY - 29);
        }

        // Draw held object cradled right above hero's raised hands!
        if (heldObj) {
          const walkBob = player.isMoving && player.grounded ? Math.round(Math.sin(player.walkFrame * Math.PI * 0.5) * 1.0) : 0;
          const grabOffset = player.grabAnimTimer > 0 ? Math.round((player.grabAnimTimer / 0.16) * 8) : 0;
          this.drawThrowableSprite(c2d, heldObj, heroSX, heroSY - 24 + walkBob + grabOffset, timeSec);
        }

        c2d.restore();

        if (isSpin) {
          this.drawSpinVortex(c2d, heroSX, heroSY, atk.progress, atk.isPowerStrike);
        }
        if (slashActive && !facingNorth) {
          this.drawSlashCrescent(
            c2d,
            heroSX,
            heroSY,
            atk.dirIndex,
            atk.progress,
            atk.isPowerStrike || isJustCounter,
            atk.isAirSlash || atk.kind === 'roll-strike' || isJustCounter,
          );
        }
        if (thrustActive && !facingNorth) {
          this.drawThrustFlash(c2d, heroSX, heroSY, atk.dirIndex, atk.progress, atk.isPowerStrike);
        }
        if (isPlunge && atk.plungePhase === 'dive' && !facingNorth) {
          this.drawPlungeStreak(c2d, heroSX, heroSY, atk.dirIndex, atk.isPowerStrike);
        }
      },
    });

    // Sort back-to-front
    drawList.sort((a, b) => a.sortKey - b.sortKey);
    for (const item of drawList) item.draw(ctx);

    // 13b. Just Counter Lock-On Reticle over the dodged attacker!
    if (player.justDodgeBuffTimer > 0 && player.justDodgeTarget && phase === 'playing') {
      const tgt = player.justDodgeTarget;
      const tx = worldToScreenX(tgt.x);
      const ty = worldToScreenY(tgt.z) - Math.round(tgt.y) - (tgt.kind === 'boss' ? 22 : 11);
      const half = (tgt.kind === 'boss' ? 16 : 9) + Math.round(Math.sin(timeSec * 16) * 1.5);
      ctx.save();
      // Faint dotted golden counter-line linking Hero -> Locked Target
      const hx = heroSX;
      const hy = heroSY - 12;
      ctx.fillStyle = 'rgba(255, 238, 128, 0.55)';
      for (let i = 1; i <= 5; i++) {
        const u = i / 6;
        ctx.fillRect(Math.round(hx + (tx - hx) * u), Math.round(hy + (ty - hy) * u), 2, 2);
      }
      // Crisp 4-corner golden-aqua lock brackets around the dodged attacker
      ctx.fillStyle = '#fff8b8';
      const arm = 4;
      // Top-left
      ctx.fillRect(tx - half, ty - half, arm, 1);
      ctx.fillRect(tx - half, ty - half, 1, arm);
      // Top-right
      ctx.fillRect(tx + half - arm + 1, ty - half, arm, 1);
      ctx.fillRect(tx + half, ty - half, 1, arm);
      // Bottom-left
      ctx.fillRect(tx - half, ty + half, arm, 1);
      ctx.fillRect(tx - half, ty + half - arm + 1, 1, arm);
      // Bottom-right
      ctx.fillRect(tx + half - arm + 1, ty + half, arm, 1);
      ctx.fillRect(tx + half, ty + half - arm + 1, 1, arm);
      // Subtle cyan center pips
      ctx.fillStyle = '#8effea';
      ctx.fillRect(tx - half - 2, ty, 2, 1);
      ctx.fillRect(tx + half + 1, ty, 2, 1);
      ctx.fillRect(tx, ty - half - 2, 1, 2);
      ctx.fillRect(tx, ty + half + 1, 1, 2);
      ctx.restore();
    }

    // 14. Pixel Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      if (p.flutter) p.vx += Math.sin(timeSec * 16 + i) * 1.4 * dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y = Math.max(0, p.y + p.vy * dt);

      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(worldToScreenX(p.x), worldToScreenY(p.z) - Math.round(p.y), p.size, p.size);
      ctx.restore();
    }

    // 15. Mini-Biome Ambient Particles, Area Color Mood & Atmospheric Lighting
    if (this.atmosphereEnabled) {
      // Smoothly blend biome atmosphere weights from camera position & boss battle state
      const targetWind = this.camX < -6.5 && this.camZ > -9 ? 1 : 0;
      const targetEarth = this.camX > 6.5 && this.camZ > -9 && this.camZ < 6.5 ? 1 : 0;
      const targetFlame = this.camX > 5.5 && this.camZ >= 6.5 ? 1 : 0;
      const targetSanctuary = this.camZ <= -8.8 ? 1 : 0;
      const targetBoss = world.boss.active && !world.boss.defeated && this.camZ <= -8.5 ? 1 : 0;
      const blend = 1 - Math.exp(-2.6 * dt);
      this.biomeWeights.wind += (targetWind - this.biomeWeights.wind) * blend;
      this.biomeWeights.earth += (targetEarth - this.biomeWeights.earth) * blend;
      this.biomeWeights.flame += (targetFlame - this.biomeWeights.flame) * blend;
      this.biomeWeights.sanctuary += (targetSanctuary - this.biomeWeights.sanctuary) * blend;
      this.biomeWeights.boss += (targetBoss - this.biomeWeights.boss) * blend;

      // Spawn region-flavored ambient motes around the visible camera!
      this.biomeMoteCooldown -= dt;
      if (this.biomeMoteCooldown <= 0 && this.biomeMotes.length < 44 && dt > 0) {
        this.biomeMoteCooldown = 0.085;
        const rx = this.camX + (Math.random() - 0.5) * 20;
        const rz = this.camZ + (Math.random() - 0.5) * 14;
        if (this.biomeWeights.wind > 0.35) {
          const isWindStreak = Math.random() < 0.36;
          this.biomeMotes.push({
            x: rx - 4,
            z: rz,
            y: 16 + Math.random() * 38,
            vx: isWindStreak ? 5.6 + Math.random() * 2.5 : 1.7 + Math.random() * 1.1,
            vz: isWindStreak ? 0.2 : 0.35 + Math.random() * 0.4,
            vy: isWindStreak ? 0 : -4.5,
            age: 0,
            maxAge: isWindStreak ? 0.75 : 2.3,
            color: isWindStreak ? '#d6fffc' : Math.random() < 0.6 ? '#ffd0e4' : '#ffffff',
            w: isWindStreak ? 7 : 2,
            h: isWindStreak ? 1 : 2,
            kind: isWindStreak ? 'wind' : 'petal',
          });
        } else if (this.biomeWeights.flame > 0.35) {
          this.biomeMotes.push({
            x: rx,
            z: rz,
            y: 2 + Math.random() * 12,
            vx: (Math.random() - 0.5) * 0.6,
            vz: -0.25 + (Math.random() - 0.5) * 0.3,
            vy: 14 + Math.random() * 14,
            age: 0,
            maxAge: 1.5 + Math.random() * 0.9,
            color: Math.random() < 0.5 ? '#ff9442' : '#ffe478',
            w: Math.random() < 0.4 ? 2 : 1,
            h: Math.random() < 0.4 ? 2 : 1,
            kind: 'ember',
          });
        } else if (this.biomeWeights.sanctuary > 0.35) {
          this.biomeMotes.push({
            x: rx,
            z: rz,
            y: 18 + Math.random() * 18,
            vx: (Math.random() - 0.5) * 0.4,
            vz: (Math.random() - 0.5) * 0.35,
            vy: 9 + Math.random() * 10,
            age: 0,
            maxAge: 1.9 + Math.random() * 0.8,
            color: this.biomeWeights.boss > 0.4 && Math.random() < 0.45 ? '#ffd468' : '#8ef8ff',
            w: 2,
            h: 2,
            kind: 'mana',
          });
        } else if (this.biomeWeights.earth > 0.35) {
          this.biomeMotes.push({
            x: rx,
            z: rz,
            y: 28 + Math.random() * 24,
            vx: 0.4 + Math.random() * 0.4,
            vz: 0.25,
            vy: -3.5 - Math.random() * 3,
            age: 0,
            maxAge: 2.2 + Math.random() * 0.8,
            color: Math.random() < 0.5 ? '#e4ff9c' : '#fff8c4',
            w: 1,
            h: 1,
            kind: 'pollen',
          });
        }
      }

      // Draw & advance biome motes
      for (let i = this.biomeMotes.length - 1; i >= 0; i--) {
        const m = this.biomeMotes[i];
        m.age += dt;
        if (m.age >= m.maxAge) {
          this.biomeMotes.splice(i, 1);
          continue;
        }
        if (m.kind === 'petal') {
          m.x += (m.vx + Math.sin(timeSec * 4 + i) * 0.5) * dt;
          m.z += m.vz * dt;
          m.y = Math.max(0, m.y + (m.vy + Math.cos(timeSec * 5 + i) * 3) * dt);
        } else {
          m.x += m.vx * dt;
          m.z += m.vz * dt;
          m.y = Math.max(0, m.y + m.vy * dt);
        }
        const mx = worldToScreenX(m.x);
        const my = worldToScreenY(m.z) - Math.round(m.y);
        if (mx < -12 || mx > W + 12 || my < -12 || my > H + 12) continue;
        const fade = Math.sin((m.age / m.maxAge) * Math.PI);
        ctx.save();
        ctx.globalAlpha = fade * (m.kind === 'wind' ? 0.52 : 0.78);
        ctx.fillStyle = m.color;
        ctx.fillRect(mx, my, m.w, m.h);
        ctx.restore();
      }

      // Subtle tasteful biome mood tint
      if (this.biomeWeights.wind > 0.02) {
        ctx.fillStyle = `rgba(155, 244, 255, ${(this.biomeWeights.wind * 0.045).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (this.biomeWeights.earth > 0.02) {
        ctx.fillStyle = `rgba(218, 255, 150, ${(this.biomeWeights.earth * 0.042).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (this.biomeWeights.flame > 0.02) {
        ctx.fillStyle = `rgba(255, 124, 52, ${(this.biomeWeights.flame * 0.068).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (this.biomeWeights.sanctuary > 0.02) {
        ctx.fillStyle = `rgba(42, 126, 214, ${(this.biomeWeights.sanctuary * 0.085).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (this.biomeWeights.boss > 0.02) {
        const pulse = 0.85 + 0.15 * Math.sin(timeSec * 4.2);
        ctx.fillStyle = `rgba(38, 16, 66, ${(this.biomeWeights.boss * 0.11 * pulse).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      this.mapData.lanternPositions.forEach((pos, idx) => {
        const lx = worldToScreenX(pos.x);
        const ly = worldToScreenY(pos.z) - pos.elev * TERRACE_HEIGHT_PX - 24;
        if (lx < -50 || lx > W + 50 || ly < -50 || ly > H + 50) return;
        const flick = 0.85 + 0.15 * Math.sin(timeSec * 5.4 + idx * 1.7);
        this.drawSteppedGlow(ctx, lx, ly, 24, '255, 196, 98', 0.22 * flick);
      });

      for (const seal of world.seals) {
        if (seal.collected) continue;
        const sx = worldToScreenX(seal.x);
        const sy = worldToScreenY(seal.z) - seal.elev * TERRACE_HEIGHT_PX - 16;
        const rgb = seal.id === 'wind' ? '118, 250, 236' : seal.id === 'earth' ? '126, 252, 152' : '255, 156, 92';
        this.drawSteppedGlow(ctx, sx, sy, 18, rgb, 0.22);
      }

      for (const f of this.fireflies) {
        const t = timeSec * f.speed + f.phase;
        const fx = worldToScreenX(f.baseX + Math.sin(t) * 0.9);
        const fy = worldToScreenY(f.baseZ + Math.cos(t * 0.8) * 0.7) - Math.round(f.heightPx + Math.cos(t * 1.3) * 4);
        if (fx < -2 || fx > W + 2 || fy < -2 || fy > H + 2) continue;
        ctx.globalAlpha = 0.28 + 0.62 * Math.abs(Math.sin(t * 1.7));
        ctx.fillStyle = f.color;
        ctx.fillRect(fx, fy, f.size, f.size);
      }
      ctx.restore();
    }

    // 16. Context Prompt Pill above nearest interactive target (uses live Key/Gamepad binding!)
    if (world.nearestPrompt && phase === 'playing' && !this.cinematic) {
      const pr = world.nearestPrompt;
      const dynamicLabel = pr.label.replace('[E]', `[${this.actionHintLabel}]`);
      const px = worldToScreenX(pr.x);
      const py = worldToScreenY(pr.z) - Math.round(pr.y) - Math.round(Math.sin(timeSec * 6) * 1.5);
      ctx.save();
      ctx.font = 'bold 7px monospace';
      const tw = Math.ceil(ctx.measureText(dynamicLabel).width) + 8;
      const bx = px - Math.floor(tw / 2);
      const by = py - 9;
      ctx.fillStyle = 'rgba(18, 36, 44, 0.90)';
      ctx.fillRect(bx, by, tw, 11);
      ctx.strokeStyle = '#f6d57a';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 10);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff8dc';
      ctx.fillText(dynamicLabel, px, by + 5.5);
      ctx.restore();
    }

    // 17. Crisp Floating RPG Popups
    if (world.popups.length > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const pop of world.popups) {
        const px = worldToScreenX(pop.x);
        const py = worldToScreenY(pop.z) - Math.round(pop.y);
        const alpha = pop.age > pop.maxAge * 0.7 ? Math.max(0, 1 - (pop.age - pop.maxAge * 0.7) / (pop.maxAge * 0.3)) : 1;
        ctx.globalAlpha = alpha;
        ctx.font = pop.isBig ? 'bold 9px monospace' : 'bold 7px monospace';
        ctx.fillStyle = '#1b1424';
        ctx.fillText(pop.text, px - 1, py);
        ctx.fillText(pop.text, px + 1, py);
        ctx.fillText(pop.text, px, py - 1);
        ctx.fillText(pop.text, px, py + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, px, py);
      }
      ctx.restore();
    }

    // 18. Dramatic Impact / Just-Dodge Screen Flash
    if (this.screenFlashAlpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = this.screenFlashAlpha;
      ctx.fillStyle = this.screenFlashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - dt * 1.4);
    }

    // 19. SFC Cinematic Letterbox Bars & Event Caption (Bridge / Boss Spotlight!)
    if (this.letterboxAmt > 0.01) {
      const barH = Math.max(10, Math.round(H * 0.095 * this.letterboxAmt));
      ctx.fillStyle = '#0c141c';
      ctx.fillRect(0, 0, W, barH);
      ctx.fillRect(0, H - barH, W, barH);
      ctx.fillStyle = 'rgba(246, 213, 122, 0.55)';
      ctx.fillRect(0, barH, W, 1);
      ctx.fillRect(0, H - barH - 1, W, 1);

      if (this.cinematic?.bannerText && this.letterboxAmt > 0.65) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (this.letterboxAmt - 0.65) / 0.35);
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff4c4';
        ctx.fillText(this.cinematic.bannerText, Math.floor(W / 2), H - Math.floor(barH / 2));
        ctx.restore();
      }
    }
  }

  private drawRampsAndBridges(
    ctx: CanvasRenderingContext2D,
    timeSec: number,
    bridges: BridgeState,
    worldToScreenX: (x: number) => number,
    worldToScreenY: (z: number) => number,
  ): void {
    for (const ramp of RAMPS) {
      const open =
        !ramp.requiresBridge ||
        (ramp.requiresBridge === 'sanctuary' && bridges.sanctuaryOpen) ||
        (ramp.requiresBridge === 'east' && bridges.eastOpen);

      if (!open) {
        // Subtle shimmering dotted rune outline showing where the Magic Bridge will appear!
        const x0 = worldToScreenX(ramp.minX);
        const x1 = worldToScreenX(ramp.maxX);
        const y0 = worldToScreenY(ramp.minZ);
        const y1 = worldToScreenY(ramp.maxZ);
        const a = 0.25 + 0.12 * Math.sin(timeSec * 3.5);
        ctx.fillStyle = `rgba(128, 248, 240, ${a})`;
        for (let y = y0; y < y1; y += 6) {
          ctx.fillRect(x0 + 2, y, 2, 3);
          ctx.fillRect(x1 - 4, y, 2, 3);
        }
        continue;
      }

      const isMagic = Boolean(ramp.requiresBridge);
      const steps = 10;
      if (ramp.axis === 'z') {
        const x0 = worldToScreenX(ramp.minX);
        const w = worldToScreenX(ramp.maxX) - x0;
        for (let i = 0; i < steps; i++) {
          const t0 = i / steps;
          const t1 = (i + 1) / steps;
          const zA = ramp.highCoord + (ramp.lowCoord - ramp.highCoord) * t0;
          const zB = ramp.highCoord + (ramp.lowCoord - ramp.highCoord) * t1;
          const elev = ramp.highY + (ramp.lowY - ramp.highY) * ((t0 + t1) * 0.5);
          const yA = worldToScreenY(zA) - Math.round(elev);
          const yB = worldToScreenY(zB) - Math.round(elev);
          const sh = Math.max(4, yB - yA + 3);
          ctx.fillStyle = isMagic ? '#1e6e84' : '#3a4058';
          ctx.fillRect(x0 - 1, yA, w + 2, sh + 1);
          ctx.fillStyle = isMagic ? '#58d6dc' : '#b2b8c4';
          ctx.fillRect(x0, yA, w, sh - 1);
          ctx.fillStyle = isMagic ? '#e4fff8' : '#e4e6dc';
          ctx.fillRect(x0 + 1, yA, w - 2, 2);
          // Side golden trim rails
          ctx.fillStyle = isMagic ? '#f8d468' : '#747e98';
          ctx.fillRect(x0, yA, 3, sh);
          ctx.fillRect(x0 + w - 3, yA, 3, sh);
        }
      } else {
        // Horizontal magic ramp (East Magic Bridge rising smoothly left->right!)
        const y0 = worldToScreenY(ramp.minZ);
        const h = worldToScreenY(ramp.maxZ) - y0;
        for (let i = 0; i < steps; i++) {
          const t0 = i / steps;
          const t1 = (i + 1) / steps;
          const xA = worldToScreenX(ramp.lowCoord + (ramp.highCoord - ramp.lowCoord) * t0);
          const xB = worldToScreenX(ramp.lowCoord + (ramp.highCoord - ramp.lowCoord) * t1);
          const elev = ramp.lowY + (ramp.highY - ramp.lowY) * ((t0 + t1) * 0.5);
          const sw = Math.max(4, xB - xA + 1);
          const py = y0 - Math.round(elev);
          ctx.fillStyle = '#1e6e84';
          ctx.fillRect(xA, py - 1, sw + 1, h + 3);
          ctx.fillStyle = '#58d6dc';
          ctx.fillRect(xA, py, sw, h);
          ctx.fillStyle = '#f8d468';
          ctx.fillRect(xA, py, sw, 2);
          ctx.fillRect(xA, py + h - 2, sw, 2);
          ctx.fillStyle = '#e4fff8';
          ctx.fillRect(xA + 1, py + 4, Math.max(1, sw - 2), 2);
        }
      }
    }
  }

  private drawPlazaSealSockets(
    ctx: CanvasRenderingContext2D,
    timeSec: number,
    seals: readonly SealItem[],
    worldToScreenX: (x: number) => number,
    worldToScreenY: (z: number) => number,
  ): void {
    const sockets = [
      { id: 'wind',  x: -1.6, z: -2.5, onCol: '#7ef8ec' },
      { id: 'earth', x: 0.0,  z: -3.9, onCol: '#88f49a' },
      { id: 'flame', x: 1.6,  z: -2.5, onCol: '#ff9858' },
    ] as const;

    const pulse = 0.75 + 0.25 * Math.sin(timeSec * 4.5);
    for (const sock of sockets) {
      const lit = seals.some((s) => s.id === sock.id && s.collected);
      const sx = worldToScreenX(sock.x);
      const sy = worldToScreenY(sock.z);
      this.drawPixelOval(ctx, sx, sy, 6, 4, '#2c3448');
      this.drawPixelOval(ctx, sx, sy, 4, 3, lit ? sock.onCol : '#4c566e');
      if (lit) {
        ctx.fillStyle = `rgba(255, 255, 236, ${pulse})`;
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    }
  }

  private drawPuzzleRuneLines(
    ctx: CanvasRenderingContext2D,
    timeSec: number,
    switches: readonly FloorSwitchState[],
    seals: readonly SealItem[],
    worldToScreenX: (x: number) => number,
    worldToScreenY: (z: number) => number,
  ): void {
    const sw = switches.find((s) => s.id === 'east-weight');
    const seal = seals.find((s) => s.id === 'earth');
    if (!sw || !seal) return;
    const x0 = worldToScreenX(sw.x);
    const y0 = worldToScreenY(sw.z) - TERRACE_HEIGHT_PX;
    const x1 = worldToScreenX(seal.x);
    const y1 = worldToScreenY(seal.z) - TERRACE_HEIGHT_PX;
    const active = sw.lockedByWeight || sw.pressed;
    ctx.fillStyle = active ? '#7ef8ec' : 'rgba(246, 213, 122, 0.45)';
    const steps = 10;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = Math.round(x0 + (x1 - x0) * t);
      const py = Math.round(y0 + (y1 - y0) * t);
      const blink = active && Math.floor(timeSec * 8 + i) % 3 === 0;
      ctx.fillStyle = blink ? '#ffffff' : active ? '#7ef8ec' : 'rgba(246, 213, 122, 0.55)';
      ctx.fillRect(px - 1, py - 1, 3, 2);
    }
  }

  public dispose(): void {
    window.removeEventListener('resize', this.resize);
  }
}
