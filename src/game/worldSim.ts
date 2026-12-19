import { dirIndexToVector } from './direction';
import {
  PLAYABLE_BOUNDS,
  SE_ALCOVE_WALLS,
  TERRACES,
  getTerrainInfo,
  type WorldMapData,
} from './worldMap';
import {
  TERRACE_HEIGHT_PX,
  type BombBushState,
  type BossGolemState,
  type BounceShroomState,
  type BridgeState,
  type ChestState,
  type CrackedRockState,
  type CrystalSwitchState,
  type CuttableState,
  type EnemyState,
  type EnemyVariant,
  type FloatingPopup,
  type FloorSwitchState,
  type GameMode,
  type GrandRelicState,
  type GuideSpeciesId,
  type InputState,
  type PickupDrop,
  type PlayerSnapshot,
  type SealItem,
  type ShardItem,
  type ShockwaveRing,
  type ThrowableKind,
  type ThrowableObject,
} from './types';
import type { PlayerController } from './player';

export interface InteractPrompt {
  x: number;
  z: number;
  y: number;
  label: string;
}

export interface WorldSimEvents {
  cutEvents: Array<{ x: number; z: number; y: number; kind: CuttableState['kind'] }>;
  enemyHits: Array<{
    x: number;
    z: number;
    y: number;
    damage: number;
    isPower: boolean;
    killed: boolean;
    armorClang: boolean;
    armorBroken: boolean;
    speciesId: GuideSpeciesId;
    displayName: string;
  }>;
  throwStarted: ThrowableKind | null;
  grabStarted: ThrowableKind | null;
  potBreaks: Array<{ x: number; z: number; y: number }>;
  rockThuds: Array<{ x: number; z: number; y: number }>;
  explosions: Array<{ x: number; z: number; y: number }>;
  bounces: Array<{ x: number; z: number; y: number }>;
  switchTriggered: string | null;
  sealCollected: SealItem | null;
  allSealsOpened: boolean;
  shardCollected: ShardItem | null;
  chestOpened: ChestState | null;
  signRead: string | null;
  bossAwakened: boolean;
  bossDefeated: boolean;
  relicCollected: boolean;
  niceJump: boolean;
  justDodged: { x: number; z: number; y: number } | null;
  playerDamaged: { x: number; z: number; amount: number } | null;
  candyPicked: { x: number; z: number; healed: number } | null;
  hitstopSec: number;
  shakePx: number;
}

interface SpeciesSpec {
  displayName: string;
  maxHp: number;
  idleMin: number;
  idleMax: number;
  telegraphSec: number;
  moveSec: number;
  moveSpeed: number;
  hopHeightPx: number;
  aggroRange: number;
  leashRange: number;
  knockMult: number;
  disguisedIdle?: boolean;
  floating?: boolean;
  armored?: boolean;
}

const SPECIES_SPECS: Record<EnemyVariant, SpeciesSpec> = {
  acorn: {
    displayName: 'ドングリン',
    maxHp: 3,
    idleMin: 0.7,
    idleMax: 1.2,
    telegraphSec: 0.28,
    moveSec: 0.42,
    moveSpeed: 2.55,
    hopHeightPx: 8,
    aggroRange: 5.0,
    leashRange: 6.2,
    knockMult: 1.0,
  },
  shroom: {
    displayName: 'ポコダケ',
    maxHp: 3,
    idleMin: 0.75,
    idleMax: 1.25,
    telegraphSec: 0.24,
    moveSec: 0.42,
    moveSpeed: 2.1,
    hopHeightPx: 7.5,
    aggroRange: 4.2,
    leashRange: 5.5,
    knockMult: 0.95,
    disguisedIdle: true,
  },
  beetle: {
    displayName: 'コロンムシ',
    maxHp: 4,
    idleMin: 0.5,
    idleMax: 0.95,
    telegraphSec: 0.22,
    moveSec: 0.46,
    moveSpeed: 2.95,
    hopHeightPx: 1.5,
    aggroRange: 5.0,
    leashRange: 6.2,
    knockMult: 1.45,
  },
  frog: {
    displayName: 'ケロッパ',
    maxHp: 3,
    idleMin: 0.85,
    idleMax: 1.45,
    telegraphSec: 0.34,
    moveSec: 0.48,
    moveSpeed: 2.75,
    hopHeightPx: 14,
    aggroRange: 5.4,
    leashRange: 5.8,
    knockMult: 1.05,
  },
  wisp: {
    displayName: 'モリビ',
    maxHp: 2,
    idleMin: 0.65,
    idleMax: 1.1,
    telegraphSec: 0.30,
    moveSec: 0.44,
    moveSpeed: 3.1,
    hopHeightPx: 4,
    aggroRange: 5.6,
    leashRange: 6.6,
    knockMult: 1.2,
    floating: true,
  },
  potcrab: {
    displayName: 'ツボカブト',
    maxHp: 4,
    idleMin: 0.7,
    idleMax: 1.2,
    telegraphSec: 0.32,
    moveSec: 0.45,
    moveSpeed: 2.15,
    hopHeightPx: 3,
    aggroRange: 4.8,
    leashRange: 5.4,
    knockMult: 0.85,
    armored: true,
  },
};

const ENEMY_RADIUS = 0.48;
const BOSS_RADIUS = 1.05;
const THROW_GRAVITY = 420;

export class WorldSim {
  public cuttables: CuttableState[] = [];
  public throwables: ThrowableObject[] = [];
  public bombBushes: BombBushState[] = [];
  public bounceShrooms: BounceShroomState[] = [];
  public floorSwitches: FloorSwitchState[] = [];
  public crystalSwitches: CrystalSwitchState[] = [];
  public crackedRocks: CrackedRockState[] = [];
  public chests: ChestState[] = [];
  public seals: SealItem[] = [];
  public shards: ShardItem[] = [];
  public relic: GrandRelicState = {
    x: 0, z: -14.0, elev: 1, spawned: false, collected: false, hopY: 0, vy: 0,
  };
  public bridges: BridgeState = { sanctuaryOpen: false, eastOpen: false };
  public enemies: EnemyState[] = [];
  public boss: BossGolemState;
  public shockwaves: ShockwaveRing[] = [];
  public drops: PickupDrop[] = [];
  public popups: FloatingPopup[] = [];
  public nearestPrompt: InteractPrompt | null = null;

  public defeatedCount = 0;
  public cutCount = 0;
  public throwsHit = 0;
  public comboCount = 0;
  public maxCombo = 0;
  public comboTimer = 0;

  private nextObjId = 100;
  private nextDropId = 1;
  private nextWaveId = 1;
  private readonly mapData: WorldMapData;

  constructor(mapData: WorldMapData) {
    this.mapData = mapData;
    this.boss = this.createInitialBoss();
    this.reset('adventure');
  }

  private createInitialBoss(): BossGolemState {
    return {
      active: false,
      defeated: false,
      x: 0,
      z: -14.2,
      groundY: TERRACE_HEIGHT_PX,
      hopY: 0,
      vx: 0,
      vz: 0,
      hp: 12,
      maxHp: 12,
      armored: true,
      aiState: 'sleep',
      aiTimer: 1.0,
      aiDuration: 1.0,
      attackPattern: 0,
      frame: 0,
      flashTimer: 0,
      lastHitSlashId: -1,
      targetX: 0,
      targetZ: -14.2,
    };
  }

  public reset(mode: GameMode): void {
    this.defeatedCount = 0;
    this.cutCount = 0;
    this.throwsHit = 0;
    this.comboCount = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.drops = [];
    this.popups = [];
    this.shockwaves = [];
    this.nearestPrompt = null;
    this.nextObjId = 100;

    this.bridges = {
      sanctuaryOpen: mode === 'free',
      eastOpen: false,
    };

    this.cuttables = this.mapData.cuttables.map((c, idx) => ({
      id: idx,
      kind: c.kind,
      x: c.x,
      z: c.z,
      elev: c.elev ?? 0,
      colliderR: c.colliderR ?? 0,
      cut: false,
      regrowTimer: 0,
      lastHitSlashId: -1,
    }));

    this.throwables = this.mapData.throwableSpawns.map((t, idx) => {
      const elev = t.elev ?? 0;
      return {
        id: idx + 1,
        kind: t.kind,
        homeX: t.x,
        homeZ: t.z,
        homeElev: elev,
        x: t.x,
        z: t.z,
        y: elev * TERRACE_HEIGHT_PX,
        vx: 0,
        vz: 0,
        vy: 0,
        state: 'idle',
        fuseTimer: 0,
        rollTimer: 0,
        respawnTimer: 0,
        respawnSec: t.respawnSec ?? 0,
        bushId: t.bushId,
        hitEntityIds: [],
        spinPhase: 0,
      };
    });

    this.bombBushes = this.mapData.bombBushes();
    this.bounceShrooms = this.mapData.bounceShrooms();
    this.floorSwitches = this.mapData.floorSwitches();
    this.crystalSwitches = this.mapData.crystalSwitches();
    this.crackedRocks = this.mapData.crackedRocks();
    this.chests = this.mapData.chests();
    this.seals = this.mapData.seals();
    this.shards = this.mapData.shards();
    this.relic = {
      x: 0,
      z: -14.0,
      elev: 1,
      spawned: false,
      collected: false,
      hopY: 0,
      vy: 0,
    };
    this.boss = this.createInitialBoss();

    this.enemies = this.mapData.enemySpawns.map((e, idx) => {
      const spec = SPECIES_SPECS[e.variant];
      const elev = e.elev ?? 0;
      return {
        id: idx + 1,
        variant: e.variant,
        displayName: spec.displayName,
        homeX: e.x,
        homeZ: e.z,
        homeElev: elev,
        x: e.x,
        z: e.z,
        groundY: elev * TERRACE_HEIGHT_PX,
        hopY: spec.floating ? 8 : 0,
        vx: 0,
        vz: 0,
        facingRight: idx % 2 === 0,
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        armored: Boolean(spec.armored),
        alive: true,
        awakened: !spec.disguisedIdle,
        curledTimer: 0,
        respawnTimer: 0,
        aiState: 'idle',
        aiTimer: 0.5 + (idx % 4) * 0.22,
        aiDuration: 1.0,
        frame: spec.disguisedIdle ? 1 : 0,
        flashTimer: 0,
        lastHitSlashId: -1,
      };
    });
  }

  public getSealsCollected(): number {
    return this.seals.filter((s) => s.collected).length;
  }

  public getShardsCollected(): number {
    return this.shards.filter((s) => s.collected).length;
  }

  public getShardsTotal(): number {
    return this.shards.length;
  }

  public addPopup(x: number, z: number, y: number, text: string, color: string, isBig = false): void {
    this.popups.push({
      x,
      z,
      y: y + 18,
      text,
      color,
      isBig,
      age: 0,
      maxAge: isBig ? 0.9 : 0.72,
    });
  }

  private bumpCombo(x: number, z: number, y: number): void {
    this.comboCount += 1;
    this.comboTimer = 3.4;
    if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;
    if (this.comboCount >= 2) {
      this.addPopup(x, z, y + 10, `${this.comboCount} CHAIN!`, '#98ffea', false);
    }
  }

  private spawnCandy(x: number, z: number, groundY: number): void {
    const ang = Math.random() * Math.PI * 2;
    this.drops.push({
      id: this.nextDropId++,
      kind: 'candy',
      x,
      z,
      groundY,
      hopY: 6,
      vx: Math.cos(ang) * 1.2,
      vz: Math.sin(ang) * 1.2,
      vy: 48,
      age: 0,
      collected: false,
    });
  }

  public getThrowPreview(player: PlayerSnapshot): { x: number; z: number; y: number } | null {
    if (player.carryingId === null || !player.carryingKind) return null;
    const [fx, fz] = dirIndexToVector(player.dirIndex);
    const vel = this.computeThrowVelocity(player, player.carryingKind, fx, fz);
    // Analytical flight time to approximate ground level
    const startY = player.y + 18;
    const targetGroundY = player.groundY;
    const dy = startY - targetGroundY;
    const tFlight = Math.max(0.22, (vel.vy + Math.sqrt(Math.max(0, vel.vy * vel.vy + 2 * THROW_GRAVITY * Math.max(2, dy)))) / THROW_GRAVITY);
    const clampedT = player.carryingKind === 'beetle-shell' ? 0.65 : Math.min(0.85, tFlight);
    const lx = Math.max(PLAYABLE_BOUNDS.minX, Math.min(PLAYABLE_BOUNDS.maxX, player.x + vel.vx * clampedT));
    const lz = Math.max(PLAYABLE_BOUNDS.minZ, Math.min(PLAYABLE_BOUNDS.maxZ, player.z + vel.vz * clampedT));
    const terrain = getTerrainInfo(lx, lz, this.bridges);
    return { x: lx, z: lz, y: Math.max(0, terrain.groundY) };
  }

  private computeThrowVelocity(
    player: PlayerSnapshot,
    kind: ThrowableKind,
    fx: number,
    fz: number,
  ): { vx: number; vz: number; vy: number } {
    // Helpful magnetic gentle placement if tossing a Moss Boulder right in front of a Floor Switch!
    if (kind === 'rock' && !player.isMoving) {
      for (const sw of this.floorSwitches) {
        const dx = sw.x - player.x;
        const dz = sw.z - player.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.25 && d < 2.6 && Math.abs(player.groundY - sw.elev * TERRACE_HEIGHT_PX) < 10) {
          const dot = (dx * fx + dz * fz) / d;
          if (dot > 0.45) {
            const t = 0.36;
            return { vx: dx / t, vz: dz / t, vy: 58 };
          }
        }
      }
    }

    if (kind === 'beetle-shell') {
      return { vx: fx * 10.4, vz: fz * 10.4, vy: 28 };
    }

    const movingBoost = player.isMoving || !player.grounded;
    if (kind === 'rock') {
      const spd = movingBoost ? 6.2 : 3.7;
      return { vx: fx * spd, vz: fz * spd, vy: movingBoost ? 95 : 74 };
    }
    if (kind === 'bomb') {
      const spd = movingBoost ? 8.6 : 5.8;
      return { vx: fx * spd, vz: fz * spd, vy: movingBoost ? 120 : 94 };
    }
    // Clay pot
    const spd = movingBoost ? 8.9 : 6.0;
    return { vx: fx * spd, vz: fz * spd, vy: movingBoost ? 116 : 92 };
  }

  public update(
    dt: number,
    input: InputState,
    playerCtrl: PlayerController,
    player: PlayerSnapshot,
    mode: GameMode,
    allowPlay: boolean,
  ): WorldSimEvents {
    const events: WorldSimEvents = {
      cutEvents: [],
      enemyHits: [],
      throwStarted: null,
      grabStarted: null,
      potBreaks: [],
      rockThuds: [],
      explosions: [],
      bounces: [],
      switchTriggered: null,
      sealCollected: null,
      allSealsOpened: false,
      shardCollected: null,
      chestOpened: null,
      signRead: null,
      bossAwakened: false,
      bossDefeated: false,
      relicCollected: false,
      niceJump: false,
      justDodged: null,
      playerDamaged: null,
      candyPicked: null,
      hitstopSec: 0,
      shakePx: 0,
    };

    // Combo decay timer
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    // Update popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.age += dt;
      p.y += (p.isBig ? 26 : 20) * dt * Math.max(0.2, 1 - p.age / p.maxAge);
      if (p.age >= p.maxAge) this.popups.splice(i, 1);
    }

    // =========================================================================
    // 1. CONTEXT-SENSITIVE ACTION (GRAB / THROW / CHEST / SIGN)
    // =========================================================================
    this.nearestPrompt = null;
    if (allowPlay && !player.rolling) {
      if (playerCtrl.carryingId !== null) {
        // Both Action (E/X/Right-click) AND Attack (Z/J/Left-click) throw a held item smoothly!
        if (input.actionPressed || input.attackPressed) {
          const held = this.throwables.find((o) => o.id === playerCtrl.carryingId);
          if (held) {
            const [fx, fz] = dirIndexToVector(player.dirIndex);
            const vel = this.computeThrowVelocity(player, held.kind, fx, fz);
            held.state = 'thrown';
            held.x = player.x + fx * 0.42;
            held.z = player.z + fz * 0.42;
            held.y = player.y + 16;
            held.vx = vel.vx;
            held.vz = vel.vz;
            held.vy = vel.vy;
            held.hitEntityIds = [];
            if (held.kind === 'beetle-shell') held.rollTimer = 1.25;
            events.throwStarted = held.kind;
          }
          playerCtrl.finishThrow();
        }
      } else {
        // Find nearest interactable (Chest, Sign, Throwable, Bomb Bush, Curled Beetle!)
        const target = this.findNearestInteractable(player);
        if (target) {
          this.nearestPrompt = target.prompt;
          if (input.actionPressed) {
            if (target.type === 'chest') {
              this.openChest(target.chest, events);
            } else if (target.type === 'sign') {
              events.signRead = target.text;
            } else if (target.type === 'throwable') {
              const obj = target.obj;
              obj.state = 'held';
              obj.vx = 0;
              obj.vz = 0;
              obj.vy = 0;
              playerCtrl.startCarry(obj.id, obj.kind);
              events.grabStarted = obj.kind;
            } else if (target.type === 'bomb-bush') {
              const bush = target.bush;
              bush.hasFruit = false;
              bush.regrowTimer = 3.0;
              const bomb: ThrowableObject = {
                id: this.nextObjId++,
                kind: 'bomb',
                homeX: bush.x,
                homeZ: bush.z,
                homeElev: bush.elev,
                x: player.x,
                z: player.z,
                y: player.y + 18,
                vx: 0,
                vz: 0,
                vy: 0,
                state: 'held',
                fuseTimer: 3.6,
                rollTimer: 0,
                respawnTimer: 0,
                respawnSec: 0,
                bushId: bush.id,
                hitEntityIds: [],
                spinPhase: 0,
              };
              this.throwables.push(bomb);
              playerCtrl.startCarry(bomb.id, 'bomb');
              events.grabStarted = 'bomb';
            } else if (target.type === 'curled-beetle') {
              const b = target.enemy;
              b.alive = false;
              b.respawnTimer = 11.0;
              const shell: ThrowableObject = {
                id: this.nextObjId++,
                kind: 'beetle-shell',
                homeX: b.homeX,
                homeZ: b.homeZ,
                homeElev: b.homeElev,
                x: player.x,
                z: player.z,
                y: player.y + 18,
                vx: 0,
                vz: 0,
                vy: 0,
                state: 'held',
                fuseTimer: 0,
                rollTimer: 0,
                respawnTimer: 0,
                respawnSec: 0,
                hitEntityIds: [],
                spinPhase: 0,
              };
              this.throwables.push(shell);
              playerCtrl.startCarry(shell.id, 'beetle-shell');
              events.grabStarted = 'beetle-shell';
              this.addPopup(player.x, player.z, player.y + 10, 'ゲット！', '#ffe678', false);
            }
          }
        }
      }
    }

    // =========================================================================
    // 2. BOUNCE MUSHROOMS (Super Spring Launch onto High Terraces!)
    // =========================================================================
    for (const sh of this.bounceShrooms) {
      if (sh.animTimer > 0) sh.animTimer = Math.max(0, sh.animTimer - dt);
      if (!allowPlay) continue;
      const shY = sh.elev * TERRACE_HEIGHT_PX;
      const dist = Math.hypot(player.x - sh.x, player.z - sh.z);
      if (dist < 0.88 && Math.abs(player.y - shY) < 10 && player.vy <= 15 && sh.animTimer <= 0.14) {
        playerCtrl.triggerBounceLaunch();
        sh.animTimer = 0.36;
        events.bounces.push({ x: sh.x, z: sh.z, y: shY });
        this.addPopup(sh.x, sh.z, shY + 6, 'BOING!', '#ff98d6', false);
      }
    }

    // =========================================================================
    // 3. BOMB BUSH REGROWTH & THROWABLE OBJECTS PHYSICS
    // =========================================================================
    for (const bush of this.bombBushes) {
      if (!bush.hasFruit) {
        bush.regrowTimer -= dt;
        if (bush.regrowTimer <= 0) bush.hasFruit = true;
      }
    }

    for (let i = this.throwables.length - 1; i >= 0; i--) {
      const obj = this.throwables[i];

      if (obj.state === 'broken') {
        if (obj.respawnSec > 0) {
          obj.respawnTimer -= dt;
          if (obj.respawnTimer <= 0 && Math.hypot(player.x - obj.homeX, player.z - obj.homeZ) > 2.2) {
            obj.state = 'idle';
            obj.x = obj.homeX;
            obj.z = obj.homeZ;
            obj.y = obj.homeElev * TERRACE_HEIGHT_PX;
            obj.vx = 0;
            obj.vz = 0;
            obj.vy = 0;
            obj.fuseTimer = 0;
          }
        } else if (obj.kind === 'bomb' || obj.kind === 'beetle-shell') {
          this.throwables.splice(i, 1);
        }
        continue;
      }

      if (obj.state === 'held') {
        const bob = player.isMoving ? Math.sin(player.walkFrame * Math.PI * 0.5) * 1.0 : 0;
        obj.x = player.x;
        obj.z = player.z;
        obj.y = player.y + 22 + bob;
        if (obj.kind === 'bomb' && obj.fuseTimer > 0) {
          obj.fuseTimer -= dt;
          if (obj.fuseTimer <= 0) {
            playerCtrl.dropCarry();
            this.detonateBomb(obj, playerCtrl, player, events);
          }
        }
        continue;
      }

      if (obj.state === 'idle') {
        if (obj.kind === 'bomb' && obj.fuseTimer > 0) {
          obj.fuseTimer -= dt;
          if (obj.fuseTimer <= 0) {
            this.detonateBomb(obj, playerCtrl, player, events);
          }
        }
        continue;
      }

      // STATE === 'thrown'
      obj.spinPhase += dt * 16;
      if (obj.kind === 'bomb' && obj.fuseTimer > 0) {
        obj.fuseTimer -= dt;
        if (obj.fuseTimer <= 0) {
          this.detonateBomb(obj, playerCtrl, player, events);
          continue;
        }
      }

      obj.vy -= THROW_GRAVITY * dt;
      obj.x += obj.vx * dt;
      obj.z += obj.vz * dt;
      obj.y += obj.vy * dt;

      // Check Crystal Switch collision mid-flight!
      for (const cs of this.crystalSwitches) {
        if (cs.cooldown > 0) continue;
        const d = Math.hypot(obj.x - cs.x, obj.z - cs.z);
        if (d < 0.95 && Math.abs(obj.y - cs.elev * TERRACE_HEIGHT_PX) < 26) {
          this.triggerCrystalSwitch(cs, events);
          if (obj.kind === 'pot') {
            this.breakPot(obj, player, events);
            break;
          } else if (obj.kind === 'bomb') {
            this.detonateBomb(obj, playerCtrl, player, events);
            break;
          }
        }
      }
      if (this.isBroken(obj)) continue;

      // Check Cracked Rock impact mid-flight!
      for (const cr of this.crackedRocks) {
        if (cr.broken) continue;
        if (Math.hypot(obj.x - cr.x, obj.z - cr.z) < cr.r + 0.45 && obj.y < cr.elev * TERRACE_HEIGHT_PX + 24) {
          if (obj.kind === 'bomb') {
            this.detonateBomb(obj, playerCtrl, player, events);
          } else if (obj.kind === 'pot') {
            this.breakPot(obj, player, events);
          } else {
            obj.vx *= -0.3;
            obj.vz *= -0.3;
          }
          break;
        }
      }
      if (this.isBroken(obj)) continue;

      // Check Enemy impact mid-flight / bowling!
      for (const e of this.enemies) {
        if (!e.alive || obj.hitEntityIds.includes(e.id)) continue;
        const d = Math.hypot(obj.x - e.x, obj.z - e.z);
        const ez = e.groundY + e.hopY;
        if (d < ENEMY_RADIUS + 0.52 && Math.abs(obj.y - ez) < 22) {
          obj.hitEntityIds.push(e.id);
          if (obj.kind === 'bomb') {
            this.detonateBomb(obj, playerCtrl, player, events);
            break;
          }
          const dmg = obj.kind === 'pot' ? 2 : 3;
          this.damageEnemy(e, dmg, obj.x, obj.z, true, true, player, events);
          this.throwsHit += 1;
          if (obj.kind === 'pot') {
            this.breakPot(obj, player, events);
            break;
          } else if (obj.kind === 'rock') {
            obj.vx *= 0.2;
            obj.vz *= 0.2;
            obj.vy = Math.max(obj.vy, 30);
          }
          // beetle-shell pierces right through enemies for bowling chains!
        }
      }
      if (this.isBroken(obj)) continue;

      // Check Mini-Boss impact mid-flight!
      if (this.boss.active && !this.boss.defeated && this.boss.aiState !== 'sleep') {
        const bd = Math.hypot(obj.x - this.boss.x, obj.z - this.boss.z);
        if (bd < BOSS_RADIUS + 0.55 && Math.abs(obj.y - (this.boss.groundY + this.boss.hopY)) < 32) {
          if (obj.kind === 'bomb') {
            this.detonateBomb(obj, playerCtrl, player, events);
            continue;
          }
          this.hitBossWithThrow(obj.kind === 'pot' ? 2 : 3, obj.x, obj.z, events);
          this.throwsHit += 1;
          if (obj.kind === 'pot' || obj.kind === 'beetle-shell') {
            this.breakPot(obj, player, events);
            continue;
          } else {
            obj.vx *= -0.25;
            obj.vz *= -0.25;
            obj.vy = 45;
          }
        }
      }

      // Check SE Alcove walls or Sanctuary Pillars bounce
      let hitWall = false;
      if (obj.y < 24) {
        for (const w of SE_ALCOVE_WALLS) {
          if (obj.x >= w.minX - 0.3 && obj.x <= w.maxX + 0.3 && obj.z >= w.minZ - 0.3 && obj.z <= w.maxZ + 0.3) {
            hitWall = true;
            break;
          }
        }
      }
      for (const p of this.mapData.arenaPillars) {
        if (Math.hypot(obj.x - p.x, obj.z - p.z) < p.r + 0.35 && obj.y >= 16) {
          hitWall = true;
          break;
        }
      }
      if (
        obj.x < PLAYABLE_BOUNDS.minX ||
        obj.x > PLAYABLE_BOUNDS.maxX ||
        obj.z < PLAYABLE_BOUNDS.minZ ||
        obj.z > PLAYABLE_BOUNDS.maxZ
      ) {
        hitWall = true;
      }

      if (hitWall) {
        if (obj.kind === 'pot' || obj.kind === 'beetle-shell') {
          this.breakPot(obj, player, events);
          continue;
        } else if (obj.kind === 'bomb') {
          this.detonateBomb(obj, playerCtrl, player, events);
          continue;
        } else {
          obj.vx *= -0.35;
          obj.vz *= -0.35;
          obj.x = Math.max(PLAYABLE_BOUNDS.minX + 0.4, Math.min(PLAYABLE_BOUNDS.maxX - 0.4, obj.x));
          obj.z = Math.max(PLAYABLE_BOUNDS.minZ + 0.4, Math.min(PLAYABLE_BOUNDS.maxZ - 0.4, obj.z));
        }
      }

      // Ground / Water Landing
      const terrain = getTerrainInfo(obj.x, obj.z, this.bridges);
      const groundH = Math.max(0, terrain.groundY);

      if (obj.y <= groundH && obj.vy <= 0) {
        if (terrain.isWater) {
          if (obj.kind === 'rock') {
            // Safely respawn puzzle boulder at home so puzzles NEVER soft-lock!
            obj.x = obj.homeX;
            obj.z = obj.homeZ;
            obj.y = obj.homeElev * TERRACE_HEIGHT_PX;
            obj.vx = 0;
            obj.vz = 0;
            obj.vy = 0;
            obj.state = 'idle';
            this.addPopup(obj.homeX, obj.homeZ, obj.y + 8, '重石もどった！', '#98f4ff', false);
          } else {
            obj.state = 'broken';
            obj.respawnTimer = obj.respawnSec;
          }
          continue;
        }

        obj.y = groundH;
        if (obj.kind === 'pot') {
          this.breakPot(obj, player, events);
        } else if (obj.kind === 'beetle-shell') {
          obj.vy = 0;
          obj.rollTimer -= dt;
          if (obj.rollTimer <= 0) {
            this.breakPot(obj, player, events);
          }
        } else if (obj.kind === 'bomb') {
          if (Math.abs(obj.vy) > 65) {
            obj.vy = Math.abs(obj.vy) * 0.35;
            obj.vx *= 0.48;
            obj.vz *= 0.48;
          } else {
            obj.vy = 0;
            obj.vx = 0;
            obj.vz = 0;
            obj.state = 'idle';
          }
        } else {
          // Heavy Moss Boulder thud & settle!
          if (Math.abs(obj.vy) > 50) {
            events.rockThuds.push({ x: obj.x, z: obj.z, y: obj.y });
            events.shakePx = Math.max(events.shakePx, 1.4);
          }
          obj.vy = 0;
          obj.vx = 0;
          obj.vz = 0;
          obj.state = 'idle';
        }
      }
    }

    // =========================================================================
    // 4. FLOOR WEIGHT SWITCHES & CRYSTAL SWITCH COOLDOWN
    // =========================================================================
    for (const cs of this.crystalSwitches) {
      if (cs.cooldown > 0) cs.cooldown = Math.max(0, cs.cooldown - dt);
    }

    for (const sw of this.floorSwitches) {
      if (sw.lockedByWeight) {
        sw.pressed = true;
        continue;
      }
      const swY = sw.elev * TERRACE_HEIGHT_PX;
      const weightedByRock = this.throwables.some(
        (o) =>
          o.kind === 'rock' &&
          o.state === 'idle' &&
          Math.hypot(o.x - sw.x, o.z - sw.z) < 0.95 &&
          Math.abs(o.y - swY) < 10,
      );
      if (weightedByRock) {
        sw.lockedByWeight = true;
        sw.pressed = true;
        events.switchTriggered = sw.id;
        events.shakePx = Math.max(events.shakePx, 2.0);
        this.addPopup(sw.x, sw.z, swY + 10, '封印解除！', '#8effea', true);
      } else {
        const playerOn =
          player.grounded &&
          Math.hypot(player.x - sw.x, player.z - sw.z) < 0.72 &&
          Math.abs(player.y - swY) < 8;
        sw.pressed = playerOn;
      }
    }

    // Keep locked-on Just-Dodge target position live while counter window is active!
    const lockedTarget = playerCtrl.getJustDodgeTarget();
    if (lockedTarget) {
      if (lockedTarget.kind === 'boss') {
        if (!this.boss.defeated && this.boss.active) {
          playerCtrl.syncJustDodgeTargetPos(this.boss.x, this.boss.z, this.boss.groundY + this.boss.hopY);
        } else {
          playerCtrl.clearJustDodgeTarget();
        }
      } else if (lockedTarget.enemyId !== undefined) {
        const te = this.enemies.find((e) => e.id === lockedTarget.enemyId && e.alive);
        if (te) {
          playerCtrl.syncJustDodgeTargetPos(te.x, te.z, te.groundY + te.hopY);
        } else {
          playerCtrl.clearJustDodgeTarget();
        }
      }
    }

    // =========================================================================
    // 5. SWORD SLASH, SPIN SLASH, JUST COUNTER, ROLL/DASH DERIVATIVES & JUMP PLUNGE HITBOX
    // =========================================================================
    const atk = player.attack;
    const isPlungeDive = atk.active && atk.plungePhase === 'dive';
    const isPlungeImpact = player.plungeImpactEvent || (atk.active && atk.plungePhase === 'impact' && atk.frame === 2);
    const isSpin = atk.active && atk.kind === 'spin' && atk.progress >= 0.12 && atk.progress <= 0.88;
    const isJustCounter = atk.active && atk.kind === 'just-counter' && (atk.frame === 1 || atk.frame === 2);
    const isRollStrike = atk.active && atk.kind === 'roll-strike' && (atk.frame === 1 || atk.frame === 2);
    const isDashThrust = atk.active && atk.kind === 'dash-thrust' && (atk.frame === 1 || atk.frame === 2);
    const isNormalSlash = atk.active && atk.kind === 'normal' && atk.plungePhase === 'none' && (atk.frame === 1 || atk.frame === 2);

    if (allowPlay && (isNormalSlash || isSpin || isJustCounter || isRollStrike || isDashThrust || isPlungeDive || isPlungeImpact)) {
      const [fx, fz] = dirIndexToVector(atk.dirIndex);
      const reachForward = isSpin
        ? 0
        : isPlungeImpact
          ? 0.62
          : isDashThrust
            ? 1.15
            : isJustCounter
              ? 1.05
              : isRollStrike
                ? 1.00
                : 0.90;
      const hitX = player.x + fx * reachForward;
      const hitZ = player.z + fz * reachForward;
      const hitR = isSpin
        ? (atk.isPowerStrike ? 2.38 : 2.08)
        : isPlungeImpact
          ? (atk.isPowerStrike ? 2.25 : 1.72)
          : isPlungeDive
            ? 1.25
            : isJustCounter
              ? 1.92
              : isRollStrike
                ? (atk.isPowerStrike ? 1.78 : 1.48)
                : isDashThrust
                  ? (atk.isPowerStrike ? 1.66 : 1.38)
                  : (atk.isPowerStrike ? 1.56 : 1.26);
      const playerElev = player.y >= 16 ? 1 : 0;

      // 5a. Slice tall grass & bushes
      for (const item of this.cuttables) {
        if (item.cut || item.lastHitSlashId === atk.slashId || item.elev !== playerElev) continue;
        if (Math.hypot(item.x - hitX, item.z - hitZ) <= hitR + 0.42) {
          item.cut = true;
          item.lastHitSlashId = atk.slashId;
          item.regrowTimer = 18.0;
          this.cutCount += 1;
          events.cutEvents.push({ x: item.x, z: item.z, y: item.elev * TERRACE_HEIGHT_PX, kind: item.kind });
          const needHeal = player.hp < player.maxHp;
          if (Math.random() < (item.kind === 'bush-berry' ? (needHeal ? 0.55 : 0.25) : (needHeal ? 0.22 : 0.08))) {
            this.spawnCandy(item.x, item.z, item.elev * TERRACE_HEIGHT_PX);
          }
        }
      }

      // 5a-2. Jump Plunge Impact & 360° Spin Slash shatter nearby Clay Pots!
      if (isPlungeImpact || isSpin) {
        for (const obj of this.throwables) {
          if (obj.state !== 'idle' || obj.kind !== 'pot') continue;
          if (Math.hypot(obj.x - hitX, obj.z - hitZ) <= hitR + 0.35 && Math.abs(obj.y - player.groundY) < 12) {
            this.breakPot(obj, player, events);
          }
        }
      }

      // 5b. Slash / Spin / Plunge Chests open!
      for (const ch of this.chests) {
        if (ch.opened || ch.elev !== playerElev) continue;
        if (Math.hypot(ch.x - hitX, ch.z - hitZ) <= hitR + 0.5) {
          this.openChest(ch, events);
        }
      }

      // 5c. Slash / Spin / Plunge Crystal Switches!
      for (const cs of this.crystalSwitches) {
        if (cs.cooldown > 0 || cs.lastHitSlashId === atk.slashId) continue;
        if (Math.hypot(cs.x - hitX, cs.z - hitZ) <= hitR + 0.55 && Math.abs(player.y - cs.elev * TERRACE_HEIGHT_PX) < 22) {
          cs.lastHitSlashId = atk.slashId;
          this.triggerCrystalSwitch(cs, events);
        }
      }

      // 5d. Strike Enemies (Plunge, 360° Spin & Just Counter break armor; Counter deals massive burst!)
      for (const e of this.enemies) {
        if (!e.alive || e.lastHitSlashId === atk.slashId) continue;
        const ez = e.groundY + e.hopY;
        if (Math.hypot(e.x - hitX, e.z - hitZ) <= hitR + ENEMY_RADIUS && Math.abs(player.y - ez) < 24) {
          e.lastHitSlashId = atk.slashId;
          const isPlunge = isPlungeDive || isPlungeImpact;
          const canBreakArmor = isPlunge || isSpin || isJustCounter;
          const dmg = isJustCounter
            ? 5
            : isSpin
              ? (atk.isPowerStrike ? 4 : 3)
              : isPlunge
                ? (atk.isPowerStrike ? 4 : 2)
                : isRollStrike || isDashThrust
                  ? (atk.isPowerStrike ? 4 : 2)
                  : (atk.isPowerStrike ? 3 : 1);
          if (isJustCounter) {
            events.hitstopSec = Math.max(events.hitstopSec, 0.08);
            events.shakePx = Math.max(events.shakePx, 3.2);
            this.addPopup(e.x, e.z, ez + 20, 'JUST COUNTER!', '#ffe878', true);
          }
          this.damageEnemy(
            e,
            dmg,
            player.x,
            player.z,
            atk.isPowerStrike || isPlungeImpact || isSpin || isJustCounter,
            canBreakArmor,
            player,
            events,
          );
        }
      }

      // 5e. Strike Mini-Boss イワゴロン!
      if (this.boss.active && !this.boss.defeated && this.boss.aiState !== 'sleep' && this.boss.lastHitSlashId !== atk.slashId) {
        const bd = Math.hypot(this.boss.x - hitX, this.boss.z - hitZ);
        if (bd <= hitR + BOSS_RADIUS && Math.abs(player.y - (this.boss.groundY + this.boss.hopY)) < 28) {
          this.boss.lastHitSlashId = atk.slashId;
          const isPlunge = isPlungeDive || isPlungeImpact;
          const heavyMove = isPlunge || isSpin || isJustCounter;
          if (this.boss.armored && !atk.isPowerStrike && !heavyMove) {
            events.enemyHits.push({
              x: this.boss.x,
              z: this.boss.z,
              y: this.boss.groundY + 14,
              damage: 0,
              isPower: false,
              killed: false,
              armorClang: true,
              armorBroken: false,
              speciesId: 'boss-golem',
              displayName: 'イワゴロン',
            });
            this.addPopup(this.boss.x, this.boss.z, this.boss.groundY + 22, 'カキン！ボムを投げよう', '#cce8ff', false);
          } else {
            const dmg = this.boss.armored
              ? (isJustCounter ? 2 : heavyMove && atk.isPowerStrike ? 2 : 1)
              : isJustCounter
                ? 5
                : heavyMove
                  ? (atk.isPowerStrike ? 5 : 3)
                  : isRollStrike || isDashThrust
                    ? (atk.isPowerStrike ? 4 : 3)
                    : (atk.isPowerStrike ? 4 : 2);
            if (isJustCounter) {
              events.hitstopSec = Math.max(events.hitstopSec, 0.085);
              events.shakePx = Math.max(events.shakePx, 3.6);
              this.addPopup(this.boss.x, this.boss.z, this.boss.groundY + 38, 'JUST COUNTER!', '#ffe878', true);
            }
            this.damageBoss(dmg, atk.isPowerStrike || heavyMove, events);
          }
        }
      }
    }

    // Regrow grass in Free mode
    if (mode === 'free') {
      for (const item of this.cuttables) {
        if (!item.cut) continue;
        item.regrowTimer -= dt;
        if (item.regrowTimer <= 0 && Math.hypot(player.x - item.x, player.z - item.z) > 2.0) {
          item.cut = false;
        }
      }
    }

    // =========================================================================
    // 6. SEALS, SHARDS & GRAND RELIC PICKUPS
    // =========================================================================
    if (allowPlay) {
      for (const seal of this.seals) {
        if (seal.collected) continue;
        const locked = seal.lockedBySwitchId
          ? !this.floorSwitches.some((sw) => sw.id === seal.lockedBySwitchId && sw.lockedByWeight)
          : false;
        if (locked) continue;
        const sy = seal.elev * TERRACE_HEIGHT_PX;
        if (Math.hypot(player.x - seal.x, player.z - seal.z) < 1.1 && Math.abs(player.y - sy) < 16) {
          seal.collected = true;
          events.sealCollected = seal;
          this.addPopup(seal.x, seal.z, sy + 12, `${seal.name} 獲得！`, '#fff288', true);
          if (this.getSealsCollected() >= this.seals.length && !this.bridges.sanctuaryOpen) {
            this.bridges.sanctuaryOpen = true;
            events.allSealsOpened = true;
          }
        }
      }

      for (const sh of this.shards) {
        if (sh.collected || !sh.visible) continue;
        const sy = sh.elev * TERRACE_HEIGHT_PX;
        if (Math.hypot(player.x - sh.x, player.z - sh.z) < 1.05 && Math.abs(player.y - sy) < 18) {
          sh.collected = true;
          events.shardCollected = sh;
          this.addPopup(sh.x, sh.z, sy + 8, 'マナの欠片！', '#88fff0', false);
        }
      }

      if (this.relic.spawned && !this.relic.collected) {
        if (this.relic.hopY > 0 || this.relic.vy > 0) {
          this.relic.vy -= 200 * dt;
          this.relic.hopY += this.relic.vy * dt;
          if (this.relic.hopY <= 0) {
            this.relic.hopY = 0;
            this.relic.vy = Math.abs(this.relic.vy) > 24 ? Math.abs(this.relic.vy) * 0.4 : 0;
          }
        }
        const ry = this.relic.elev * TERRACE_HEIGHT_PX;
        if (Math.hypot(player.x - this.relic.x, player.z - this.relic.z) < 1.25 && Math.abs(player.y - ry) < 20) {
          this.relic.collected = true;
          events.relicCollected = true;
        }
      }
    }

    // =========================================================================
    // 7. ENEMIES AI & CONTACT
    // =========================================================================
    this.updateEnemies(dt, playerCtrl, player, mode, allowPlay, events);

    // =========================================================================
    // 8. MINI-BOSS イワゴロン & EXPANDING SHOCKWAVE RINGS
    // =========================================================================
    this.updateBossAndShockwaves(dt, playerCtrl, player, allowPlay, events);

    // =========================================================================
    // 9. BOUNCING HEALING CANDY DROPS
    // =========================================================================
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      if (d.age > 22 || d.collected) {
        this.drops.splice(i, 1);
        continue;
      }
      if (d.hopY > 0 || d.vy > 0) {
        d.vy -= 145 * dt;
        d.hopY += d.vy * dt;
        d.x += d.vx * dt;
        d.z += d.vz * dt;
        if (d.hopY <= 0) {
          d.hopY = 0;
          d.vy = Math.abs(d.vy) > 16 ? Math.abs(d.vy) * 0.4 : 0;
          d.vx *= 0.45;
          d.vz *= 0.45;
        }
      }
      if (allowPlay && d.age > 0.22 && Math.hypot(player.x - d.x, player.z - d.z) < 0.95 && Math.abs(player.y - d.groundY) < 18) {
        d.collected = true;
        const healed = playerCtrl.heal(2);
        events.candyPicked = { x: d.x, z: d.z, healed };
        this.addPopup(player.x, player.z, player.y + 8, healed > 0 ? `+${healed} HP` : 'FULL!', '#ff9eb4', false);
        this.drops.splice(i, 1);
      }
    }

    return events;
  }

  private findNearestInteractable(player: PlayerSnapshot):
    | { type: 'chest'; chest: ChestState; prompt: InteractPrompt }
    | { type: 'sign'; text: string; prompt: InteractPrompt }
    | { type: 'throwable'; obj: ThrowableObject; prompt: InteractPrompt }
    | { type: 'bomb-bush'; bush: BombBushState; prompt: InteractPrompt }
    | { type: 'curled-beetle'; enemy: EnemyState; prompt: InteractPrompt }
    | null {
    const pElev = player.y >= 16 ? 1 : 0;

    // 1. Unopened Chest
    for (const ch of this.chests) {
      if (ch.opened || ch.elev !== pElev) continue;
      if (Math.hypot(ch.x - player.x, ch.z - player.z) < 1.38) {
        return {
          type: 'chest',
          chest: ch,
          prompt: { x: ch.x, z: ch.z, y: ch.elev * TERRACE_HEIGHT_PX + 20, label: '開ける [E]' },
        };
      }
    }

    // 2. Curled Beetle Shell (highest fun priority!)
    let bestD = 1.55;
    let bestBeetle: EnemyState | null = null;
    for (const e of this.enemies) {
      if (!e.alive || e.aiState !== 'curled') continue;
      const d = Math.hypot(e.x - player.x, e.z - player.z);
      if (d < bestD && Math.abs(e.groundY - player.groundY) < 12) {
        bestD = d;
        bestBeetle = e;
      }
    }
    if (bestBeetle) {
      return {
        type: 'curled-beetle',
        enemy: bestBeetle,
        prompt: { x: bestBeetle.x, z: bestBeetle.z, y: bestBeetle.groundY + 18, label: 'もつ [E]' },
      };
    }

    // 3. Nearest idle Throwable (Pot, Heavy Boulder, dropped Bomb)
    bestD = 1.48;
    let bestObj: ThrowableObject | null = null;
    for (const obj of this.throwables) {
      if (obj.state !== 'idle') continue;
      const d = Math.hypot(obj.x - player.x, obj.z - player.z);
      if (d < bestD && Math.abs(obj.y - player.y) < 14) {
        bestD = d;
        bestObj = obj;
      }
    }
    if (bestObj) {
      const name = bestObj.kind === 'rock' ? '重石をもつ [E]' : bestObj.kind === 'bomb' ? 'ボムをもつ [E]' : 'ツボをもつ [E]';
      return {
        type: 'throwable',
        obj: bestObj,
        prompt: { x: bestObj.x, z: bestObj.z, y: bestObj.y + 18, label: name },
      };
    }

    // 4. Bomb Fruit Bush with ready fruit
    bestD = 1.52;
    let bestBush: BombBushState | null = null;
    for (const bush of this.bombBushes) {
      if (!bush.hasFruit || bush.elev !== pElev) continue;
      const d = Math.hypot(bush.x - player.x, bush.z - player.z);
      if (d < bestD) {
        bestD = d;
        bestBush = bush;
      }
    }
    if (bestBush) {
      return {
        type: 'bomb-bush',
        bush: bestBush,
        prompt: { x: bestBush.x, z: bestBush.z, y: bestBush.elev * TERRACE_HEIGHT_PX + 22, label: 'ボム摘む [E]' },
      };
    }

    // 5. Tutorial Signposts
    for (const p of this.mapData.props) {
      if (p.kind !== 'signpost' || !p.signText) continue;
      if ((p.elev ?? 0) !== pElev) continue;
      if (Math.hypot(p.x - player.x, p.z - player.z) < 1.35) {
        return {
          type: 'sign',
          text: p.signText,
          prompt: { x: p.x, z: p.z, y: (p.elev ?? 0) * TERRACE_HEIGHT_PX + 24, label: 'よむ [E]' },
        };
      }
    }

    return null;
  }

  private openChest(ch: ChestState, events: WorldSimEvents): void {
    ch.opened = true;
    events.chestOpened = ch;
    const cy = ch.elev * TERRACE_HEIGHT_PX;
    this.spawnCandy(ch.x - 0.35, ch.z + 0.3, cy);
    this.spawnCandy(ch.x + 0.35, ch.z + 0.3, cy);
    this.addPopup(ch.x, ch.z, cy + 14, '宝箱オープン！', '#ffe86e', true);
  }

  private triggerCrystalSwitch(cs: CrystalSwitchState, events: WorldSimEvents): void {
    cs.cooldown = 0.6;
    if (!cs.activated) {
      cs.activated = true;
      this.bridges.eastOpen = true;
      // Reveal hidden Mana Shard #4 on the East Bridge Plaza side!
      const hiddenShard = this.shards.find((s) => s.id === 4);
      if (hiddenShard) hiddenShard.visible = true;
      events.switchTriggered = cs.id;
      events.shakePx = Math.max(events.shakePx, 2.2);
      this.addPopup(cs.x, cs.z, cs.elev * TERRACE_HEIGHT_PX + 14, '魔法橋が出現！', '#8effea', true);
    }
  }

  private isBroken(obj: ThrowableObject): boolean {
    return obj.state === 'broken';
  }

  private breakPot(obj: ThrowableObject, player: PlayerSnapshot, events: WorldSimEvents): void {
    if (obj.state === 'broken') return;
    obj.state = 'broken';
    obj.respawnTimer = obj.respawnSec;
    events.potBreaks.push({ x: obj.x, z: obj.z, y: obj.y });
    if (obj.kind === 'pot' && Math.random() < (player.hp < player.maxHp ? 0.42 : 0.16)) {
      this.spawnCandy(obj.x, obj.z, obj.y);
    }
  }

  private detonateBomb(
    obj: ThrowableObject,
    playerCtrl: PlayerController,
    player: PlayerSnapshot,
    events: WorldSimEvents,
  ): void {
    if (obj.state === 'broken') return;
    obj.state = 'broken';
    obj.respawnTimer = 0;
    const bx = obj.x;
    const bz = obj.z;
    const by = obj.y;
    const blastR = 2.55;

    events.explosions.push({ x: bx, z: bz, y: by });
    events.shakePx = Math.max(events.shakePx, 4.0);
    events.hitstopSec = Math.max(events.hitstopSec, 0.055);
    this.addPopup(bx, bz, by + 10, 'BOOM!', '#ffb84c', true);

    // 1. Blast open Cracked Ruin Rocks!
    for (const cr of this.crackedRocks) {
      if (cr.broken) continue;
      if (Math.hypot(cr.x - bx, cr.z - bz) <= blastR + cr.r) {
        cr.broken = true;
        events.potBreaks.push({ x: cr.x, z: cr.z, y: cr.elev * TERRACE_HEIGHT_PX });
        this.addPopup(cr.x, cr.z, cr.elev * TERRACE_HEIGHT_PX + 12, '岩を破壊！', '#ffe678', false);
      }
    }

    // 2. Toggle Crystal Switches within blast
    for (const cs of this.crystalSwitches) {
      if (Math.hypot(cs.x - bx, cs.z - bz) <= blastR + 0.6) {
        this.triggerCrystalSwitch(cs, events);
      }
    }

    // 3. Heavy AoE blast damage to enemies (breaks armor!)
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.x - bx, e.z - bz) <= blastR + ENEMY_RADIUS && Math.abs(e.groundY - by) < 28) {
        this.damageEnemy(e, 4, bx, bz, true, true, player, events);
        this.throwsHit += 1;
      }
    }

    // 4. Crack & stun Mini-Boss イワゴロン!
    if (this.boss.active && !this.boss.defeated && this.boss.aiState !== 'sleep') {
      if (Math.hypot(this.boss.x - bx, this.boss.z - bz) <= blastR + BOSS_RADIUS && Math.abs(this.boss.groundY - by) < 32) {
        this.hitBossWithThrow(3, bx, bz, events);
        this.throwsHit += 1;
      }
    }

    // 5. Chain reaction on nearby idle/thrown bombs
    for (const other of this.throwables) {
      if (other.id !== obj.id && other.kind === 'bomb' && other.state !== 'broken' && other.state !== 'held') {
        if (Math.hypot(other.x - bx, other.z - bz) <= blastR) {
          other.fuseTimer = Math.min(other.fuseTimer || 0.2, 0.14);
        }
      }
    }

    // Friendly reminder: self-damage only if holding when fuse expires!
    if (Math.hypot(player.x - bx, player.z - bz) < 0.7 && Math.abs(player.y - by) < 16 && obj.fuseTimer <= 0) {
      if (playerCtrl.applyDamage(1, bx, bz)) {
        events.playerDamaged = { x: player.x, z: player.z, amount: 1 };
        this.addPopup(player.x, player.z, player.y + 8, '-1', '#ff7a7a', true);
      }
    }
  }

  private damageEnemy(
    e: EnemyState,
    dmg: number,
    fromX: number,
    fromZ: number,
    isPower: boolean,
    canBreakArmor: boolean,
    player: PlayerSnapshot,
    events: WorldSimEvents,
  ): void {
    const spec = SPECIES_SPECS[e.variant];
    e.awakened = true;

    // Armored Pot-Crab deflects normal sword hits!
    if (e.armored && !canBreakArmor) {
      e.flashTimer = 0.08;
      events.enemyHits.push({
        x: e.x, z: e.z, y: e.groundY + 10, damage: 0, isPower: false, killed: false,
        armorClang: true, armorBroken: false, speciesId: e.variant, displayName: e.displayName,
      });
      this.addPopup(e.x, e.z, e.groundY + 10, 'カキン！', '#c6e6ff', false);
      return;
    }

    let armorBroken = false;
    if (e.armored && canBreakArmor) {
      e.armored = false;
      armorBroken = true;
      this.addPopup(e.x, e.z, e.groundY + 18, '殻が割れた！', '#ffe678', true);
    }

    e.hp = Math.max(0, e.hp - dmg);
    e.flashTimer = 0.16;

    const kx = e.x - fromX;
    const kz = e.z - fromZ;
    const kd = Math.hypot(kx, kz) || 1;
    const kSpd = (isPower ? 7.6 : 5.0) * spec.knockMult;
    e.vx = (kx / kd) * kSpd;
    e.vz = (kz / kd) * kSpd;
    e.hopY = Math.max(e.hopY, spec.floating ? 8 : 3);

    const killed = e.hp <= 0;
    if (killed) {
      e.alive = false;
      e.respawnTimer = 13.0;
      this.defeatedCount += 1;
      if (Math.random() < (player.hp < player.maxHp ? 0.6 : 0.28)) {
        this.spawnCandy(e.x, e.z, e.groundY);
      }
    } else if (e.variant === 'beetle') {
      // Adventure 2 Signature Mechanic: Surviving Beetle curls into a PICKABLE Bowling Shell for 5.5s!
      e.aiState = 'curled';
      e.curledTimer = 5.5;
      e.aiTimer = 0.45;
      e.frame = 3;
      this.addPopup(e.x, e.z, e.groundY + 16, 'もてる！[E]', '#ffe878', false);
    } else {
      e.aiState = 'hurt';
      e.aiTimer = 0.34;
      e.frame = 3;
    }

    this.bumpCombo(e.x, e.z, e.groundY);
    events.enemyHits.push({
      x: e.x, z: e.z, y: e.groundY + 8, damage: dmg, isPower, killed,
      armorClang: false, armorBroken, speciesId: e.variant, displayName: e.displayName,
    });
    this.addPopup(e.x, e.z, e.groundY + 8, isPower ? `${dmg}!` : `${dmg}`, isPower ? '#ffe868' : '#ffffff', isPower);
    events.hitstopSec = Math.max(events.hitstopSec, isPower ? 0.062 : 0.038);
    events.shakePx = Math.max(events.shakePx, isPower ? 2.4 : 1.1);
  }

  private hitBossWithThrow(dmg: number, fromX: number, fromZ: number, events: WorldSimEvents): void {
    const b = this.boss;
    const brokeArmor = b.armored;
    b.armored = false;
    b.aiState = 'stunned';
    b.aiTimer = 3.6;
    b.frame = 4;
    b.vx = 0;
    b.vz = 0;
    b.hopY = 0;
    if (brokeArmor) {
      this.addPopup(b.x, b.z, b.groundY + 34, '装甲ブレイク！気絶！', '#ffe672', true);
    }
    this.damageBoss(dmg, true, events, fromX, fromZ, brokeArmor);
  }

  private damageBoss(
    dmg: number,
    isPower: boolean,
    events: WorldSimEvents,
    _fromX?: number,
    _fromZ?: number,
    armorBroken = false,
  ): void {
    const b = this.boss;
    b.hp = Math.max(0, b.hp - dmg);
    b.flashTimer = 0.18;
    this.bumpCombo(b.x, b.z, b.groundY + 16);

    const killed = b.hp <= 0;
    if (killed) {
      b.defeated = true;
      b.active = false;
      b.aiState = 'defeated';
      this.defeatedCount += 1;
      events.bossDefeated = true;
      this.shockwaves = [];
      // Spawn Grand Mana Relic right in the arena center!
      this.relic.spawned = true;
      this.relic.x = 0;
      this.relic.z = -14.0;
      this.relic.hopY = 18;
      this.relic.vy = 110;
    }

    events.enemyHits.push({
      x: b.x,
      z: b.z,
      y: b.groundY + 16,
      damage: dmg,
      isPower,
      killed,
      armorClang: false,
      armorBroken,
      speciesId: 'boss-golem',
      displayName: '遺跡の番人 イワゴロン',
    });
    this.addPopup(b.x, b.z, b.groundY + 24, isPower ? `${dmg}!` : `${dmg}`, isPower ? '#ffe868' : '#ffffff', true);
    events.hitstopSec = Math.max(events.hitstopSec, killed ? 0.12 : isPower ? 0.075 : 0.045);
    events.shakePx = Math.max(events.shakePx, killed ? 5.0 : isPower ? 3.2 : 1.6);
  }

  private updateEnemies(
    dt: number,
    playerCtrl: PlayerController,
    player: PlayerSnapshot,
    mode: GameMode,
    allowPlay: boolean,
    events: WorldSimEvents,
  ): void {
    for (const e of this.enemies) {
      const spec = SPECIES_SPECS[e.variant];
      if (!e.alive) {
        if (mode === 'free') {
          e.respawnTimer -= dt;
          if (e.respawnTimer <= 0 && Math.hypot(player.x - e.homeX, player.z - e.homeZ) > 4.0) {
            e.alive = true;
            e.hp = e.maxHp;
            e.armored = Boolean(spec.armored);
            e.x = e.homeX;
            e.z = e.homeZ;
            e.groundY = e.homeElev * TERRACE_HEIGHT_PX;
            e.hopY = spec.floating ? 8 : 0;
            e.vx = 0;
            e.vz = 0;
            e.awakened = !spec.disguisedIdle;
            e.aiState = 'idle';
            e.aiTimer = 0.8;
            e.frame = spec.disguisedIdle ? 1 : 0;
          }
        }
        continue;
      }

      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);

      if (e.aiState === 'curled') {
        e.frame = 3;
        e.vx *= Math.exp(-6.5 * dt);
        e.vz *= Math.exp(-6.5 * dt);
        e.x += e.vx * dt;
        e.z += e.vz * dt;
        this.clampEnemyToZone(e);
        e.curledTimer -= dt;
        if (e.curledTimer <= 0) {
          e.aiState = 'idle';
          e.aiTimer = 0.6;
          e.frame = 0;
        }
        continue;
      }

      if (e.aiState === 'hurt') {
        e.aiTimer -= dt;
        e.vx *= Math.exp(-10 * dt);
        e.vz *= Math.exp(-10 * dt);
        e.x += e.vx * dt;
        e.z += e.vz * dt;
        e.hopY = Math.max(spec.floating ? 8 : 0, e.hopY - 22 * dt);
        this.clampEnemyToZone(e);
        if (e.aiTimer <= 0) {
          e.aiState = 'idle';
          e.aiTimer = 0.5;
          e.frame = 0;
        }
      } else if (e.aiState === 'idle') {
        const distP = Math.hypot(player.x - e.x, player.z - e.z);
        const sameElev = Math.abs(player.groundY - e.groundY) < 12;
        e.hopY = spec.floating ? 8 : 0;

        if (spec.disguisedIdle && !e.awakened) {
          e.frame = 1;
          if (allowPlay && sameElev && distP < spec.aggroRange) {
            e.awakened = true;
            e.aiState = 'telegraph';
            e.aiDuration = spec.telegraphSec;
            e.aiTimer = e.aiDuration;
            e.facingRight = player.x >= e.x;
            this.addPopup(e.x, e.z, e.groundY + 12, '!', '#ffea78', false);
          }
        } else {
          e.frame = 0;
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            e.aiState = 'telegraph';
            e.aiDuration = spec.telegraphSec;
            e.aiTimer = e.aiDuration;
            e.frame = 1;
            if (allowPlay && sameElev && distP < spec.aggroRange) {
              e.facingRight = player.x >= e.x;
            }
          }
        }
      } else if (e.aiState === 'telegraph') {
        e.frame = 1;
        e.aiTimer -= dt;
        if (e.aiTimer <= 0) {
          e.aiState = 'hop';
          e.aiDuration = spec.moveSec;
          e.aiTimer = e.aiDuration;
          e.frame = 2;

          const distP = Math.hypot(player.x - e.x, player.z - e.z);
          const distHome = Math.hypot(e.homeX - e.x, e.homeZ - e.z);
          const sameElev = Math.abs(player.groundY - e.groundY) < 12;
          let dirX: number;
          let dirZ: number;
          if (allowPlay && sameElev && distP < spec.aggroRange && distHome < spec.leashRange) {
            dirX = (player.x - e.x) / (distP || 1);
            dirZ = (player.z - e.z) / (distP || 1);
          } else if (distHome > 2.5) {
            dirX = (e.homeX - e.x) / (distHome || 1);
            dirZ = (e.homeZ - e.z) / (distHome || 1);
          } else {
            const ang = Math.random() * Math.PI * 2;
            dirX = Math.cos(ang);
            dirZ = Math.sin(ang);
          }
          e.vx = dirX * spec.moveSpeed;
          e.vz = dirZ * spec.moveSpeed;
          if (Math.abs(e.vx) > 0.1) e.facingRight = e.vx > 0;
        }
      } else if (e.aiState === 'hop') {
        e.frame = 2;
        e.aiTimer -= dt;
        const u = Math.min(1, Math.max(0, 1 - e.aiTimer / e.aiDuration));
        const baseLift = spec.floating ? 8 : 0;
        e.hopY = baseLift + Math.sin(u * Math.PI) * spec.hopHeightPx;
        e.x += e.vx * dt;
        e.z += e.vz * dt;
        this.clampEnemyToZone(e);
        if (e.aiTimer <= 0) {
          e.aiState = 'idle';
          e.aiTimer = spec.idleMin + Math.random() * (spec.idleMax - spec.idleMin);
          e.vx = 0;
          e.vz = 0;
          e.hopY = baseLift;
          e.frame = 0;
        }
      }

      // Contact damage OR Just Dodge counter trigger!
      if (allowPlay && e.aiState !== 'hurt') {
        const enemyY = e.groundY + e.hopY;
        const verticalClear = Math.abs(player.y - enemyY) < 11;
        const contactDist = Math.hypot(player.x - e.x, player.z - e.z);
        if (verticalClear && contactDist < 0.96 && playerCtrl.isJustDodgeWindow()) {
          if (playerCtrl.triggerJustDodge({ kind: 'enemy', enemyId: e.id, x: e.x, z: e.z, y: enemyY })) {
            events.justDodged = { x: player.x, z: player.z, y: player.y };
            this.bumpCombo(player.x, player.z, player.y + 12);
            this.addPopup(player.x, player.z, player.y + 18, 'JUST DODGE!', '#98fff4', true);
          }
        } else if (verticalClear && contactDist < 0.72) {
          if (playerCtrl.applyDamage(1, e.x, e.z)) {
            events.playerDamaged = { x: player.x, z: player.z, amount: 1 };
            events.shakePx = Math.max(events.shakePx, 2.5);
            this.addPopup(player.x, player.z, player.y + 8, '-1', '#ff7a7a', true);
          }
        }
      }
    }
  }

  private clampEnemyToZone(e: EnemyState): void {
    // Keep terrace enemies neatly atop their terrace and meadow enemies out of water/cliffs
    if (e.homeElev === 1) {
      for (const t of TERRACES) {
        if (e.homeX >= t.minX && e.homeX <= t.maxX && e.homeZ >= t.minZ && e.homeZ <= t.maxZ) {
          e.x = Math.max(t.minX + 0.6, Math.min(t.maxX - 0.6, e.x));
          e.z = Math.max(t.minZ + 0.6, Math.min(t.maxZ - 0.6, e.z));
          return;
        }
      }
    } else {
      const info = getTerrainInfo(e.x, e.z, this.bridges);
      if (info.isWater || info.onTerrace) {
        // Gently nudge back toward home
        const dx = e.homeX - e.x;
        const dz = e.homeZ - e.z;
        const d = Math.hypot(dx, dz) || 1;
        e.x += (dx / d) * 0.25;
        e.z += (dz / d) * 0.25;
      }
      e.x = Math.max(PLAYABLE_BOUNDS.minX + 0.6, Math.min(PLAYABLE_BOUNDS.maxX - 0.6, e.x));
      e.z = Math.max(PLAYABLE_BOUNDS.minZ + 0.6, Math.min(PLAYABLE_BOUNDS.maxZ - 0.6, e.z));
    }
  }

  private updateBossAndShockwaves(
    dt: number,
    playerCtrl: PlayerController,
    player: PlayerSnapshot,
    allowPlay: boolean,
    events: WorldSimEvents,
  ): void {
    const b = this.boss;
    if (b.flashTimer > 0) b.flashTimer = Math.max(0, b.flashTimer - dt);

    // Update expanding Shockwave Rings (Jump over them!)
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const w = this.shockwaves[i];
      w.radius += w.speed * dt;
      if (w.radius >= w.maxRadius) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      if (allowPlay && Math.abs(player.groundY - w.elev * TERRACE_HEIGHT_PX) < 10) {
        const dist = Math.hypot(player.x - w.x, player.z - w.z);
        if (Math.abs(dist - w.radius) < 0.52) {
          if (player.airY >= 6) {
            if (!w.jumpedOver) {
              w.jumpedOver = true;
              events.niceJump = true;
              this.bumpCombo(player.x, player.z, player.y + 12);
              this.addPopup(player.x, player.z, player.y + 16, 'NICE JUMP!', '#8effea', false);
            }
          } else if (!w.hitPlayer && playerCtrl.isJustDodgeWindow()) {
            w.hitPlayer = true;
            if (playerCtrl.triggerJustDodge({ kind: 'boss', x: b.x, z: b.z, y: b.groundY + b.hopY })) {
              events.justDodged = { x: player.x, z: player.z, y: player.y };
              this.bumpCombo(player.x, player.z, player.y + 12);
              this.addPopup(player.x, player.z, player.y + 18, 'JUST DODGE!', '#98fff4', true);
            }
          } else if (!w.hitPlayer && Math.abs(dist - w.radius) < 0.42) {
            w.hitPlayer = true;
            if (playerCtrl.applyDamage(1, w.x, w.z)) {
              events.playerDamaged = { x: player.x, z: player.z, amount: 1 };
              events.shakePx = Math.max(events.shakePx, 2.8);
              this.addPopup(player.x, player.z, player.y + 8, '-1', '#ff7a7a', true);
            }
          }
        }
      }
    }

    if (b.defeated) return;

    // Wake Boss when Hero enters the Northern Sanctuary Arena!
    if (b.aiState === 'sleep') {
      b.frame = 0;
      if (allowPlay && player.z < -10.5 && player.y >= 18) {
        b.active = true;
        b.aiState = 'idle';
        b.aiTimer = 1.1;
        events.bossAwakened = true;
        events.shakePx = Math.max(events.shakePx, 3.8);
        this.addPopup(b.x, b.z, b.groundY + 36, 'イワゴロン 目覚めた！', '#ffe672', true);
      }
      return;
    }

    // If player leaves the Sanctuary Arena, boss calms at center
    if (player.z > -9.8) {
      b.aiState = 'idle';
      b.aiTimer = 0.8;
      b.vx = 0;
      b.vz = 0;
      b.hopY = 0;
      b.frame = 0;
      return;
    }

    if (b.aiState === 'stunned') {
      b.frame = 4;
      b.aiTimer -= dt;
      if (b.aiTimer <= 0) {
        b.armored = true;
        b.aiState = 'idle';
        b.aiTimer = 0.9;
        b.frame = 0;
        this.addPopup(b.x, b.z, b.groundY + 32, '装甲復活！', '#d0e4ff', false);
      }
      return;
    }

    if (b.aiState === 'idle') {
      b.frame = 0;
      b.hopY = 0;
      b.aiTimer -= dt;
      if (b.aiTimer <= 0) {
        b.attackPattern = (b.attackPattern + 1) % 2;
        if (b.attackPattern === 1) {
          b.aiState = 'jump-windup';
          b.aiDuration = 0.65;
          b.aiTimer = b.aiDuration;
          b.targetX = Math.max(-5.8, Math.min(5.8, player.x));
          b.targetZ = Math.max(-16.5, Math.min(-11.2, player.z));
          this.addPopup(b.x, b.z, b.groundY + 34, 'ジャンプ衝撃波！', '#ffe478', false);
        } else {
          b.aiState = 'roll-windup';
          b.aiDuration = 0.62;
          b.aiTimer = b.aiDuration;
          const dx = player.x - b.x;
          const dz = player.z - b.z;
          const d = Math.hypot(dx, dz) || 1;
          b.vx = (dx / d) * 6.8;
          b.vz = (dz / d) * 6.8;
          this.addPopup(b.x, b.z, b.groundY + 34, 'ゴロゴロ突進！', '#ffb86c', false);
        }
      }
    } else if (b.aiState === 'jump-windup') {
      b.frame = 1;
      b.aiTimer -= dt;
      if (b.aiTimer <= 0) {
        b.aiState = 'jump-air';
        b.aiDuration = 0.72;
        b.aiTimer = b.aiDuration;
        b.vx = (b.targetX - b.x) / b.aiDuration;
        b.vz = (b.targetZ - b.z) / b.aiDuration;
      }
    } else if (b.aiState === 'jump-air') {
      b.frame = 2;
      b.aiTimer -= dt;
      const u = Math.min(1, Math.max(0, 1 - b.aiTimer / b.aiDuration));
      b.hopY = Math.sin(u * Math.PI) * 34;
      b.x = Math.max(-6.8, Math.min(6.8, b.x + b.vx * dt));
      b.z = Math.max(-17.0, Math.min(-11.0, b.z + b.vz * dt));
      if (b.aiTimer <= 0) {
        b.hopY = 0;
        b.vx = 0;
        b.vz = 0;
        b.aiState = 'idle';
        b.aiTimer = 1.45;
        b.frame = 1;
        events.rockThuds.push({ x: b.x, z: b.z, y: b.groundY });
        events.shakePx = Math.max(events.shakePx, 3.6);
        // Unleash jumpable expanding Shockwave Ring!
        this.shockwaves.push({
          id: this.nextWaveId++,
          x: b.x,
          z: b.z,
          elev: 1,
          radius: 1.0,
          maxRadius: 7.4,
          speed: 4.9,
          hitPlayer: false,
          jumpedOver: false,
        });
      }
    } else if (b.aiState === 'roll-windup') {
      b.frame = 1;
      b.aiTimer -= dt;
      if (b.aiTimer <= 0) {
        b.aiState = 'roll';
        b.aiDuration = 1.05;
        b.aiTimer = b.aiDuration;
      }
    } else if (b.aiState === 'roll') {
      b.frame = 3;
      b.aiTimer -= dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;

      // Crashing into one of the 4 Sanctuary Stone Pillars stuns the Boss!
      let bonkedPillar = false;
      for (const p of this.mapData.arenaPillars) {
        if (Math.hypot(b.x - p.x, b.z - p.z) < BOSS_RADIUS + p.r - 0.1) {
          bonkedPillar = true;
          break;
        }
      }
      if (bonkedPillar) {
        b.vx = 0;
        b.vz = 0;
        b.armored = false;
        b.aiState = 'stunned';
        b.aiTimer = 2.6;
        b.frame = 4;
        events.rockThuds.push({ x: b.x, z: b.z, y: b.groundY });
        events.shakePx = Math.max(events.shakePx, 3.8);
        this.addPopup(b.x, b.z, b.groundY + 34, '柱に激突！チャンス！', '#ffe672', true);
        return;
      }

      // Clamp to Sanctuary Arena
      if (b.x < -7.2 || b.x > 7.2) {
        b.x = Math.max(-7.2, Math.min(7.2, b.x));
        b.vx *= -0.6;
      }
      if (b.z < -17.2 || b.z > -10.8) {
        b.z = Math.max(-17.2, Math.min(-10.8, b.z));
        b.vz *= -0.6;
      }

      if (b.aiTimer <= 0) {
        b.vx = 0;
        b.vz = 0;
        b.aiState = 'idle';
        b.aiTimer = 1.35;
        b.frame = 0;
      }
    }

    // Boss contact damage OR Just Dodge trigger!
    if (allowPlay && b.hopY < 16) {
      const dist = Math.hypot(player.x - b.x, player.z - b.z);
      if (dist < BOSS_RADIUS + 0.58 && player.airY < 14 && playerCtrl.isJustDodgeWindow()) {
        if (playerCtrl.triggerJustDodge({ kind: 'boss', x: b.x, z: b.z, y: b.groundY + b.hopY })) {
          events.justDodged = { x: player.x, z: player.z, y: player.y };
          this.bumpCombo(player.x, player.z, player.y + 12);
          this.addPopup(player.x, player.z, player.y + 18, 'JUST DODGE!', '#98fff4', true);
        }
      } else if (dist < BOSS_RADIUS + 0.35 && player.airY < 14) {
        if (playerCtrl.applyDamage(1, b.x, b.z)) {
          events.playerDamaged = { x: player.x, z: player.z, amount: 1 };
          events.shakePx = Math.max(events.shakePx, 3.0);
          this.addPopup(player.x, player.z, player.y + 8, '-1', '#ff7a7a', true);
        }
      }
    }
  }
}
