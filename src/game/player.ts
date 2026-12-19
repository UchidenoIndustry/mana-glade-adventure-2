import { dirIndexToName, dirIndexToVector, isDiagonalDir, vectorToDirIndex } from './direction';
import {
  PLAYABLE_BOUNDS,
  PLAYER_SPAWN,
  RAMPS,
  SE_ALCOVE_WALLS,
  TERRACES,
  getTerrainInfo,
} from './worldMap';
import type {
  AttackKind,
  BridgeState,
  CircleCollider,
  CrackedRockState,
  CuttableState,
  InputState,
  JustDodgeTarget,
  PlayerSnapshot,
  PlungePhase,
  ThrowableKind,
} from './types';

const PLAYER_RADIUS = 0.40;
const EFFECTIVE_STRIDE_PER_FRAME = 0.24;
const EFFECTIVE_RUN_STRIDE_PER_FRAME = 0.38;
const SPEED_WALK = 2.95;
const SPEED_DASH = 5.90; // +20% faster sprint to match the bold forward-lean run pose!
const SPEED_ROLL = 6.80;
const DIAGONAL_GRACE_SEC = 0.065;

// Jump & Vertical Physics (logical pixels)
const GRAVITY_PX = 540;
const JUMP_VEL_NORMAL = 154;  // ~22px peak height — hops streams, shockwaves, stepping stones!
const JUMP_VEL_CARRY = 136;   // ~17px peak — weighty carry jump!
const JUMP_VEL_BOUNCE = 232;  // ~50px peak — Bounce Mushroom launches effortlessly onto 24px High Terraces!
const COYOTE_SEC = 0.11;
const JUMP_BUFFER_SEC = 0.13;

// Sword, Spin Slash, Roll/Dash Derivatives, Jump Plunge, Just Dodge & Carry timings
const ATTACK_DURATION_SEC = 0.24;
const ATTACK_DURATION_SPIN_SEC = 0.38;
const ATTACK_DURATION_ROLL_STRIKE_SEC = 0.27;
const ATTACK_DURATION_DASH_THRUST_SEC = 0.25;
const ATTACK_DURATION_JUST_COUNTER_SEC = 0.28;
const SPIN_HOLD_DELAY_SEC = 0.16;
const SPIN_CHARGE_TIME_SEC = 0.56;
const POST_ROLL_STRIKE_WINDOW_SEC = 0.26;
const JUST_DODGE_WINDOW_SEC = 0.19;
const JUST_DODGE_BUFF_SEC = 2.4;
const PLUNGE_WINDUP_SEC = 0.085;
const PLUNGE_IMPACT_SEC = 0.22;
const PLUNGE_DIVE_VEL = -350;
const CHARGE_REFILL_SEC = 0.72;
const ROLL_DURATION_SEC = 0.34;
const ROLL_COOLDOWN_SEC = 0.50;
const GRAB_ANIM_SEC = 0.16;
const THROW_ANIM_SEC = 0.22;
const INVULN_DURATION_SEC = 1.05;
export const PLAYER_MAX_HP = 10;

export class PlayerController {
  public x = PLAYER_SPAWN.x;
  public z = PLAYER_SPAWN.z;
  public y = 0; // vertical height in logical px above 0
  public groundY = 0;
  public vy = 0;
  public grounded = true;

  public vx = 0;
  public vz = 0;
  public dirIndex = 4; // Face North toward Echo Ruins Plaza on start!
  public isMoving = false;
  public isDashing = false;
  public walkFrame = 0;

  public hp = PLAYER_MAX_HP;
  public readonly maxHp = PLAYER_MAX_HP;
  public chargeGauge = 1.0;
  public invulnTimer = 0;
  public hurtFlashTimer = 0;

  // Carry / Grab / Throw state (synchronized with WorldSim)
  public carryingId: number | null = null;
  public carryingKind: ThrowableKind | null = null;
  private grabAnimTimer = 0;
  private throwAnimTimer = 0;

  // Jump feel timers
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private landingSquashTimer = 0;

  // Dodge Roll & Just-Dodge Counter state
  private rollTimer = 0;
  private rollCooldown = 0;
  private rollDirIndex = 4;
  private postRollWindow = 0;
  private rollStrikeQueued = false;
  private justDodgeTriggeredThisRoll = false;
  private justDodgeBuffTimer = 0;
  private justDodgeTarget: JustDodgeTarget | null = null;
  private counterDirX = 0;
  private counterDirZ = 0;
  private counterLungeSpeed = 0;
  private wasDashingRecently = 0;

  // Safe dry-land anchor for gentle water splash recovery
  private safeX = PLAYER_SPAWN.x;
  private safeZ = PLAYER_SPAWN.z;
  private safeY = 0;

  private knockVx = 0;
  private knockVz = 0;

  private attackTimer = 0;
  private attackDuration = ATTACK_DURATION_SEC;
  private attackKind: AttackKind = 'normal';
  private attackDirIndex = 4;
  private attackIsPower = false;
  private attackIsAir = false;
  private attackHoldTimer = 0;
  private spinCharge = 0;
  private plungePhase: PlungePhase = 'none';
  private plungeTimer = 0;
  private slashId = 0;

  private walkDistance = 0;
  private lastStepFrame = -1;
  private lastDiagDir = -1;
  private diagGraceTimer = 0;

  public reset(): void {
    this.x = PLAYER_SPAWN.x;
    this.z = PLAYER_SPAWN.z;
    this.y = 0;
    this.groundY = 0;
    this.vy = 0;
    this.grounded = true;
    this.vx = 0;
    this.vz = 0;
    this.knockVx = 0;
    this.knockVz = 0;
    this.dirIndex = 4; // Face North toward Echo Plaza!
    this.isMoving = false;
    this.isDashing = false;
    this.walkFrame = 0;
    this.hp = this.maxHp;
    this.chargeGauge = 1.0;
    this.invulnTimer = 0;
    this.hurtFlashTimer = 0;
    this.carryingId = null;
    this.carryingKind = null;
    this.grabAnimTimer = 0;
    this.throwAnimTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.landingSquashTimer = 0;
    this.rollTimer = 0;
    this.rollCooldown = 0;
    this.rollDirIndex = 4;
    this.postRollWindow = 0;
    this.rollStrikeQueued = false;
    this.justDodgeTriggeredThisRoll = false;
    this.justDodgeBuffTimer = 0;
    this.justDodgeTarget = null;
    this.counterDirX = 0;
    this.counterDirZ = 0;
    this.counterLungeSpeed = 0;
    this.wasDashingRecently = 0;
    this.safeX = PLAYER_SPAWN.x;
    this.safeZ = PLAYER_SPAWN.z;
    this.safeY = 0;
    this.attackTimer = 0;
    this.attackDuration = ATTACK_DURATION_SEC;
    this.attackKind = 'normal';
    this.attackDirIndex = 4;
    this.attackIsPower = false;
    this.attackIsAir = false;
    this.attackHoldTimer = 0;
    this.spinCharge = 0;
    this.plungePhase = 'none';
    this.plungeTimer = 0;
    this.slashId = 0;
    this.walkDistance = 0;
    this.lastStepFrame = -1;
    this.lastDiagDir = -1;
    this.diagGraceTimer = 0;
  }

  public startCarry(objId: number, kind: ThrowableKind): void {
    this.carryingId = objId;
    this.carryingKind = kind;
    this.grabAnimTimer = GRAB_ANIM_SEC;
    this.throwAnimTimer = 0;
    this.attackTimer = 0;
    this.attackHoldTimer = 0;
    this.spinCharge = 0;
  }

  public finishThrow(): void {
    this.carryingId = null;
    this.carryingKind = null;
    this.grabAnimTimer = 0;
    this.throwAnimTimer = THROW_ANIM_SEC;
  }

  public dropCarry(): void {
    this.carryingId = null;
    this.carryingKind = null;
    this.grabAnimTimer = 0;
  }

  public triggerBounceLaunch(): void {
    this.vy = JUMP_VEL_BOUNCE;
    this.grounded = false;
    this.coyoteTimer = 0;
    this.landingSquashTimer = 0;
    this.rollTimer = 0;
    this.rollStrikeQueued = false;
    this.attackHoldTimer = 0;
    this.spinCharge = 0;
    this.plungePhase = 'none';
    this.plungeTimer = 0;
  }

  public isRollInvulnerable(): boolean {
    return this.rollTimer > 0.06;
  }

  public isJustDodgeWindow(): boolean {
    return this.rollTimer > ROLL_DURATION_SEC - JUST_DODGE_WINDOW_SEC && !this.justDodgeTriggeredThisRoll;
  }

  public getJustDodgeTarget(): JustDodgeTarget | null {
    return this.justDodgeBuffTimer > 0 ? this.justDodgeTarget : null;
  }

  public syncJustDodgeTargetPos(x: number, z: number, y: number): void {
    if (!this.justDodgeTarget) return;
    this.justDodgeTarget.x = x;
    this.justDodgeTarget.z = z;
    this.justDodgeTarget.y = y;
  }

  public clearJustDodgeTarget(): void {
    this.justDodgeTarget = null;
  }

  /** Called by WorldSim when an enemy/boss/shockwave overlaps Hero during the Just Dodge timing window! */
  public triggerJustDodge(target?: JustDodgeTarget): boolean {
    if (!this.isJustDodgeWindow()) return false;
    this.justDodgeTriggeredThisRoll = true;
    this.chargeGauge = 1.0;
    this.invulnTimer = Math.max(this.invulnTimer, 0.55);
    this.justDodgeBuffTimer = JUST_DODGE_BUFF_SEC;
    this.justDodgeTarget = target ? { ...target } : null;
    this.postRollWindow = Math.max(this.postRollWindow, 0.42);
    return true;
  }

  public applyDamage(amount: number, fromX: number, fromZ: number): boolean {
    if (this.invulnTimer > 0 || this.isRollInvulnerable() || this.hp <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = INVULN_DURATION_SEC;
    this.hurtFlashTimer = 0.16;
    this.rollStrikeQueued = false;
    this.attackHoldTimer = 0;
    this.spinCharge = 0;
    this.justDodgeBuffTimer = 0;
    this.justDodgeTarget = null;
    const dx = this.x - fromX;
    const dz = this.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    this.knockVx = (dx / d) * 6.4;
    this.knockVz = (dz / d) * 6.4;
    if (this.grounded) {
      this.vy = 55;
      this.grounded = false;
    }
    return true;
  }

  public heal(amount: number): number {
    const prev = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    return this.hp - prev;
  }

  public update(
    dt: number,
    input: InputState,
    staticColliders: readonly CircleCollider[],
    cuttables: readonly CuttableState[],
    crackedRocks: readonly CrackedRockState[],
    bridges: BridgeState,
    allowMove: boolean,
  ): PlayerSnapshot {
    let stepEvent = false;
    let jumpStarted = false;
    let landedEvent = false;
    let rollStarted = false;
    let waterSplashEvent = false;
    let attackStarted = false;
    let plungeImpactEvent = false;
    let spinChargeJustReady = false;
    let gaugeJustReady = false;

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.hurtFlashTimer > 0) this.hurtFlashTimer = Math.max(0, this.hurtFlashTimer - dt);
    if (this.landingSquashTimer > 0) this.landingSquashTimer = Math.max(0, this.landingSquashTimer - dt);
    if (this.rollCooldown > 0) this.rollCooldown = Math.max(0, this.rollCooldown - dt);
    if (this.postRollWindow > 0) this.postRollWindow = Math.max(0, this.postRollWindow - dt);
    if (this.justDodgeBuffTimer > 0) {
      this.justDodgeBuffTimer = Math.max(0, this.justDodgeBuffTimer - dt);
      if (this.justDodgeBuffTimer <= 0) this.justDodgeTarget = null;
    }
    if (this.wasDashingRecently > 0) this.wasDashingRecently = Math.max(0, this.wasDashingRecently - dt);
    if (this.grabAnimTimer > 0) this.grabAnimTimer = Math.max(0, this.grabAnimTimer - dt);
    if (this.throwAnimTimer > 0) this.throwAnimTimer = Math.max(0, this.throwAnimTimer - dt);

    if (this.isDashing && this.grounded && this.carryingId === null) {
      this.wasDashingRecently = 0.11;
    }

    // Refill 0% -> 100% power gauge smoothly when not attacking
    if (this.attackTimer <= 0 && this.plungePhase === 'none' && this.chargeGauge < 1.0) {
      const prev = this.chargeGauge;
      this.chargeGauge = Math.min(1.0, this.chargeGauge + dt / CHARGE_REFILL_SEC);
      if (prev < 1.0 && this.chargeGauge >= 1.0) {
        gaugeJustReady = true;
      }
    }

    // Jump input buffering & coyote time
    if (allowMove && input.jumpPressed) {
      this.jumpBufferTimer = JUMP_BUFFER_SEC;
    } else if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.grounded) {
      this.coyoteTimer = COYOTE_SEC;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Execute Jump! (Works while standing, walking, dashing, AND carrying objects!)
    if (allowMove && this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && this.rollTimer <= 0 && this.plungePhase === 'none') {
      this.vy = this.carryingId !== null ? JUMP_VEL_CARRY : JUMP_VEL_NORMAL;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.landingSquashTimer = 0;
      jumpStarted = true;
      // Extra crisp forward burst when dash-jumping (kept under Sanctuary Moat width so 3-Seal bridge still matters!)
      const mLen = Math.hypot(input.moveX, input.moveZ);
      if (input.dash && mLen > 0.01 && this.carryingId === null) {
        this.vx = (input.moveX / mLen) * (SPEED_DASH * 1.02);
        this.vz = (input.moveZ / mLen) * (SPEED_DASH * 1.02);
      }
    }

    // Execute 8-way Dodge Roll! (Quick invulnerable somersault when empty-handed & grounded!)
    if (
      allowMove &&
      input.rollPressed &&
      this.rollTimer <= 0 &&
      this.rollCooldown <= 0 &&
      this.grounded &&
      this.attackTimer <= 0 &&
      this.plungePhase === 'none' &&
      this.carryingId === null
    ) {
      if (Math.hypot(input.moveX, input.moveZ) > 0.01) {
        this.dirIndex = vectorToDirIndex(input.moveX, input.moveZ);
      }
      this.rollDirIndex = this.dirIndex;
      this.rollTimer = ROLL_DURATION_SEC;
      this.rollCooldown = ROLL_COOLDOWN_SEC;
      this.rollStrikeQueued = false;
      this.justDodgeTriggeredThisRoll = false;
      this.attackHoldTimer = 0;
      this.spinCharge = 0;
      rollStarted = true;
    }

    // Input buffer for Roll-Strike: pressing Attack at ANY point during a Dodge Roll queues Roll-Strike!
    if (allowMove && this.rollTimer > 0 && input.attackPressed && this.carryingId === null) {
      this.rollStrikeQueued = true;
    }
    if (!this.grounded || this.carryingId !== null || (this.rollTimer <= 0 && this.postRollWindow <= 0)) {
      this.rollStrikeQueued = false;
    }

    // Trigger Attack: Jump Plunge | Just Counter (auto-aim blitz!) | Roll-Strike | Dash-Thrust | Ground Slash!
    const canCancelRollIntoStrike = this.rollTimer > 0 && this.rollTimer <= 0.11;
    const wantsBufferedRollStrike =
      this.rollStrikeQueued && (canCancelRollIntoStrike || (this.rollTimer <= 0 && this.postRollWindow > 0));
    if (
      allowMove &&
      (input.attackPressed || wantsBufferedRollStrike) &&
      this.attackTimer <= 0 &&
      this.plungePhase === 'none' &&
      (this.rollTimer <= 0 || canCancelRollIntoStrike) &&
      this.carryingId === null
    ) {
      const hadJustDodgeBuff = this.justDodgeBuffTimer > 0;
      const counterTarget = hadJustDodgeBuff ? this.justDodgeTarget : null;

      if (Math.hypot(input.moveX, input.moveZ) > 0.01) {
        this.dirIndex = vectorToDirIndex(input.moveX, input.moveZ);
      }
      this.attackDirIndex = this.dirIndex;
      this.attackIsPower = this.chargeGauge >= 0.99 || hadJustDodgeBuff;
      this.chargeGauge = 0;
      this.justDodgeBuffTimer = 0;
      this.justDodgeTarget = null;
      this.rollStrikeQueued = false;
      this.attackHoldTimer = 0;
      this.spinCharge = 0;
      this.slashId += 1;
      attackStarted = true;

      if (!this.grounded) {
        // Jump Plunge / Helm-Breaker Cleave (斬り落とし)!
        this.attackKind = 'plunge';
        this.attackIsAir = true;
        this.plungePhase = 'windup';
        this.plungeTimer = PLUNGE_WINDUP_SEC;
        this.vy = Math.max(this.vy, 56);
      } else if (hadJustDodgeBuff) {
        // JUST COUNTER! Auto-turn & high-speed blitz directly toward the dodged attacker!
        this.rollTimer = 0;
        this.postRollWindow = 0;
        this.attackKind = 'just-counter';
        this.attackIsAir = false;
        this.attackIsPower = true;
        this.attackDuration = ATTACK_DURATION_JUST_COUNTER_SEC;
        this.attackTimer = ATTACK_DURATION_JUST_COUNTER_SEC;
        this.invulnTimer = Math.max(this.invulnTimer, 0.34); // Invulnerable through the counter flash!

        if (counterTarget) {
          const tdx = counterTarget.x - this.x;
          const tdz = counterTarget.z - this.z;
          const tDist = Math.hypot(tdx, tdz);
          if (tDist > 0.05 && tDist <= 9.0) {
            this.dirIndex = vectorToDirIndex(tdx, tdz);
            this.attackDirIndex = this.dirIndex;
            this.counterDirX = tdx / tDist;
            this.counterDirZ = tdz / tDist;
            const stopPad = counterTarget.kind === 'boss' ? 1.55 : 0.92;
            const travel = Math.max(0, Math.min(4.8, tDist - stopPad));
            // Close the exact gap briskly during the first ~0.12s of the counter!
            this.counterLungeSpeed = Math.max(5.2, Math.min(20.0, travel / 0.11));
          } else {
            const [fx, fz] = dirIndexToVector(this.attackDirIndex);
            this.counterDirX = fx;
            this.counterDirZ = fz;
            this.counterLungeSpeed = 6.2;
          }
        } else {
          const [fx, fz] = dirIndexToVector(this.attackDirIndex);
          this.counterDirX = fx;
          this.counterDirZ = fz;
          this.counterLungeSpeed = 6.2;
        }
      } else if (canCancelRollIntoStrike || this.postRollWindow > 0 || wantsBufferedRollStrike) {
        // Derivative 1: Roll-Strike (ローリング斬り)!
        this.rollTimer = 0;
        this.postRollWindow = 0;
        this.attackKind = 'roll-strike';
        this.attackIsAir = false;
        this.attackDuration = ATTACK_DURATION_ROLL_STRIKE_SEC;
        this.attackTimer = ATTACK_DURATION_ROLL_STRIKE_SEC;
      } else if ((this.isDashing || this.wasDashingRecently > 0) && Math.hypot(this.vx, this.vz) > 3.8) {
        // Derivative 2: Dash-Thrust (ダッシュ突き)!
        this.wasDashingRecently = 0;
        this.attackKind = 'dash-thrust';
        this.attackIsAir = false;
        this.attackDuration = ATTACK_DURATION_DASH_THRUST_SEC;
        this.attackTimer = ATTACK_DURATION_DASH_THRUST_SEC;
      } else {
        // Standard crisp 8-way Sword Slash
        this.attackKind = 'normal';
        this.attackIsAir = false;
        this.attackDuration = ATTACK_DURATION_SEC;
        this.attackTimer = ATTACK_DURATION_SEC;
      }
    }

    // Hold-Charge 360° Spin Slash (回転斬り): Hold attack button -> Charge -> Release!
    if (
      allowMove &&
      input.attackHeld &&
      this.grounded &&
      this.carryingId === null &&
      this.throwAnimTimer <= 0 &&
      this.rollTimer <= 0 &&
      this.plungePhase === 'none'
    ) {
      this.attackHoldTimer += dt;
      if (this.attackHoldTimer >= SPIN_HOLD_DELAY_SEC && this.attackTimer <= 0) {
        const prevCharge = this.spinCharge;
        this.spinCharge = Math.min(1.0, this.spinCharge + dt / SPIN_CHARGE_TIME_SEC);
        if (prevCharge < 1.0 && this.spinCharge >= 1.0) {
          spinChargeJustReady = true;
        }
      }
    } else {
      if (
        allowMove &&
        !input.attackHeld &&
        this.spinCharge >= 1.0 &&
        this.grounded &&
        this.carryingId === null &&
        this.rollTimer <= 0 &&
        this.plungePhase === 'none' &&
        this.attackTimer <= 0
      ) {
        // Unleash 360° Spin Slash (回転斬り)!
        this.attackKind = 'spin';
        this.attackIsAir = false;
        this.attackDirIndex = this.dirIndex;
        this.attackDuration = ATTACK_DURATION_SPIN_SEC;
        this.attackTimer = ATTACK_DURATION_SPIN_SEC;
        this.attackIsPower = this.chargeGauge >= 0.72 || this.justDodgeBuffTimer > 0;
        this.chargeGauge = 0;
        this.justDodgeBuffTimer = 0;
        this.slashId += 1;
        attackStarted = true;
      }
      this.attackHoldTimer = 0;
      this.spinCharge = 0;
    }

    // Advance Ground/Spin/Derivative Slash OR 3-Stage Jump Plunge Slash
    let atkFrame = 0;
    let atkProgress = 0;
    if (this.plungePhase === 'windup') {
      this.plungeTimer = Math.max(0, this.plungeTimer - dt);
      atkFrame = 0;
      atkProgress = 0.15;
      if (this.plungeTimer <= 0) {
        this.plungePhase = 'dive';
        this.vy = PLUNGE_DIVE_VEL;
      }
    } else if (this.plungePhase === 'dive') {
      atkFrame = 1;
      atkProgress = 0.50;
      this.vy = Math.min(this.vy, PLUNGE_DIVE_VEL);
    } else if (this.plungePhase === 'impact') {
      this.plungeTimer = Math.max(0, this.plungeTimer - dt);
      const p = 1 - this.plungeTimer / PLUNGE_IMPACT_SEC;
      atkFrame = p < 0.62 ? 2 : 3;
      atkProgress = 0.6 + p * 0.4;
      if (this.plungeTimer <= 0) {
        this.plungePhase = 'none';
      }
    } else if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      atkProgress = 1 - this.attackTimer / Math.max(0.05, this.attackDuration);
      if (this.attackKind === 'spin') {
        atkFrame = atkProgress < 0.12 ? 0 : atkProgress < 0.86 ? 2 : 3;
      } else {
        if (atkProgress < 0.18) atkFrame = 0;
        else if (atkProgress < 0.50) atkFrame = 1;
        else if (atkProgress < 0.80) atkFrame = 2;
        else atkFrame = 3;
      }
    }

    const isAttacking = this.attackTimer > 0 || this.plungePhase !== 'none';

    const wasRolling = this.rollTimer > 0;
    const isRolling = this.rollTimer > 0;
    let rollFrame: 0 | 1 | 2 | 3 = 0;
    if (isRolling) {
      this.rollTimer = Math.max(0, this.rollTimer - dt);
      const rp = 1 - this.rollTimer / ROLL_DURATION_SEC;
      rollFrame = rp < 0.22 ? 0 : rp < 0.52 ? 1 : rp < 0.80 ? 2 : 3;
      if (wasRolling && this.rollTimer <= 0) {
        this.postRollWindow = Math.max(this.postRollWindow, POST_ROLL_STRIKE_WINDOW_SEC);
      }
    }

    // Horizontal velocity control
    const rawX = allowMove && !isRolling && !isAttacking ? input.moveX : 0;
    const rawZ = allowMove && !isRolling && !isAttacking ? input.moveZ : 0;
    const len = Math.hypot(rawX, rawZ);

    if (isRolling) {
      const [rx, rz] = dirIndexToVector(this.rollDirIndex);
      const rp = 1 - this.rollTimer / ROLL_DURATION_SEC;
      const spd = rp < 0.78 ? SPEED_ROLL : SPEED_ROLL * 0.45;
      this.vx = rx * spd;
      this.vz = rz * spd;
      this.isMoving = false;
      this.isDashing = false;
    } else if (this.plungePhase !== 'none') {
      const [fx, fz] = dirIndexToVector(this.attackDirIndex);
      const plungeSpd = this.plungePhase === 'dive' ? 2.5 : this.plungePhase === 'windup' ? 1.2 : 0;
      const damp = 1 - Math.exp(-18 * dt);
      this.vx += (fx * plungeSpd - this.vx) * damp;
      this.vz += (fz * plungeSpd - this.vz) * damp;
      this.isMoving = false;
      this.isDashing = false;
    } else if (isAttacking && this.grounded) {
      const [fx, fz] = dirIndexToVector(this.attackDirIndex);
      let lungeSpeed = 0;
      if (this.attackKind === 'spin') {
        // Gentle controllable drift during 360° Spin Slash!
        const sLen = allowMove ? Math.hypot(input.moveX, input.moveZ) : 0;
        if (sLen > 0.01) {
          this.vx += ((input.moveX / sLen) * 1.45 - this.vx) * (1 - Math.exp(-14 * dt));
          this.vz += ((input.moveZ / sLen) * 1.45 - this.vz) * (1 - Math.exp(-14 * dt));
        } else {
          this.vx *= Math.exp(-16 * dt);
          this.vz *= Math.exp(-16 * dt);
        }
      } else if (this.attackKind === 'just-counter') {
        // High-speed snap blitz along the exact target vector, then crisp brake on strike!
        const spd = atkProgress < 0.44 ? this.counterLungeSpeed : 0.4;
        const damp = 1 - Math.exp(-26 * dt);
        this.vx += (this.counterDirX * spd - this.vx) * damp;
        this.vz += (this.counterDirZ * spd - this.vz) * damp;
      } else {
        if (this.attackKind === 'dash-thrust') {
          lungeSpeed = atkProgress < 0.56 ? (this.attackIsPower ? 7.0 : 6.0) : 0.8;
        } else if (this.attackKind === 'roll-strike') {
          lungeSpeed = atkProgress < 0.52 ? (this.attackIsPower ? 5.8 : 4.8) : 0.6;
        } else {
          lungeSpeed = atkProgress > 0.14 && atkProgress < 0.45 ? (this.attackIsPower ? 3.2 : 1.9) : 0;
        }
        const damp = 1 - Math.exp(-20 * dt);
        this.vx += (fx * lungeSpeed - this.vx) * damp;
        this.vz += (fz * lungeSpeed - this.vz) * damp;
      }
      this.isMoving = false;
      this.isDashing = false;
    } else if (len > 0.01) {
      const nx = rawX / len;
      const nz = rawZ / len;
      let speedMult = 1.0;
      if (this.carryingKind === 'rock') speedMult = 0.68;
      else if (this.carryingId !== null) speedMult = 0.85;
      else if (this.spinCharge > 0) speedMult = 0.56; // Slow focused walk while charging Spin Slash!
      const baseSpeed = input.dash && this.carryingKind !== 'rock' && this.spinCharge <= 0 ? SPEED_DASH : SPEED_WALK;
      const targetSpeed = baseSpeed * speedMult;
      const accelRate = this.grounded ? 22 : 11; // responsive air steering!
      const accel = 1 - Math.exp(-accelRate * dt);
      this.vx += (nx * targetSpeed - this.vx) * accel;
      this.vz += (nz * targetSpeed - this.vz) * accel;

      if (!isAttacking) {
        const candidateDir = vectorToDirIndex(nx, nz);
        if (isDiagonalDir(candidateDir)) {
          this.dirIndex = candidateDir;
          this.lastDiagDir = candidateDir;
          this.diagGraceTimer = DIAGONAL_GRACE_SEC;
        } else if (this.diagGraceTimer > 0) {
          this.diagGraceTimer -= dt;
          if (this.diagGraceTimer <= 0) this.dirIndex = candidateDir;
        } else {
          this.dirIndex = candidateDir;
        }
      }
    } else {
      const decelRate = this.grounded ? 24 : 5;
      const decel = Math.exp(-decelRate * dt);
      this.vx *= decel;
      this.vz *= decel;
      if (Math.hypot(this.vx, this.vz) < 0.04) {
        this.vx = 0;
        this.vz = 0;
      }
      if (this.diagGraceTimer > 0 && this.lastDiagDir >= 0) {
        this.dirIndex = this.lastDiagDir;
        this.diagGraceTimer = 0;
      }
    }

    // Knockback decay
    const knockDecay = Math.exp(-14 * dt);
    this.knockVx *= knockDecay;
    this.knockVz *= knockDecay;
    if (Math.hypot(this.knockVx, this.knockVz) < 0.05) {
      this.knockVx = 0;
      this.knockVz = 0;
    }

    // Vertical physics (gravity & jumping — gentle float during plunge windup!)
    if (!this.grounded) {
      const grav = this.plungePhase === 'windup' ? GRAVITY_PX * 0.28 : GRAVITY_PX;
      this.vy -= grav * dt;
      this.y += this.vy * dt;
    }

    const prevX = this.x;
    const prevZ = this.z;
    this.x += (this.vx + this.knockVx) * dt;
    this.z += (this.vz + this.knockVz) * dt;

    // Resolve static, elevation cliff, wall, bush, and cracked-rock collisions!
    this.resolveCollisions(staticColliders, cuttables, crackedRocks, bridges);

    // Query terrain height beneath final position
    const terrain = getTerrainInfo(this.x, this.z, bridges);
    this.groundY = Math.max(0, terrain.groundY);

    if (terrain.isWater) {
      // Airborne over water is fine! Only splash if player falls to water surface!
      if (this.y <= 0.5 && this.vy <= 0) {
        waterSplashEvent = true;
        this.x = this.safeX;
        this.z = this.safeZ;
        this.y = this.safeY + 12;
        this.groundY = this.safeY;
        this.vy = 64;
        this.vx = 0;
        this.vz = 0;
        this.grounded = false;
        this.rollTimer = 0;
        this.rollStrikeQueued = false;
        this.plungePhase = 'none';
        this.plungeTimer = 0;
      } else {
        this.grounded = false;
      }
    } else if (this.grounded) {
      // Walking on ramp/stairs smoothly follows ramp height; stepping off high cliff enters fall!
      if (terrain.groundY < this.y - 6) {
        this.grounded = false;
        this.vy = 0;
      } else {
        this.y = terrain.groundY;
        this.vy = 0;
      }
    } else {
      // Airborne — check landing on ground or High Terrace!
      if (this.y <= terrain.groundY && this.vy <= 0) {
        const impactVel = Math.abs(this.vy);
        this.y = terrain.groundY;
        this.vy = 0;
        this.grounded = true;
        if (this.plungePhase === 'dive' || this.plungePhase === 'windup') {
          this.plungePhase = 'impact';
          this.plungeTimer = PLUNGE_IMPACT_SEC;
          this.vx = 0;
          this.vz = 0;
          plungeImpactEvent = true;
          atkFrame = 2;
        } else if (impactVel > 60) {
          landedEvent = true;
          this.landingSquashTimer = 0.095;
        }
      }
    }

    // Record safe dry spot when securely grounded with margin from water
    if (this.grounded && !terrain.isWater && !terrain.onRamp) {
      const m = 0.28;
      if (
        !getTerrainInfo(this.x - m, this.z, bridges).isWater &&
        !getTerrainInfo(this.x + m, this.z, bridges).isWater &&
        !getTerrainInfo(this.x, this.z - m, bridges).isWater &&
        !getTerrainInfo(this.x, this.z + m, bridges).isWater
      ) {
        this.safeX = this.x;
        this.safeZ = this.z;
        this.safeY = this.y;
      }
    }

    // Walk / Run animation stride
    const movedDist = Math.hypot(this.x - prevX, this.z - prevZ);
    if (this.grounded && !isAttacking && !isRolling && len > 0.01 && movedDist > 0.0005) {
      this.isMoving = true;
      const nowDashing = input.dash && this.carryingKind !== 'rock' && this.spinCharge <= 0;
      this.isDashing = nowDashing;
      const strideLen = nowDashing && this.carryingId === null
        ? EFFECTIVE_RUN_STRIDE_PER_FRAME
        : EFFECTIVE_STRIDE_PER_FRAME;
      this.walkDistance += movedDist / strideLen;
      const nextFrame = Math.floor(this.walkDistance) % 8;
      if (nextFrame !== this.walkFrame) {
        this.walkFrame = nextFrame;
        if ((nextFrame === 0 || nextFrame === 4) && nextFrame !== this.lastStepFrame) {
          stepEvent = true;
          this.lastStepFrame = nextFrame;
        }
      }
    } else if (!isAttacking) {
      this.isMoving = false;
      this.isDashing = false;
      this.walkFrame = 0;
      this.walkDistance = 0;
      this.lastStepFrame = -1;
    }

    // Compute jump & throw display frames
    let jumpFrame: 0 | 1 | 2 = 1;
    if (!this.grounded) {
      jumpFrame = this.vy > 36 ? 0 : 1;
    } else if (this.landingSquashTimer > 0) {
      jumpFrame = 2;
    }

    let throwFrame: 0 | 1 | 2 | 3 = 0;
    if (this.grabAnimTimer > 0) {
      const p = 1 - this.grabAnimTimer / GRAB_ANIM_SEC;
      throwFrame = p < 0.48 ? 0 : 1;
    } else if (this.throwAnimTimer > 0) {
      const p = 1 - this.throwAnimTimer / THROW_ANIM_SEC;
      throwFrame = p < 0.55 ? 2 : 3;
    }

    const spinDisplayDir =
      isAttacking && this.attackKind === 'spin'
        ? (this.attackDirIndex + Math.floor(atkProgress * 8)) % 8
        : this.attackDirIndex;
    const activeDir = isAttacking ? spinDisplayDir : isRolling ? this.rollDirIndex : this.dirIndex;

    return {
      x: this.x,
      z: this.z,
      y: this.y,
      groundY: this.groundY,
      airY: Math.max(0, this.y - this.groundY),
      vy: this.vy,
      grounded: this.grounded,
      vx: this.vx,
      vz: this.vz,
      speed: Math.hypot(this.vx, this.vz),
      dirIndex: activeDir,
      dirName: dirIndexToName(activeDir),
      isMoving: this.isMoving,
      isDashing: this.isDashing,
      walkFrame: this.walkFrame,
      jumpFrame,
      landingSquashTimer: this.landingSquashTimer,
      rolling: isRolling,
      rollFrame,
      carryingId: this.carryingId,
      carryingKind: this.carryingKind,
      grabAnimTimer: this.grabAnimTimer,
      throwAnimTimer: this.throwAnimTimer,
      throwFrame,
      stepEvent,
      jumpStarted,
      landedEvent,
      rollStarted,
      waterSplashEvent,
      attackStarted,
      attackKind: this.attackKind,
      attackIsPower: this.attackIsPower,
      plungeImpactEvent,
      spinCharge: this.spinCharge,
      spinChargeJustReady,
      justDodgeBuffTimer: this.justDodgeBuffTimer,
      justDodgeTarget: this.justDodgeBuffTimer > 0 && this.justDodgeTarget ? { ...this.justDodgeTarget } : null,
      gaugeJustReady,
      chargeGauge: this.chargeGauge,
      hp: this.hp,
      maxHp: this.maxHp,
      invulnTimer: this.invulnTimer,
      hurtFlashTimer: this.hurtFlashTimer,
      attack: {
        active: isAttacking,
        kind: this.attackKind,
        frame: atkFrame,
        progress: atkProgress,
        dirIndex: spinDisplayDir,
        isPowerStrike: this.attackIsPower,
        isAirSlash: this.attackIsAir,
        plungePhase: this.plungePhase,
        slashId: this.slashId,
      },
    };
  }

  private pushOutRect(minX: number, maxX: number, minZ: number, maxZ: number, r: number): void {
    const cx = Math.max(minX, Math.min(maxX, this.x));
    const cz = Math.max(minZ, Math.min(maxZ, this.z));
    const dx = this.x - cx;
    const dz = this.z - cz;
    const distSq = dx * dx + dz * dz;
    if (distSq < r * r) {
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        this.x += (dx / dist) * (r - dist);
        this.z += (dz / dist) * (r - dist);
      } else {
        // Inside rect — push to nearest edge
        const dL = Math.abs(this.x - minX);
        const dR = Math.abs(maxX - this.x);
        const dT = Math.abs(this.z - minZ);
        const dB = Math.abs(maxZ - this.z);
        const m = Math.min(dL, dR, dT, dB);
        if (m === dL) this.x = minX - r;
        else if (m === dR) this.x = maxX + r;
        else if (m === dT) this.z = minZ - r;
        else this.z = maxZ + r;
      }
    }
  }

  private isOnAnyActiveRamp(bridges: BridgeState): boolean {
    for (const ramp of RAMPS) {
      if (ramp.requiresBridge === 'sanctuary' && !bridges.sanctuaryOpen) continue;
      if (ramp.requiresBridge === 'east' && !bridges.eastOpen) continue;
      if (
        this.x >= ramp.minX - 0.2 &&
        this.x <= ramp.maxX + 0.2 &&
        this.z >= ramp.minZ - 0.2 &&
        this.z <= ramp.maxZ + 0.2
      ) {
        return true;
      }
    }
    return false;
  }

  private resolveCollisions(
    staticColliders: readonly CircleCollider[],
    cuttables: readonly CuttableState[],
    crackedRocks: readonly CrackedRockState[],
    bridges: BridgeState,
  ): void {
    const playerElev = this.y >= 16 ? 1 : 0;

    for (let iter = 0; iter < 2; iter++) {
      // 1. High Terrace cliff walls (solid unless player is already high enough OR on stairs/bridge!)
      if (this.y < 19 && !this.isOnAnyActiveRamp(bridges)) {
        for (const t of TERRACES) {
          this.pushOutRect(t.minX, t.maxX, t.minZ, t.maxZ, PLAYER_RADIUS);
        }
      }

      // 2. Southeast Bomb Alcove stone walls (solid on elev 0)
      if (this.y < 28) {
        for (const w of SE_ALCOVE_WALLS) {
          this.pushOutRect(w.minX, w.maxX, w.minZ, w.maxZ, PLAYER_RADIUS);
        }
      }

      // 3. Static circular props (trees, pillars, lanterns, signs, bomb bushes) on same elevation
      for (const col of staticColliders) {
        if (col.elev !== playerElev && col.kind !== 'tree') continue;
        const dx = this.x - col.x;
        const dz = this.z - col.z;
        const minDist = PLAYER_RADIUS + col.r;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.0001;
          const push = minDist - dist;
          this.x += (dx / dist) * push;
          this.z += (dz / dist) * push;
        }
      }

      // 4. Uncut bushes (jumpable if high in air!)
      for (const item of cuttables) {
        if (item.cut || item.colliderR <= 0 || item.elev !== playerElev) continue;
        if (this.y - item.elev * 24 > 14) continue; // can hop cleanly over bushes!
        const dx = this.x - item.x;
        const dz = this.z - item.z;
        const minDist = PLAYER_RADIUS + item.colliderR;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.0001;
          const push = minDist - dist;
          this.x += (dx / dist) * push;
          this.z += (dz / dist) * push;
        }
      }

      // 5. Intact Cracked Ruin Rocks (solid until blasted by Bomb Fruit!)
      for (const rock of crackedRocks) {
        if (rock.broken || rock.elev !== playerElev) continue;
        const dx = this.x - rock.x;
        const dz = this.z - rock.z;
        const minDist = PLAYER_RADIUS + rock.r;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.0001;
          const push = minDist - dist;
          this.x += (dx / dist) * push;
          this.z += (dz / dist) * push;
        }
      }

      // 6. World boundary clamp
      if (this.x < PLAYABLE_BOUNDS.minX) this.x = PLAYABLE_BOUNDS.minX;
      if (this.x > PLAYABLE_BOUNDS.maxX) this.x = PLAYABLE_BOUNDS.maxX;
      if (this.z < PLAYABLE_BOUNDS.minZ) this.z = PLAYABLE_BOUNDS.minZ;
      if (this.z > PLAYABLE_BOUNDS.maxZ) this.z = PLAYABLE_BOUNDS.maxZ;
    }
  }
}
