export type ActionId =
  | 'jump'
  | 'attack'
  | 'action'
  | 'roll'
  | 'dash'
  | 'pause'
  | 'guide'
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight';

export type PadBindableActionId = 'jump' | 'attack' | 'action' | 'roll' | 'dash' | 'pause' | 'guide';

export interface KeyBindingsData {
  keys: Record<ActionId, string[]>;
  pads: Record<PadBindableActionId, number[]>;
}

export interface ActionMeta {
  id: ActionId;
  label: string;
  desc: string;
  padBindable: boolean;
}

export const ACTION_METAS: readonly ActionMeta[] = [
  { id: 'jump', label: 'ジャンプ', desc: '跳ぶ・飛び石・衝撃波回避', padBindable: true },
  { id: 'attack', label: '剣斬り / 斬り落とし', desc: '通常斬り・空中で斬り落とし・持ち中投擲', padBindable: true },
  { id: 'action', label: '持つ・投げる・調べる', desc: 'ツボ/重石/ボム/宝箱/看板', padBindable: true },
  { id: 'roll', label: '回避ロール', desc: '無敵でんぐり返し', padBindable: true },
  { id: 'dash', label: 'ダッシュ（押し続け）', desc: '走る・ダッシュジャンプ', padBindable: true },
  { id: 'pause', label: '一時停止', desc: 'ポーズメニュー開閉', padBindable: true },
  { id: 'guide', label: '冒険ガイド・図鑑', desc: '図鑑＆操作ガイド開閉', padBindable: true },
  { id: 'moveUp', label: '上へ移動', desc: 'キーボード移動（上）', padBindable: false },
  { id: 'moveDown', label: '下へ移動', desc: 'キーボード移動（下）', padBindable: false },
  { id: 'moveLeft', label: '左へ移動', desc: 'キーボード移動（左）', padBindable: false },
  { id: 'moveRight', label: '右へ移動', desc: 'キーボード移動（右）', padBindable: false },
] as const;

export const PAD_ACTIONS: readonly PadBindableActionId[] = [
  'jump',
  'attack',
  'action',
  'roll',
  'dash',
  'pause',
  'guide',
] as const;

export const MOVE_ACTIONS: readonly ActionId[] = ['moveUp', 'moveDown', 'moveLeft', 'moveRight'] as const;

export type KeyboardPresetId = 'wasd' | 'arrows_zxc';
export type GamepadPresetId = 'standard' | 'nintendo';

const STORAGE_KEY = 'mana_adventure2_keyconfig_v1';

export function createDefaultKeys(preset: KeyboardPresetId = 'wasd'): Record<ActionId, string[]> {
  if (preset === 'arrows_zxc') {
    return {
      moveUp: ['ArrowUp'],
      moveDown: ['ArrowDown'],
      moveLeft: ['ArrowLeft'],
      moveRight: ['ArrowRight'],
      attack: ['KeyZ'],
      jump: ['KeyX', 'Space'],
      action: ['KeyC'],
      roll: ['KeyA'],
      dash: ['ShiftLeft', 'ShiftRight'],
      pause: ['KeyP', 'Escape'],
      guide: ['KeyB'],
    };
  }
  return {
    moveUp: ['KeyW', 'ArrowUp'],
    moveDown: ['KeyS', 'ArrowDown'],
    moveLeft: ['KeyA', 'ArrowLeft'],
    moveRight: ['KeyD', 'ArrowRight'],
    jump: ['Space', 'KeyK'],
    attack: ['KeyZ', 'KeyJ'],
    action: ['KeyE', 'KeyX'],
    roll: ['KeyQ', 'KeyL'],
    dash: ['ShiftLeft', 'ShiftRight'],
    pause: ['KeyP', 'Escape'],
    guide: ['KeyB'],
  };
}

export function createDefaultPads(preset: GamepadPresetId = 'standard'): Record<PadBindableActionId, number[]> {
  if (preset === 'nintendo') {
    // Switch / SFC feel: Right(A)=Jump, Left(Y)=Attack, Top(X)=Grab/Throw, Bottom(B)/R1=Roll, L1/L2/R2=Dash
    return {
      jump: [1],
      attack: [2],
      action: [3],
      roll: [0, 5],
      dash: [4, 6, 7],
      pause: [9],
      guide: [8],
    };
  }
  // Standard Xbox / PS physical layout: Bottom(A/×)=Jump, Left(X/□)=Attack, Right(B/○)=Grab/Throw, R1/Top(Y/△)=Roll
  return {
    jump: [0],
    attack: [2],
    action: [1],
    roll: [5, 3],
    dash: [4, 6, 7],
    pause: [9],
    guide: [8],
  };
}

export function formatKeyCode(code: string): string {
  if (!code) return '---';
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num${code.slice(6)}`;
  switch (code) {
    case 'Space': return 'Space';
    case 'ShiftLeft': return 'L-Shift';
    case 'ShiftRight': return 'R-Shift';
    case 'ControlLeft': return 'L-Ctrl';
    case 'ControlRight': return 'R-Ctrl';
    case 'AltLeft': return 'L-Alt';
    case 'AltRight': return 'R-Alt';
    case 'ArrowUp': return '↑';
    case 'ArrowDown': return '↓';
    case 'ArrowLeft': return '←';
    case 'ArrowRight': return '→';
    case 'Enter': return 'Enter';
    case 'Escape': return 'Esc';
    case 'Tab': return 'Tab';
    case 'Backspace': return 'BS';
    case 'Comma': return ',';
    case 'Period': return '.';
    case 'Slash': return '/';
    case 'Semicolon': return ';';
    case 'Quote': return "'";
    case 'BracketLeft': return '[';
    case 'BracketRight': return ']';
    case 'Minus': return '-';
    case 'Equal': return '=';
    default: return code;
  }
}

export function formatKeyCodeShort(code: string): string {
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
  return formatKeyCode(code);
}

const PAD_BTN_LONG: Record<number, string> = {
  0: 'A / ×',
  1: 'B / ○',
  2: 'X / □',
  3: 'Y / △',
  4: 'L1 / LB',
  5: 'R1 / RB',
  6: 'L2 / LT',
  7: 'R2 / RT',
  8: 'SELECT / －',
  9: 'START / ＋',
  10: 'L3 / LS',
  11: 'R3 / RS',
  12: '十字 ↑',
  13: '十字 ↓',
  14: '十字 ←',
  15: '十字 →',
};

const PAD_BTN_SHORT: Record<number, string> = {
  0: 'A/×',
  1: 'B/○',
  2: 'X/□',
  3: 'Y/△',
  4: 'L1',
  5: 'R1',
  6: 'L2',
  7: 'R2',
  8: 'SEL',
  9: 'STR',
  10: 'L3',
  11: 'R3',
  12: '↑',
  13: '↓',
  14: '←',
  15: '→',
};

export function formatPadButton(idx: number): string {
  return PAD_BTN_LONG[idx] ?? `Btn ${idx}`;
}

export function formatPadButtonShort(idx: number): string {
  return PAD_BTN_SHORT[idx] ?? `B${idx}`;
}

export class KeyConfigStore {
  private data: KeyBindingsData;
  private listeners = new Set<() => void>();

  constructor() {
    this.data = this.load();
  }

  private load(): KeyBindingsData {
    const defKeys = createDefaultKeys('wasd');
    const defPads = createDefaultPads('standard');
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
      if (!raw) return { keys: defKeys, pads: defPads };
      const parsed = JSON.parse(raw) as Partial<KeyBindingsData>;

      const keys = { ...defKeys };
      if (parsed.keys && typeof parsed.keys === 'object') {
        for (const meta of ACTION_METAS) {
          const arr = parsed.keys[meta.id];
          if (Array.isArray(arr) && arr.length > 0 && arr.every((c) => typeof c === 'string' && c.length > 0)) {
            keys[meta.id] = [...arr];
          }
        }
      }

      const pads = { ...defPads };
      if (parsed.pads && typeof parsed.pads === 'object') {
        for (const id of PAD_ACTIONS) {
          const arr = parsed.pads[id];
          if (
            Array.isArray(arr) &&
            arr.length > 0 &&
            arr.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 31)
          ) {
            pads[id] = [...arr];
          }
        }
      }
      return { keys, pads };
    } catch {
      return { keys: defKeys, pads: defPads };
    }
  }

  private saveAndNotify(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      }
    } catch {
      // Ignore storage quota or private-mode errors
    }
    for (const fn of this.listeners) fn();
  }

  public onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public getKeys(action: ActionId): readonly string[] {
    return this.data.keys[action];
  }

  public getPrimaryKey(action: ActionId): string {
    return this.data.keys[action][0] ?? '';
  }

  public getPads(action: PadBindableActionId): readonly number[] {
    return this.data.pads[action];
  }

  public getPrimaryPad(action: PadBindableActionId): number {
    return this.data.pads[action][0] ?? 0;
  }

  public matchesKey(action: ActionId, code: string): boolean {
    return this.data.keys[action].includes(code);
  }

  public matchesAnyHeldKey(action: ActionId, heldKeys: ReadonlySet<string>): boolean {
    for (const code of this.data.keys[action]) {
      if (heldKeys.has(code)) return true;
    }
    return false;
  }

  public matchesPad(action: PadBindableActionId, btnIdx: number): boolean {
    return this.data.pads[action].includes(btnIdx);
  }

  public isAnyPadDown(action: PadBindableActionId, downFlags: readonly boolean[]): boolean {
    for (const idx of this.data.pads[action]) {
      if (downFlags[idx]) return true;
    }
    return false;
  }

  public isAnyPadJustPressed(
    action: PadBindableActionId,
    nowDown: readonly boolean[],
    prevDown: readonly boolean[],
  ): boolean {
    for (const idx of this.data.pads[action]) {
      if (nowDown[idx] && !prevDown[idx]) return true;
    }
    return false;
  }

  /**
   * Bind a keyboard key code to `action`.
   * If another action already uses `code` as its primary key, swaps them cleanly;
   * otherwise strips `code` from any secondary slots to guarantee zero conflicts.
   */
  public bindKey(action: ActionId, code: string): { swappedWith: ActionId | null } {
    const prevPrimary = this.data.keys[action][0];
    if (prevPrimary === code) {
      this.data.keys[action] = [code];
      this.saveAndNotify();
      return { swappedWith: null };
    }

    let swappedWith: ActionId | null = null;
    for (const meta of ACTION_METAS) {
      const other = meta.id;
      if (other === action) continue;
      if (this.data.keys[other][0] === code) {
        swappedWith = other;
        const rest = this.data.keys[other].slice(1).filter((c) => c !== prevPrimary && c !== code);
        this.data.keys[other] = prevPrimary ? [prevPrimary, ...rest] : rest.length > 0 ? rest : [code];
      } else if (this.data.keys[other].includes(code)) {
        const filtered = this.data.keys[other].filter((c) => c !== code);
        if (filtered.length > 0) this.data.keys[other] = filtered;
      }
    }

    // Preserve Escape as secondary pause shortcut unless Escape itself was bound elsewhere
    if (action === 'pause' && code !== 'Escape') {
      const escUsedElsewhere = ACTION_METAS.some((m) => m.id !== 'pause' && this.data.keys[m.id].includes('Escape'));
      this.data.keys[action] = escUsedElsewhere ? [code] : [code, 'Escape'];
    } else {
      this.data.keys[action] = [code];
    }

    this.saveAndNotify();
    return { swappedWith };
  }

  /**
   * Bind a gamepad button index (0..11) to `action`.
   * Swaps cleanly if another action uses `btnIdx` as its primary button.
   */
  public bindPad(action: PadBindableActionId, btnIdx: number): { swappedWith: PadBindableActionId | null } {
    const prevPrimary = this.data.pads[action][0];
    if (prevPrimary === btnIdx) {
      this.data.pads[action] = [btnIdx];
      this.saveAndNotify();
      return { swappedWith: null };
    }

    let swappedWith: PadBindableActionId | null = null;
    for (const other of PAD_ACTIONS) {
      if (other === action) continue;
      if (this.data.pads[other][0] === btnIdx) {
        swappedWith = other;
        const rest = this.data.pads[other].slice(1).filter((b) => b !== prevPrimary && b !== btnIdx);
        this.data.pads[other] = prevPrimary !== undefined ? [prevPrimary, ...rest] : rest.length > 0 ? rest : [btnIdx];
      } else if (this.data.pads[other].includes(btnIdx)) {
        const filtered = this.data.pads[other].filter((b) => b !== btnIdx);
        if (filtered.length > 0) this.data.pads[other] = filtered;
      }
    }

    this.data.pads[action] = [btnIdx];
    this.saveAndNotify();
    return { swappedWith };
  }

  public applyKeyboardPreset(preset: KeyboardPresetId): void {
    this.data.keys = createDefaultKeys(preset);
    this.saveAndNotify();
  }

  public applyGamepadPreset(preset: GamepadPresetId): void {
    this.data.pads = createDefaultPads(preset);
    this.saveAndNotify();
  }

  public resetAll(): void {
    this.data = {
      keys: createDefaultKeys('wasd'),
      pads: createDefaultPads('standard'),
    };
    this.saveAndNotify();
  }

  public formatKeysLabel(action: ActionId): string {
    const list = this.data.keys[action];
    if (list.length === 0) return '---';
    const primary = formatKeyCodeShort(list[0]);
    if (list.length > 1 && list[1] !== 'ShiftRight') {
      return `${primary} / ${formatKeyCodeShort(list[1])}`;
    }
    return primary;
  }

  public formatPadsLabel(action: PadBindableActionId): string {
    const list = this.data.pads[action];
    if (list.length === 0) return '---';
    if (list.length === 1) return formatPadButton(list[0]);
    return `${formatPadButton(list[0])} (+${list.slice(1).map(formatPadButtonShort).join('/')})`;
  }
}
