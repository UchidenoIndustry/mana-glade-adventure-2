import { KeyConfigStore, PAD_ACTIONS, type ActionId, type PadBindableActionId } from './keyConfig';
import type { InputState } from './types';

export type InputDeviceMode = 'keyboard' | 'gamepad';

export type CaptureRequest =
  | { device: 'keyboard'; action: ActionId; onDone: (code: string | null) => void }
  | { device: 'gamepad'; action: PadBindableActionId; onDone: (btnIdx: number | null) => void };

export interface GamepadMenuInput {
  navDir: -1 | 0 | 1;
  scrollY: number;
  confirmPressed: boolean;
  cancelPressed: boolean;
  startPressed: boolean;
  selectPressed: boolean;
}

export interface HotkeyCallbacks {
  onTogglePause: () => void;
  onToggleGuide: () => void;
  onToggleAvatar: () => void;
  onToggleCamera: () => void;
  onToggleFx: () => void;
  onToggleSound: () => void;
  onToggleBgm: () => void;
  onRetry: () => void;
  onGamepadChange?: (connected: boolean, padName: string) => void;
  onInputDeviceChange?: (mode: InputDeviceMode) => void;
}

const STICK_DEADZONE = 0.24;
const MENU_STICK_THRESHOLD = 0.52;
const MENU_NAV_INITIAL_DELAY_SEC = 0.26;
const MENU_NAV_REPEAT_SEC = 0.14;
const TRIGGER_THRESHOLD = 0.35;

// D-pad buttons 12..15 are reserved for movement / menu direction
const MAX_BINDABLE_PAD_BUTTON = 11;

export class InputManager {
  private keys = new Set<string>();
  private mouseLeftDown = false;
  private attackQueued = false;
  private jumpQueued = false;
  private actionQueued = false;
  private rollQueued = false;

  private virtualX = 0;
  private virtualZ = 0;
  private virtualDash = false;
  private callbacks: HotkeyCallbacks;
  private canvas: HTMLCanvasElement;
  private keyConfig: KeyConfigStore;

  // Interactive Key/Gamepad Rebinding Capture
  private capture: CaptureRequest | null = null;

  // Gamepad API state (Standard W3C mapping + graceful fallback)
  private activeGamepadIndex: number | null = null;
  private activeGamepadName = '';
  private prevGpButtons: boolean[] = [];
  private inputMode: InputDeviceMode = 'keyboard';
  private menuNavHoldDir: -1 | 0 | 1 = 0;
  private menuNavTimer = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: HotkeyCallbacks, keyConfig: KeyConfigStore = new KeyConfigStore()) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.keyConfig = keyConfig;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('gamepadconnected', this.onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  public isCapturing(): boolean {
    return this.capture !== null;
  }

  public startCapture(req: CaptureRequest): void {
    this.capture = req;
    // Snapshot current gamepad button state so a button currently held (e.g. A used to click Rebind)
    // is NOT captured on the same frame!
    const gp = this.getActiveGamepad();
    if (gp) {
      this.prevGpButtons = gp.buttons.map((b) => this.isButtonDown(b));
    }
  }

  public cancelCapture(): void {
    if (!this.capture) return;
    const prev = this.capture;
    this.capture = null;
    if (prev.device === 'keyboard') prev.onDone(null);
    else prev.onDone(null);
  }

  public isGamepadConnected(): boolean {
    return this.activeGamepadIndex !== null;
  }

  public getGamepadName(): string {
    return this.activeGamepadName;
  }

  public getInputMode(): InputDeviceMode {
    return this.inputMode;
  }

  public setVirtualMove(x: number, z: number): void {
    this.virtualX = x;
    this.virtualZ = z;
  }

  public setVirtualDash(dashing: boolean): void {
    this.virtualDash = dashing;
  }

  public queueAttack(): void {
    this.attackQueued = true;
  }

  public queueJump(): void {
    this.jumpQueued = true;
  }

  public queueAction(): void {
    this.actionQueued = true;
  }

  public queueRoll(): void {
    this.rollQueued = true;
  }

  /** Subtle dual-rumble haptic feedback (safe no-op when unsupported or using keyboard). */
  public vibrate(durationMs: number, strongMagnitude: number, weakMagnitude: number): void {
    if (this.inputMode !== 'gamepad' || this.activeGamepadIndex === null) return;
    const gp = this.getActiveGamepad();
    if (!gp) return;
    const actuator = (gp as Gamepad & {
      vibrationActuator?: {
        playEffect?: (
          type: string,
          params: { startDelay?: number; duration: number; strongMagnitude: number; weakMagnitude: number },
        ) => Promise<unknown>;
      };
    }).vibrationActuator;
    if (!actuator?.playEffect) return;
    try {
      void actuator
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration: Math.max(20, Math.round(durationMs)),
          strongMagnitude: Math.max(0, Math.min(1, strongMagnitude)),
          weakMagnitude: Math.max(0, Math.min(1, weakMagnitude)),
        })
        .catch(() => {});
    } catch {
      // Ignore browsers/controllers that do not support dual-rumble
    }
  }

  private setInputMode(mode: InputDeviceMode): void {
    if (this.inputMode === mode) return;
    this.inputMode = mode;
    this.callbacks.onInputDeviceChange?.(mode);
  }

  private formatPadName(id: string): string {
    const cleaned = id.replace(/\s*\([^)]*Vendor:[^)]*\)/gi, '').trim();
    if (!cleaned) return 'ゲームパッド';
    return cleaned.length > 28 ? `${cleaned.slice(0, 27)}…` : cleaned;
  }

  private onGamepadConnected = (e: GamepadEvent): void => {
    const gp = e.gamepad;
    if (!gp) return;
    const wasConnected = this.activeGamepadIndex !== null;
    if (this.activeGamepadIndex === null || gp.mapping === 'standard') {
      this.activeGamepadIndex = gp.index;
      this.activeGamepadName = this.formatPadName(gp.id);
      this.prevGpButtons = gp.buttons.map((b) => this.isButtonDown(b));
    }
    this.setInputMode('gamepad');
    if (!wasConnected || this.activeGamepadIndex === gp.index) {
      this.callbacks.onGamepadChange?.(true, this.activeGamepadName);
    }
  };

  private onGamepadDisconnected = (e: GamepadEvent): void => {
    if (this.activeGamepadIndex !== e.gamepad.index) return;
    this.activeGamepadIndex = null;
    this.activeGamepadName = '';
    this.prevGpButtons = [];
    this.menuNavHoldDir = 0;
    this.menuNavTimer = 0;

    // Fallback to another connected gamepad if one is still plugged in
    const fallback = this.findFirstConnectedGamepad(e.gamepad.index);
    if (fallback) {
      this.activeGamepadIndex = fallback.index;
      this.activeGamepadName = this.formatPadName(fallback.id);
      this.prevGpButtons = fallback.buttons.map((b) => this.isButtonDown(b));
      this.callbacks.onGamepadChange?.(true, this.activeGamepadName);
      return;
    }

    this.setInputMode('keyboard');
    this.callbacks.onGamepadChange?.(false, '');
  };

  private findFirstConnectedGamepad(excludeIndex = -1): Gamepad | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
    const pads = navigator.getGamepads();
    let fallback: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p || !p.connected || p.index === excludeIndex) continue;
      if (p.mapping === 'standard') return p;
      if (!fallback) fallback = p;
    }
    return fallback;
  }

  private getActiveGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
    const pads = navigator.getGamepads();
    if (this.activeGamepadIndex !== null) {
      const current = pads[this.activeGamepadIndex];
      if (current && current.connected) return current;
      // Disconnected silently without firing event
      this.activeGamepadIndex = null;
      this.activeGamepadName = '';
      this.prevGpButtons = [];
      this.setInputMode('keyboard');
      this.callbacks.onGamepadChange?.(false, '');
    }

    const found = this.findFirstConnectedGamepad();
    if (found) {
      this.activeGamepadIndex = found.index;
      this.activeGamepadName = this.formatPadName(found.id);
      this.prevGpButtons = found.buttons.map((b) => this.isButtonDown(b));
      this.setInputMode('gamepad');
      this.callbacks.onGamepadChange?.(true, this.activeGamepadName);
      return found;
    }
    return null;
  }

  private isButtonDown(btn: GamepadButton | undefined, threshold = TRIGGER_THRESHOLD): boolean {
    if (!btn) return false;
    return btn.pressed || btn.value > threshold;
  }

  private isAnyActionBoundToKey(code: string): boolean {
    return (
      this.keyConfig.matchesKey('moveUp', code) ||
      this.keyConfig.matchesKey('moveDown', code) ||
      this.keyConfig.matchesKey('moveLeft', code) ||
      this.keyConfig.matchesKey('moveRight', code) ||
      this.keyConfig.matchesKey('jump', code) ||
      this.keyConfig.matchesKey('attack', code) ||
      this.keyConfig.matchesKey('action', code) ||
      this.keyConfig.matchesKey('roll', code) ||
      this.keyConfig.matchesKey('dash', code) ||
      this.keyConfig.matchesKey('pause', code) ||
      this.keyConfig.matchesKey('guide', code)
    );
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch' || this.capture) return;
    this.setInputMode('keyboard');
    if (e.button === 0) {
      this.mouseLeftDown = true;
      this.attackQueued = true;
    } else if (e.button === 2) {
      e.preventDefault();
      this.actionQueued = true;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.button === 0) {
      this.mouseLeftDown = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    // Intercept keys when interactively rebinding in Key Config modal!
    if (this.capture) {
      e.preventDefault();
      if (e.repeat) return;
      if (code === 'Escape') {
        this.cancelCapture();
        return;
      }
      if (this.capture.device === 'keyboard') {
        const cap = this.capture;
        this.capture = null;
        cap.onDone(code);
      }
      return;
    }

    this.setInputMode('keyboard');
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      // Check user-configurable bindings first so rebound keys never clash with utility hotkeys
      if (this.keyConfig.matchesKey('pause', code)) {
        this.callbacks.onTogglePause();
      } else if (this.keyConfig.matchesKey('guide', code)) {
        this.callbacks.onToggleGuide();
      } else if (this.keyConfig.matchesKey('jump', code)) {
        this.jumpQueued = true;
      } else if (this.keyConfig.matchesKey('attack', code)) {
        this.attackQueued = true;
      } else if (this.keyConfig.matchesKey('action', code)) {
        this.actionQueued = true;
      } else if (this.keyConfig.matchesKey('roll', code)) {
        this.rollQueued = true;
      } else if (!this.isAnyActionBoundToKey(code)) {
        // Non-conflicting utility hotkeys
        if (code === 'KeyC') {
          this.callbacks.onToggleAvatar();
        } else if (code === 'KeyV') {
          this.callbacks.onToggleCamera();
        } else if (code === 'KeyH') {
          this.callbacks.onToggleFx();
        } else if (code === 'KeyM') {
          this.callbacks.onToggleSound();
        } else if (code === 'KeyN') {
          this.callbacks.onToggleBgm();
        } else if (code === 'KeyR') {
          this.callbacks.onRetry();
        }
      }
    }

    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.mouseLeftDown = false;
    this.virtualX = 0;
    this.virtualZ = 0;
    this.virtualDash = false;
    this.attackQueued = false;
    this.jumpQueued = false;
    this.actionQueued = false;
    this.rollQueued = false;
    this.menuNavHoldDir = 0;
    this.menuNavTimer = 0;
  };

  /**
   * Poll keyboard, touch, AND connected Gamepad once per animation frame.
   * When `inMenu` is true, gamepad buttons drive overlay navigation instead of gameplay actions
   * (so confirming Start/Resume never leaks a jump/attack onto the first gameplay frame).
   */
  public sample(dt = 0.016, inMenu = false): { input: InputState; menu: GamepadMenuInput } {
    let x = this.virtualX;
    let z = this.virtualZ;
    if (this.keyConfig.matchesAnyHeldKey('moveLeft', this.keys)) x -= 1;
    if (this.keyConfig.matchesAnyHeldKey('moveRight', this.keys)) x += 1;
    if (this.keyConfig.matchesAnyHeldKey('moveUp', this.keys)) z -= 1;
    if (this.keyConfig.matchesAnyHeldKey('moveDown', this.keys)) z += 1;

    let dash = this.virtualDash || this.keyConfig.matchesAnyHeldKey('dash', this.keys);
    let attackHeld = this.mouseLeftDown || this.keyConfig.matchesAnyHeldKey('attack', this.keys);
    let attackPressed = this.attackQueued;
    let jumpPressed = this.jumpQueued;
    let actionPressed = this.actionQueued;
    let rollPressed = this.rollQueued;

    this.attackQueued = false;
    this.jumpQueued = false;
    this.actionQueued = false;
    this.rollQueued = false;

    const menu: GamepadMenuInput = {
      navDir: 0,
      scrollY: 0,
      confirmPressed: false,
      cancelPressed: false,
      startPressed: false,
      selectPressed: false,
    };

    const gp = this.getActiveGamepad();
    if (gp) {
      const btnCount = gp.buttons.length;
      const nowDown: boolean[] = new Array(btnCount);
      let anyActivity = false;
      for (let i = 0; i < btnCount; i++) {
        const down = this.isButtonDown(gp.buttons[i]);
        nowDown[i] = down;
        if (down) anyActivity = true;
      }
      const justPressed = (idx: number): boolean => Boolean(nowDown[idx] && !this.prevGpButtons[idx]);
      const isHeld = (idx: number): boolean => Boolean(nowDown[idx]);

      // Intercept next rising-edge gamepad button if currently capturing a Gamepad rebind!
      if (this.capture) {
        if (this.capture.device === 'gamepad') {
          const limit = Math.min(btnCount, MAX_BINDABLE_PAD_BUTTON + 1);
          for (let i = 0; i < limit; i++) {
            if (justPressed(i)) {
              const cap = this.capture;
              this.capture = null;
              this.prevGpButtons = nowDown;
              cap.onDone(i);
              return {
                input: { moveX: 0, moveZ: 0, dash: false, attackPressed: false, attackHeld: false, jumpPressed: false, actionPressed: false, rollPressed: false },
                menu,
              };
            }
          }
        }
        this.prevGpButtons = nowDown;
        return {
          input: { moveX: 0, moveZ: 0, dash: false, attackPressed: false, attackHeld: false, jumpPressed: false, actionPressed: false, rollPressed: false },
          menu,
        };
      }

      // Left analog stick with smooth radial deadzone
      const rawAx = gp.axes[0] ?? 0;
      const rawAy = gp.axes[1] ?? 0;
      const stickMag = Math.hypot(rawAx, rawAy);
      let gpX = 0;
      let gpZ = 0;
      if (stickMag > STICK_DEADZONE) {
        const scaled = Math.min(1, (stickMag - STICK_DEADZONE) / (1 - STICK_DEADZONE));
        gpX += (rawAx / stickMag) * scaled;
        gpZ += (rawAy / stickMag) * scaled;
        anyActivity = true;
      }

      // Standard D-pad (buttons 12=Up, 13=Down, 14=Left, 15=Right)
      // + graceful hat-axis fallback for non-standard raw USB pads on Linux
      const hatX = gp.mapping !== 'standard' && gp.axes.length >= 8 ? (gp.axes[6] ?? 0) : 0;
      const hatY = gp.mapping !== 'standard' && gp.axes.length >= 8 ? (gp.axes[7] ?? 0) : 0;
      const dUp = isHeld(12) || hatY < -0.5;
      const dDown = isHeld(13) || hatY > 0.5;
      const dLeft = isHeld(14) || hatX < -0.5;
      const dRight = isHeld(15) || hatX > 0.5;
      if (dLeft) gpX -= 1;
      if (dRight) gpX += 1;
      if (dUp) gpZ -= 1;
      if (dDown) gpZ += 1;
      if (dUp || dDown || dLeft || dRight) anyActivity = true;

      if (anyActivity) {
        this.setInputMode('gamepad');
      }

      if (inMenu) {
        // Menu navigation via D-Pad or Left Stick (vertical + horizontal cycles focus)
        const rawDir: -1 | 0 | 1 =
          dUp || dLeft || rawAy < -MENU_STICK_THRESHOLD || rawAx < -MENU_STICK_THRESHOLD
            ? -1
            : dDown || dRight || rawAy > MENU_STICK_THRESHOLD || rawAx > MENU_STICK_THRESHOLD
              ? 1
              : 0;

        if (rawDir === 0) {
          this.menuNavHoldDir = 0;
          this.menuNavTimer = 0;
        } else if (rawDir !== this.menuNavHoldDir) {
          this.menuNavHoldDir = rawDir;
          this.menuNavTimer = MENU_NAV_INITIAL_DELAY_SEC;
          menu.navDir = rawDir;
        } else {
          this.menuNavTimer -= dt;
          if (this.menuNavTimer <= 0) {
            this.menuNavTimer = MENU_NAV_REPEAT_SEC;
            menu.navDir = rawDir;
          }
        }

        // Smooth scroll value for Field Guide / Config modals
        if (Math.abs(gpZ) > 0.05) {
          menu.scrollY = Math.max(-1, Math.min(1, gpZ));
        }

        // Fixed reliable menu navigation buttons so wild rebinds can never trap the user in menus
        if (justPressed(0)) menu.confirmPressed = true;
        if (justPressed(1)) menu.cancelPressed = true;
        if (justPressed(9) || this.keyConfig.isAnyPadJustPressed('pause', nowDown, this.prevGpButtons)) {
          menu.startPressed = true;
        }
        if (justPressed(8) || this.keyConfig.isAnyPadJustPressed('guide', nowDown, this.prevGpButtons)) {
          menu.selectPressed = true;
        }

        // Clear gameplay inputs while menu is open
        jumpPressed = false;
        attackPressed = false;
        attackHeld = false;
        actionPressed = false;
        rollPressed = false;
      } else {
        this.menuNavHoldDir = 0;
        this.menuNavTimer = 0;

        x += gpX;
        z += gpZ;

        // Read all gameplay actions dynamically from KeyConfigStore!
        if (this.keyConfig.isAnyPadJustPressed('jump', nowDown, this.prevGpButtons)) jumpPressed = true;
        if (this.keyConfig.isAnyPadJustPressed('action', nowDown, this.prevGpButtons)) actionPressed = true;
        if (this.keyConfig.isAnyPadJustPressed('attack', nowDown, this.prevGpButtons)) attackPressed = true;
        if (this.keyConfig.isAnyPadDown('attack', nowDown)) attackHeld = true;
        if (this.keyConfig.isAnyPadJustPressed('roll', nowDown, this.prevGpButtons)) rollPressed = true;
        if (this.keyConfig.isAnyPadDown('dash', nowDown)) dash = true;

        if (this.keyConfig.isAnyPadJustPressed('pause', nowDown, this.prevGpButtons)) {
          this.callbacks.onTogglePause();
        } else if (this.keyConfig.isAnyPadJustPressed('guide', nowDown, this.prevGpButtons)) {
          this.callbacks.onToggleGuide();
        } else if (justPressed(11) && !PAD_ACTIONS.some((a) => this.keyConfig.matchesPad(a, 11))) {
          this.callbacks.onToggleCamera();
        }
      }

      this.prevGpButtons = nowDown;
    } else {
      this.menuNavHoldDir = 0;
      this.menuNavTimer = 0;
      if (this.capture) {
        return {
          input: { moveX: 0, moveZ: 0, dash: false, attackPressed: false, attackHeld: false, jumpPressed: false, actionPressed: false, rollPressed: false },
          menu,
        };
      }
    }

    return {
      input: { moveX: x, moveZ: z, dash, attackPressed, attackHeld, jumpPressed, actionPressed, rollPressed },
      menu,
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('gamepadconnected', this.onGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
  }
}
