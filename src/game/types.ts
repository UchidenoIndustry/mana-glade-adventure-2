export type DirName = 'S' | 'SW' | 'W' | 'NW' | 'N' | 'NE' | 'E' | 'SE';

export const DIR_NAMES: readonly DirName[] = [
  'S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE',
] as const;

export type AvatarVariant = 'hero' | 'base' | 'partmap';
export type CameraPreset = 'standard' | 'cinematic' | 'classic';
export type GameMode = 'adventure' | 'free';
export type GamePhase = 'title' | 'playing' | 'paused' | 'clearing' | 'clear' | 'defeat';
export type ClearRank = 'S' | 'A' | 'B' | 'C';

export const TERRACE_HEIGHT_PX = 24;

export interface RectArea {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface TerraceDef extends RectArea {
  id: 'sanctuary' | 'west' | 'east';
}

export interface RampDef extends RectArea {
  id: string;
  axis: 'x' | 'z'; // axis along which height interpolates
  lowCoord: number;
  highCoord: number;
  lowY: number;
  highY: number;
  requiresBridge?: 'sanctuary' | 'east';
}

export interface StepStoneDef {
  x: number;
  z: number;
  r: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
  elev: 0 | 1;
  kind: 'tree' | 'pillar' | 'lantern' | 'sign' | 'bomb-bush';
}

export type PropKind =
  | 'tree-mana'
  | 'tree-blossom'
  | 'lantern'
  | 'signpost'
  | 'ruin-pillar'
  | 'flower-0'
  | 'flower-1'
  | 'flower-2';

export interface PropPlacement {
  kind: PropKind;
  x: number;
  z: number;
  elev?: 0 | 1;
  colliderR?: number;
  sway?: boolean;
  signText?: string;
}

export interface CuttablePlacement {
  kind: 'grass' | 'bush' | 'bush-berry';
  x: number;
  z: number;
  elev?: 0 | 1;
  colliderR?: number;
}

export interface CuttableState {
  id: number;
  kind: 'grass' | 'bush' | 'bush-berry';
  x: number;
  z: number;
  elev: 0 | 1;
  colliderR: number;
  cut: boolean;
  regrowTimer: number;
  lastHitSlashId: number;
}

export type ThrowableKind = 'pot' | 'rock' | 'bomb' | 'beetle-shell';

export interface ThrowableSpawn {
  kind: 'pot' | 'rock' | 'bomb';
  x: number;
  z: number;
  elev?: 0 | 1;
  respawnSec?: number;
  bushId?: number;
}

export interface ThrowableObject {
  id: number;
  kind: ThrowableKind;
  homeX: number;
  homeZ: number;
  homeElev: 0 | 1;
  x: number;
  z: number;
  y: number; // height in logical pixels above 0
  vx: number;
  vz: number;
  vy: number; // px/sec
  state: 'idle' | 'held' | 'thrown' | 'broken';
  fuseTimer: number; // used by bomb (>0 counts down)
  rollTimer: number; // used by thrown beetle-shell
  respawnTimer: number;
  respawnSec: number;
  bushId?: number;
  hitEntityIds: number[];
  spinPhase: number;
}

export interface BombBushState {
  id: number;
  x: number;
  z: number;
  elev: 0 | 1;
  hasFruit: boolean;
  regrowTimer: number;
}

export interface BounceShroomState {
  id: number;
  x: number;
  z: number;
  elev: 0 | 1;
  animTimer: number; // >0 plays squash -> boing frames
}

export interface FloorSwitchState {
  id: string;
  x: number;
  z: number;
  elev: 0 | 1;
  pressed: boolean;
  lockedByWeight: boolean;
}

export interface CrystalSwitchState {
  id: string;
  x: number;
  z: number;
  elev: 0 | 1;
  activated: boolean;
  cooldown: number;
  lastHitSlashId: number;
}

export interface CrackedRockState {
  id: number;
  x: number;
  z: number;
  elev: 0 | 1;
  r: number;
  broken: boolean;
}

export interface ChestState {
  id: number;
  x: number;
  z: number;
  elev: 0 | 1;
  opened: boolean;
  areaName: string;
}

export type SealKind = 'wind' | 'earth' | 'flame';

export interface SealItem {
  id: SealKind;
  index: 0 | 1 | 2;
  name: string;
  x: number;
  z: number;
  elev: 0 | 1;
  collected: boolean;
  lockedBySwitchId?: string;
}

export interface ShardItem {
  id: number;
  x: number;
  z: number;
  elev: 0 | 1;
  collected: boolean;
  visible: boolean;
  phaseOffset: number;
  areaName: string;
}

export interface GrandRelicState {
  x: number;
  z: number;
  elev: 1;
  spawned: boolean;
  collected: boolean;
  hopY: number;
  vy: number;
}

export type EnemyVariant = 'acorn' | 'shroom' | 'beetle' | 'frog' | 'wisp' | 'potcrab';
export type GuideSpeciesId = EnemyVariant | 'boss-golem';

export interface EnemySpawn {
  variant: EnemyVariant;
  x: number;
  z: number;
  elev?: 0 | 1;
}

export interface EnemyState {
  id: number;
  variant: EnemyVariant;
  displayName: string;
  homeX: number;
  homeZ: number;
  homeElev: 0 | 1;
  x: number;
  z: number;
  groundY: number;
  hopY: number;
  vx: number;
  vz: number;
  facingRight: boolean;
  hp: number;
  maxHp: number;
  armored: boolean; // true for Pot-Crab until cracked by throw/bomb!
  alive: boolean;
  awakened: boolean;
  curledTimer: number; // >0 for Beetle curled into pickable shell!
  respawnTimer: number;
  aiState: 'idle' | 'telegraph' | 'hop' | 'hurt' | 'curled';
  aiTimer: number;
  aiDuration: number;
  frame: 0 | 1 | 2 | 3;
  flashTimer: number;
  lastHitSlashId: number;
}

export interface ShockwaveRing {
  id: number;
  x: number;
  z: number;
  elev: 0 | 1;
  radius: number;
  maxRadius: number;
  speed: number;
  hitPlayer: boolean;
  jumpedOver: boolean;
}

export interface BossGolemState {
  active: boolean;
  defeated: boolean;
  x: number;
  z: number;
  groundY: number;
  hopY: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  armored: boolean;
  aiState: 'sleep' | 'idle' | 'jump-windup' | 'jump-air' | 'roll-windup' | 'roll' | 'stunned' | 'defeated';
  aiTimer: number;
  aiDuration: number;
  attackPattern: number;
  frame: 0 | 1 | 2 | 3 | 4;
  flashTimer: number;
  lastHitSlashId: number;
  targetX: number;
  targetZ: number;
}

export interface PickupDrop {
  id: number;
  kind: 'candy';
  x: number;
  z: number;
  groundY: number;
  hopY: number;
  vx: number;
  vz: number;
  vy: number;
  age: number;
  collected: boolean;
}

export interface FloatingPopup {
  x: number;
  z: number;
  y: number;
  text: string;
  color: string;
  isBig: boolean;
  age: number;
  maxAge: number;
}

export interface InputState {
  moveX: number;
  moveZ: number;
  dash: boolean;
  attackPressed: boolean;
  attackHeld: boolean;    // Hold for 360° Charge Spin Slash (回転斬り)!
  jumpPressed: boolean;
  actionPressed: boolean; // Grab / Lift / Throw / Interact
  rollPressed: boolean;   // Dodge Roll
}

export type PlungePhase = 'none' | 'windup' | 'dive' | 'impact';
export type AttackKind = 'normal' | 'plunge' | 'spin' | 'roll-strike' | 'dash-thrust' | 'just-counter';

export interface JustDodgeTarget {
  kind: 'enemy' | 'boss';
  enemyId?: number;
  x: number;
  z: number;
  y: number;
}

export interface AttackSnapshot {
  active: boolean;
  kind: AttackKind;
  frame: number;
  progress: number;
  dirIndex: number;
  isPowerStrike: boolean;
  isAirSlash: boolean;
  plungePhase: PlungePhase;
  slashId: number;
}

export interface PlayerSnapshot {
  x: number;
  z: number;
  y: number;        // total vertical height in logical pixels (groundY + airOffset)
  groundY: number;  // terrain height beneath player (0..24)
  airY: number;     // height above groundY (>= 0)
  vy: number;
  grounded: boolean;
  vx: number;
  vz: number;
  speed: number;
  dirIndex: number;
  dirName: DirName;
  isMoving: boolean;
  isDashing: boolean;
  walkFrame: number;
  jumpFrame: 0 | 1 | 2;
  landingSquashTimer: number;
  rolling: boolean;
  rollFrame: 0 | 1 | 2 | 3;
  carryingId: number | null;
  carryingKind: ThrowableKind | null;
  grabAnimTimer: number;
  throwAnimTimer: number;
  throwFrame: 0 | 1 | 2 | 3;
  stepEvent: boolean;
  jumpStarted: boolean;
  landedEvent: boolean;
  rollStarted: boolean;
  waterSplashEvent: boolean;
  attackStarted: boolean;
  attackKind: AttackKind;
  attackIsPower: boolean;
  plungeImpactEvent: boolean;
  spinCharge: number;        // 0..1 while holding attack for 360° Spin Slash
  spinChargeJustReady: boolean;
  justDodgeBuffTimer: number; // >0 glowing counter aura after Just Dodge!
  justDodgeTarget: JustDodgeTarget | null;
  gaugeJustReady: boolean;
  chargeGauge: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  hurtFlashTimer: number;
  attack: AttackSnapshot;
}

export interface BridgeState {
  sanctuaryOpen: boolean;
  eastOpen: boolean;
}
