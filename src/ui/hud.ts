import { GUIDE_CATALOG, type FieldGuideStore } from '../game/guide';
import type { InputDeviceMode } from '../game/input';
import {
  ACTION_METAS,
  MOVE_ACTIONS,
  PAD_ACTIONS,
  formatKeyCodeShort,
  formatPadButtonShort,
  type ActionId,
  type GamepadPresetId,
  type KeyConfigStore,
  type KeyboardPresetId,
  type PadBindableActionId,
} from '../game/keyConfig';
import type {
  AvatarVariant,
  BossGolemState,
  CameraPreset,
  ClearRank,
  GameMode,
  GamePhase,
  PlayerSnapshot,
  SealItem,
  ThrowableKind,
} from '../game/types';

export interface HudActions {
  onStartAdventure: () => void;
  onStartFree: () => void;
  onRetry: () => void;
  onSwitchToFree: () => void;
  onReturnToTitle: () => void;
  onTogglePause: () => void;
  onToggleGuide: () => void;
  onToggleConfig: () => void;
  onToggleMode: () => void;
  onToggleAvatar: () => void;
  onToggleCamera: () => void;
  onToggleFx: () => void;
  onToggleBgm: () => void;
  onToggleSound: () => void;
  onRequestBindKey: (action: ActionId) => void;
  onRequestBindPad: (action: PadBindableActionId) => void;
  onApplyKeyboardPreset: (preset: KeyboardPresetId) => void;
  onApplyGamepadPreset: (preset: GamepadPresetId) => void;
  onResetKeyConfig: () => void;
}

const AVATAR_LABELS: Record<AvatarVariant, string> = {
  hero: 'キャラ：冒険者 [C]',
  base: 'キャラ：32素体 [C]',
  partmap: 'キャラ：部位ガイド [C]',
};

const ZOOM_LABELS: Record<CameraPreset, string> = {
  standard: '標準SFC [V]',
  cinematic: '寄り [V]',
  classic: '広め [V]',
};

export type CapturingSlot =
  | { device: 'keyboard'; action: ActionId }
  | { device: 'gamepad'; action: PadBindableActionId }
  | null;

export class HudController {
  private readonly hudTop = document.getElementById('hud-top')!;
  private readonly hudBoss = document.getElementById('hud-boss')!;
  private readonly bossFillEl = document.getElementById('hud-boss-fill')!;
  private readonly bossStateEl = document.getElementById('hud-boss-state')!;
  private readonly hudCombo = document.getElementById('hud-combo')!;
  private readonly hudComboText = document.getElementById('hud-combo-text')!;

  private readonly hudCombat = document.getElementById('hud-combat')!;
  private readonly hudCarryRow = document.getElementById('hud-carry-row')!;
  private readonly hudCarryText = document.getElementById('hud-carry-text')!;
  private readonly hudCompass = document.getElementById('hud-compass')!;
  private readonly hudMinimapWrap = document.getElementById('hud-minimap-wrap')!;
  private readonly touchControls = document.getElementById('touch-controls')!;

  private readonly overlayTitle = document.getElementById('overlay-title')!;
  private readonly overlayPause = document.getElementById('overlay-pause')!;
  private readonly overlayGuide = document.getElementById('overlay-guide')!;
  private readonly overlayConfig = document.getElementById('overlay-config')!;
  private readonly overlayResult = document.getElementById('overlay-result')!;
  private readonly toastBanner = document.getElementById('toast-banner')!;
  private readonly areaBanner = document.getElementById('area-banner')!;

  private readonly sealPipWind = document.getElementById('seal-pip-wind')!;
  private readonly sealPipEarth = document.getElementById('seal-pip-earth')!;
  private readonly sealPipFlame = document.getElementById('seal-pip-flame')!;
  private readonly shardsEl = document.getElementById('hud-shards')!;
  private readonly defeatedEl = document.getElementById('hud-defeated')!;
  private readonly timerEl = document.getElementById('hud-timer')!;

  private readonly titleBestTimeEl = document.getElementById('title-best-time')!;
  private readonly titleBestRankEl = document.getElementById('title-best-rank')!;
  private readonly titleGuideEl = document.getElementById('title-guide-count')!;

  private readonly hpPipsWrap = document.getElementById('hud-hp-pips')!;
  private readonly hpTextEl = document.getElementById('hud-hp-text')!;
  private readonly powerFillEl = document.getElementById('hud-power-fill')!;
  private readonly powerPctEl = document.getElementById('hud-power-pct')!;
  private hpPipEls: HTMLElement[] = [];

  private readonly btnGamepad = document.getElementById('btn-gamepad')!;
  private readonly btnConfig = document.getElementById('btn-config')!;
  private readonly btnGuide = document.getElementById('btn-guide')!;
  private readonly btnCamera = document.getElementById('btn-camera')!;
  private readonly btnBgm = document.getElementById('btn-bgm')!;
  private readonly btnSound = document.getElementById('btn-sound')!;
  private readonly btnPause = document.getElementById('btn-pause')!;
  private readonly minimapKeysEl = document.getElementById('minimap-keys')!;
  private readonly titleFooterHintsEl = document.getElementById('title-footer-hints')!;
  private readonly titleGamepadStatusEl = document.getElementById('title-gamepad-status')!;
  private readonly guidePadStripEl = document.getElementById('guide-pad-strip')!;
  private readonly guideScrollCard = document.querySelector<HTMLElement>('#overlay-guide .bestiary-card')!;
  private readonly configStatusEl = document.getElementById('config-status-msg')!;
  private readonly configActionRowsEl = document.getElementById('config-action-rows')!;
  private readonly configMoveRowsEl = document.getElementById('config-move-rows')!;

  private readonly btnPauseMode = document.getElementById('btn-pause-mode')!;
  private readonly btnPauseAvatar = document.getElementById('btn-pause-avatar')!;
  private readonly btnPauseFx = document.getElementById('btn-pause-fx')!;

  private readonly guideProgressEl = document.getElementById('guide-progress')!;
  private readonly guideGridEl = document.getElementById('guide-grid')!;

  private readonly compassDirLabel = document.getElementById('compass-dir-label')!;
  private readonly hudStateEl = document.getElementById('hud-state')!;
  private readonly hudElevEl = document.getElementById('hud-elev')!;
  private readonly hudNearestEl = document.getElementById('hud-nearest')!;
  private readonly dirPips = Array.from(document.querySelectorAll<HTMLElement>('.dir-pip'));
  private readonly fxLayers = Array.from(document.querySelectorAll<HTMLElement>('.fx-layer'));

  private readonly resultBadge = document.getElementById('result-badge')!;
  private readonly resultTitle = document.getElementById('result-title')!;
  private readonly resultDesc = document.getElementById('result-desc')!;
  private readonly resultRankMedal = document.getElementById('result-rank-medal')!;
  private readonly resRankLetter = document.getElementById('res-rank-letter')!;
  private readonly resultBonuses = document.getElementById('result-bonuses')!;
  private readonly resTimeLabel = document.getElementById('res-time-label')!;
  private readonly resTime = document.getElementById('res-time')!;
  private readonly resScore = document.getElementById('res-score')!;
  private readonly resCombat = document.getElementById('res-combat')!;

  private toastTimer: number | null = null;
  private areaBannerTimer: number | null = null;
  private guideOpen = false;
  private configOpen = false;
  private currentPhase: GamePhase = 'title';
  private inputMode: InputDeviceMode = 'keyboard';
  private gamepadConnected = false;
  private gamepadName = '';
  private lastGuideCounts = { found: 0, total: 7 };
  private menuFocusIdx = 0;
  private capturingSlot: CapturingSlot = null;
  private readonly keyConfig: KeyConfigStore;
  private readonly keyBindButtons = new Map<ActionId, HTMLButtonElement>();
  private readonly padBindButtons = new Map<PadBindableActionId, HTMLButtonElement>();
  private readonly titleMenuButtons: HTMLElement[];
  private readonly pauseMenuButtons: HTMLElement[];
  private readonly resultMenuButtons: HTMLElement[];
  private readonly configMenuButtons: HTMLElement[] = [];
  private readonly isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;

  constructor(actions: HudActions, keyConfig: KeyConfigStore) {
    this.keyConfig = keyConfig;

    const btnStartAdventure = document.getElementById('btn-start-adventure')!;
    const btnStartFree = document.getElementById('btn-start-free')!;
    const btnTitleGuide = document.getElementById('btn-title-guide')!;
    const btnTitleConfig = document.getElementById('btn-title-config')!;

    const btnResume = document.getElementById('btn-resume')!;
    const btnPauseGuide = document.getElementById('btn-pause-guide')!;
    const btnPauseConfig = document.getElementById('btn-pause-config')!;
    const btnPauseRetry = document.getElementById('btn-pause-retry')!;
    const btnPauseTitle = document.getElementById('btn-pause-title')!;

    const btnRetry = document.getElementById('btn-retry')!;
    const btnResultFree = document.getElementById('btn-result-free')!;
    const btnResultTitle = document.getElementById('btn-result-title')!;

    this.titleMenuButtons = [btnStartAdventure, btnStartFree, btnTitleGuide, btnTitleConfig];
    this.pauseMenuButtons = [
      btnResume,
      btnPauseGuide,
      btnPauseConfig,
      btnPauseRetry,
      btnPauseTitle,
      this.btnPauseMode,
      this.btnPauseAvatar,
      this.btnPauseFx,
    ];
    this.resultMenuButtons = [btnRetry, btnResultFree, btnResultTitle];

    btnStartAdventure.addEventListener('click', actions.onStartAdventure);
    btnStartFree.addEventListener('click', actions.onStartFree);
    btnTitleGuide.addEventListener('click', actions.onToggleGuide);
    btnTitleConfig.addEventListener('click', actions.onToggleConfig);

    btnResume.addEventListener('click', actions.onTogglePause);
    btnPauseGuide.addEventListener('click', actions.onToggleGuide);
    btnPauseConfig.addEventListener('click', actions.onToggleConfig);
    btnPauseRetry.addEventListener('click', actions.onRetry);
    btnPauseTitle.addEventListener('click', actions.onReturnToTitle);

    document.getElementById('btn-guide-close')!.addEventListener('click', actions.onToggleGuide);
    const btnConfigClose = document.getElementById('btn-config-close')!;
    btnConfigClose.addEventListener('click', actions.onToggleConfig);

    btnRetry.addEventListener('click', actions.onRetry);
    btnResultFree.addEventListener('click', actions.onSwitchToFree);
    btnResultTitle.addEventListener('click', actions.onReturnToTitle);

    this.btnGamepad.addEventListener('click', actions.onToggleConfig);
    this.btnConfig.addEventListener('click', actions.onToggleConfig);
    this.btnGuide.addEventListener('click', actions.onToggleGuide);
    this.btnCamera.addEventListener('click', actions.onToggleCamera);
    this.btnBgm.addEventListener('click', actions.onToggleBgm);
    this.btnSound.addEventListener('click', actions.onToggleSound);
    this.btnPause.addEventListener('click', actions.onTogglePause);

    this.btnPauseMode.addEventListener('click', actions.onToggleMode);
    this.btnPauseAvatar.addEventListener('click', actions.onToggleAvatar);
    this.btnPauseFx.addEventListener('click', actions.onToggleFx);

    // Preset & Reset buttons inside Key Config Modal
    const btnPresetWasd = document.getElementById('btn-preset-wasd')!;
    const btnPresetZxc = document.getElementById('btn-preset-zxc')!;
    const btnPresetPadStd = document.getElementById('btn-preset-pad-std')!;
    const btnPresetPadNin = document.getElementById('btn-preset-pad-nin')!;
    const btnPresetReset = document.getElementById('btn-preset-reset')!;

    btnPresetWasd.addEventListener('click', () => actions.onApplyKeyboardPreset('wasd'));
    btnPresetZxc.addEventListener('click', () => actions.onApplyKeyboardPreset('arrows_zxc'));
    btnPresetPadStd.addEventListener('click', () => actions.onApplyGamepadPreset('standard'));
    btnPresetPadNin.addEventListener('click', () => actions.onApplyGamepadPreset('nintendo'));
    btnPresetReset.addEventListener('click', actions.onResetKeyConfig);

    // Build interactive binding table rows (7 actions + 4 keyboard movement keys)
    this.buildConfigRows(actions);
    this.configMenuButtons.push(
      btnPresetPadStd,
      btnPresetPadNin,
      btnPresetWasd,
      btnPresetZxc,
      btnPresetReset,
      btnConfigClose,
    );

    this.syncKeyConfigHints();
  }

  private buildConfigRows(actions: HudActions): void {
    this.configActionRowsEl.innerHTML = '';
    this.configMoveRowsEl.innerHTML = '';

    for (const actionId of PAD_ACTIONS) {
      const meta = ACTION_METAS.find((m) => m.id === actionId)!;
      const row = document.createElement('div');
      row.className = 'config-row';

      const info = document.createElement('div');
      info.className = 'config-action-info';
      const title = document.createElement('strong');
      title.textContent = meta.label;
      const desc = document.createElement('span');
      desc.textContent = meta.desc;
      info.append(title, desc);

      const keyBtn = document.createElement('button');
      keyBtn.type = 'button';
      keyBtn.className = 'bind-btn key-btn';
      keyBtn.addEventListener('click', () => actions.onRequestBindKey(actionId));
      this.keyBindButtons.set(actionId, keyBtn);

      const padBtn = document.createElement('button');
      padBtn.type = 'button';
      padBtn.className = 'bind-btn pad-btn';
      padBtn.addEventListener('click', () => actions.onRequestBindPad(actionId));
      this.padBindButtons.set(actionId, padBtn);

      row.append(info, keyBtn, padBtn);
      this.configActionRowsEl.appendChild(row);
      // Put Pad button before Key button in gamepad focus traversal order? Keep left-to-right natural:
      this.configMenuButtons.push(padBtn, keyBtn);
    }

    const moveShortLabels: Record<string, string> = {
      moveUp: '上 ↑',
      moveDown: '下 ↓',
      moveLeft: '左 ←',
      moveRight: '右 →',
    };
    for (const moveId of MOVE_ACTIONS) {
      const cell = document.createElement('div');
      cell.className = 'move-bind-cell';
      const lbl = document.createElement('span');
      lbl.textContent = moveShortLabels[moveId] ?? moveId;
      const keyBtn = document.createElement('button');
      keyBtn.type = 'button';
      keyBtn.className = 'bind-btn key-btn';
      keyBtn.addEventListener('click', () => actions.onRequestBindKey(moveId));
      this.keyBindButtons.set(moveId, keyBtn);
      cell.append(lbl, keyBtn);
      this.configMoveRowsEl.appendChild(cell);
      this.configMenuButtons.push(keyBtn);
    }
  }

  private getActiveMenuButtons(): HTMLElement[] {
    if (this.configOpen) return this.configMenuButtons;
    if (this.guideOpen) return [];
    if (this.currentPhase === 'title') return this.titleMenuButtons;
    if (this.currentPhase === 'paused') return this.pauseMenuButtons;
    if (this.currentPhase === 'clear' || this.currentPhase === 'defeat') return this.resultMenuButtons;
    return [];
  }

  private clearMenuFocusVisuals(): void {
    for (const btn of [
      ...this.titleMenuButtons,
      ...this.pauseMenuButtons,
      ...this.resultMenuButtons,
      ...this.configMenuButtons,
    ]) {
      btn.classList.remove('gp-focus');
    }
  }

  private renderMenuFocus(): void {
    this.clearMenuFocusVisuals();
    if (this.inputMode !== 'gamepad') return;
    const buttons = this.getActiveMenuButtons();
    if (buttons.length === 0) return;
    this.menuFocusIdx = ((this.menuFocusIdx % buttons.length) + buttons.length) % buttons.length;
    const target = buttons[this.menuFocusIdx];
    target.classList.add('gp-focus');
    if (this.configOpen) {
      target.scrollIntoView({ block: 'nearest' });
    }
  }

  public isConfigOpen(): boolean {
    return this.configOpen;
  }

  public setConfigOpen(open: boolean): void {
    this.configOpen = open;
    this.overlayConfig.classList.toggle('overlay-hidden', !open);
    if (open) {
      this.menuFocusIdx = 0;
      this.syncKeyConfigHints();
    }
    this.renderMenuFocus();
  }

  public setCapturingSlot(slot: CapturingSlot): void {
    this.capturingSlot = slot;
    this.syncConfigButtonLabels();
  }

  public setConfigStatusMessage(message: string, isCapturing = false): void {
    this.configStatusEl.textContent = message;
    this.configStatusEl.classList.toggle('capturing', isCapturing);
  }

  private syncConfigButtonLabels(): void {
    for (const [actionId, btn] of this.keyBindButtons) {
      const isCap = this.capturingSlot?.device === 'keyboard' && this.capturingSlot.action === actionId;
      btn.classList.toggle('capturing', isCap);
      btn.textContent = isCap ? 'キー入力待ち…' : this.keyConfig.formatKeysLabel(actionId);
    }
    for (const [actionId, btn] of this.padBindButtons) {
      const isCap = this.capturingSlot?.device === 'gamepad' && this.capturingSlot.action === actionId;
      btn.classList.toggle('capturing', isCap);
      btn.textContent = isCap ? 'ボタン入力待ち…' : this.keyConfig.formatPadsLabel(actionId);
    }
  }

  public syncKeyConfigHints(): void {
    this.syncConfigButtonLabels();

    const kMoveUp = formatKeyCodeShort(this.keyConfig.getPrimaryKey('moveUp'));
    const kMoveLeft = formatKeyCodeShort(this.keyConfig.getPrimaryKey('moveLeft'));
    const kMoveDown = formatKeyCodeShort(this.keyConfig.getPrimaryKey('moveDown'));
    const kMoveRight = formatKeyCodeShort(this.keyConfig.getPrimaryKey('moveRight'));
    const moveHint =
      kMoveUp === 'W' && kMoveLeft === 'A' && kMoveDown === 'S' && kMoveRight === 'D'
        ? '<kbd>WASD</kbd>/<kbd>矢印</kbd>'
        : kMoveUp === '↑' && kMoveLeft === '←' && kMoveDown === '↓' && kMoveRight === '→'
          ? '<kbd>矢印</kbd>'
          : `<kbd>${kMoveUp}${kMoveLeft}${kMoveDown}${kMoveRight}</kbd>`;

    const kJump = formatKeyCodeShort(this.keyConfig.getPrimaryKey('jump'));
    const kAtk = formatKeyCodeShort(this.keyConfig.getPrimaryKey('attack'));
    const kAct = formatKeyCodeShort(this.keyConfig.getPrimaryKey('action'));
    const kRoll = formatKeyCodeShort(this.keyConfig.getPrimaryKey('roll'));
    const kDash = formatKeyCodeShort(this.keyConfig.getPrimaryKey('dash'));
    const kGuide = formatKeyCodeShort(this.keyConfig.getPrimaryKey('guide'));
    const kPause = formatKeyCodeShort(this.keyConfig.getPrimaryKey('pause'));

    const pJump = formatPadButtonShort(this.keyConfig.getPrimaryPad('jump'));
    const pAtk = formatPadButtonShort(this.keyConfig.getPrimaryPad('attack'));
    const pAct = formatPadButtonShort(this.keyConfig.getPrimaryPad('action'));
    const pRoll = formatPadButtonShort(this.keyConfig.getPrimaryPad('roll'));
    const pDash = formatPadButtonShort(this.keyConfig.getPrimaryPad('dash'));
    const pPause = formatPadButtonShort(this.keyConfig.getPrimaryPad('pause'));
    const pGuide = formatPadButtonShort(this.keyConfig.getPrimaryPad('guide'));

    // Top HUD shortcut buttons
    this.btnGuide.textContent = `📖 図鑑 ${this.lastGuideCounts.found}/${this.lastGuideCounts.total} [${kGuide}]`;
    this.btnPause.textContent = `⏸ [${kPause}]`;

    // Minimap bottom quick-hints
    if (this.inputMode === 'gamepad') {
      this.minimapKeysEl.innerHTML =
        `<kbd>${pJump}</kbd>跳 · <kbd>${pAct}</kbd>持投 · <kbd>${pAtk}</kbd>斬 · <kbd>${pRoll}</kbd>回避 · <kbd>${pDash}</kbd>走`;
    } else {
      this.minimapKeysEl.innerHTML =
        `<kbd>${kJump}</kbd>跳 · <kbd>${kAct}</kbd>持投 · <kbd>${kAtk}</kbd>斬 · <kbd>${kRoll}</kbd>回避`;
    }

    // Title screen footer hints & gamepad pill
    this.titleFooterHintsEl.innerHTML =
      `<span>${moveHint} 8方向移動</span>` +
      `<span><kbd>${kJump}</kbd> ジャンプ</span>` +
      `<span><kbd>${kAct}</kbd>/<kbd>右クリック</kbd> 持つ・投げる</span>` +
      `<span><kbd>${kAtk}</kbd>/<kbd>左クリック</kbd> 剣斬り（空中で斬り落とし！）</span>` +
      `<span><kbd>${kRoll}</kbd> 回避ロール</span>` +
      `<span><kbd>${kDash}</kbd> ダッシュ</span>`;

    this.titleGamepadStatusEl.classList.toggle('connected', this.gamepadConnected);
    this.titleGamepadStatusEl.textContent = this.gamepadConnected
      ? `🎮 接続中：${this.gamepadName}（${pJump}跳 · ${pAtk}斬 · ${pAct}持投 · ${pRoll}回避 · ${pDash}走）`
      : `🎮 ゲームパッド対応（接続後ボタン押下で認識：${pJump}跳 · ${pAtk}斬 · ${pAct}持投 · ${pRoll}回避 · ${pDash}走）`;

    // Field Guide gamepad strip
    this.guidePadStripEl.innerHTML =
      `🎮 <strong>ゲームパッド操作</strong>：左スティック/十字＝移動 · <strong>${pJump}</strong>＝ジャンプ · <strong>${pAtk}</strong>＝剣斬り/斬り落とし · <strong>${pAct}</strong>＝持つ/投げる · <strong>${pRoll}</strong>＝回避 · <strong>${pDash}</strong>＝ダッシュ · <strong>${pPause}</strong>＝ポーズ · <strong>${pGuide}</strong>＝図鑑`;
  }

  public syncGamepadStatus(connected: boolean, padName: string): void {
    this.gamepadConnected = connected;
    this.gamepadName = padName;
    this.btnGamepad.classList.toggle('pad-hidden', !connected);
    this.btnGamepad.title = connected ? `ゲームパッド接続中：${padName}（クリックで操作設定）` : 'ゲームパッド未接続';
    this.syncKeyConfigHints();
  }

  public syncInputMode(mode: InputDeviceMode): void {
    this.inputMode = mode;
    this.syncKeyConfigHints();
    this.renderMenuFocus();
  }

  public moveMenuFocus(delta: -1 | 1): boolean {
    const buttons = this.getActiveMenuButtons();
    if (buttons.length === 0) return false;
    this.menuFocusIdx = (this.menuFocusIdx + delta + buttons.length) % buttons.length;
    this.renderMenuFocus();
    return true;
  }

  public activateFocusedMenuButton(): boolean {
    const buttons = this.getActiveMenuButtons();
    if (buttons.length === 0) return false;
    const idx = ((this.menuFocusIdx % buttons.length) + buttons.length) % buttons.length;
    buttons[idx].click();
    return true;
  }

  public activatePrimaryMenuButton(): boolean {
    const buttons = this.getActiveMenuButtons();
    if (buttons.length === 0) return false;
    buttons[0].click();
    return true;
  }

  public scrollGuide(axisY: number, dt: number): void {
    if (!this.guideOpen || !this.guideScrollCard) return;
    this.guideScrollCard.scrollTop += axisY * 420 * dt;
  }

  private ensureHpPips(maxHp: number): void {
    if (this.hpPipEls.length === maxHp) return;
    this.hpPipsWrap.innerHTML = '';
    this.hpPipEls = [];
    for (let i = 0; i < maxHp; i++) {
      const pip = document.createElement('span');
      pip.className = 'hp-pip filled';
      this.hpPipsWrap.appendChild(pip);
      this.hpPipEls.push(pip);
    }
  }

  public isGuideOpen(): boolean {
    return this.guideOpen;
  }

  public setGuideOpen(open: boolean, store: FieldGuideStore): void {
    this.guideOpen = open;
    if (open) {
      this.renderGuide(store);
      this.guideScrollCard.scrollTop = 0;
    }
    this.overlayGuide.classList.toggle('overlay-hidden', !open);
    this.renderMenuFocus();
  }

  public renderGuide(store: FieldGuideStore): void {
    const found = store.getDiscoveredCount();
    const total = store.getTotalCount();
    this.lastGuideCounts = { found, total };
    this.guideProgressEl.textContent = `${found} / ${total}`;
    const kGuide = formatKeyCodeShort(this.keyConfig.getPrimaryKey('guide'));
    this.btnGuide.textContent = `📖 図鑑 ${found}/${total} [${kGuide}]`;
    this.titleGuideEl.textContent = `${found} / ${total}`;

    this.guideGridEl.innerHTML = '';
    for (const entry of GUIDE_CATALOG) {
      const count = store.getDefeatCount(entry.id);
      const unlocked = count > 0;
      const card = document.createElement('div');
      card.className = `bestiary-item${unlocked ? '' : ' locked'}${entry.isBoss ? ' rare' : ''}`;

      const box = document.createElement('div');
      box.className = 'bestiary-sprite-box';
      const spr = document.createElement('div');
      spr.className = entry.cellSize === 48 ? 'bestiary-sprite boss-spr' : 'bestiary-sprite';
      spr.style.backgroundImage = `url('${entry.spriteUrl}')`;
      box.appendChild(spr);

      const info = document.createElement('div');
      info.className = 'bestiary-info';

      const nameRow = document.createElement('div');
      nameRow.className = 'bestiary-name-row';
      const nameEl = document.createElement('strong');
      nameEl.textContent = unlocked ? entry.name : '？？？';
      const countEl = document.createElement('span');
      countEl.className = 'bestiary-count';
      countEl.textContent = unlocked ? `HP ${entry.hp} · 討伐 ${count}` : '未発見';
      nameRow.append(nameEl, countEl);

      const habEl = document.createElement('div');
      habEl.className = 'bestiary-habitat';
      habEl.textContent = `生息地：${entry.habitat}`;

      const noteEl = document.createElement('div');
      noteEl.className = 'bestiary-note';
      noteEl.textContent = unlocked ? `${entry.note} 💡${entry.tip}` : 'このエリアで倒すと記録が開きます。';

      info.append(nameRow, habEl, noteEl);
      card.append(box, info);
      this.guideGridEl.appendChild(card);
    }
  }

  public syncTitleRecords(bestTimeSec: number | null, bestRank: ClearRank | null, store: FieldGuideStore): void {
    this.titleBestTimeEl.textContent = bestTimeSec !== null ? `${bestTimeSec.toFixed(1)}s` : '--.-s';
    this.titleBestRankEl.textContent = bestRank ?? '-';
    const found = store.getDiscoveredCount();
    const total = store.getTotalCount();
    this.lastGuideCounts = { found, total };
    this.titleGuideEl.textContent = `${found} / ${total}`;
    const kGuide = formatKeyCodeShort(this.keyConfig.getPrimaryKey('guide'));
    this.btnGuide.textContent = `📖 図鑑 ${found}/${total} [${kGuide}]`;
  }

  public syncPhase(phase: GamePhase): void {
    const phaseChanged = this.currentPhase !== phase;
    this.currentPhase = phase;
    const showHud = phase !== 'title';
    const playing = phase === 'playing';
    this.hudTop.classList.toggle('hud-hidden', !showHud);
    this.hudCombat.classList.toggle('hud-hidden', !showHud);
    this.hudCompass.classList.toggle('hud-hidden', !showHud);
    this.hudMinimapWrap.classList.toggle('hud-hidden', !showHud);
    this.touchControls.classList.toggle('touch-hidden', !(this.isCoarsePointer && playing));
    if (!showHud) {
      this.hudBoss.classList.add('hud-hidden');
      this.hudCombo.classList.add('hud-hidden');
    }

    this.overlayTitle.classList.toggle('overlay-hidden', phase !== 'title');
    this.overlayPause.classList.toggle('overlay-hidden', phase !== 'paused');
    const isEnd = phase === 'clear' || phase === 'defeat';
    this.overlayResult.classList.toggle('overlay-hidden', !isEnd);
    if (phaseChanged) {
      this.menuFocusIdx = 0;
    }
    this.renderMenuFocus();
  }

  public showResult(opts: {
    outcome: 'clear' | 'defeat';
    seals: number;
    shards: number;
    shardsTotal: number;
    defeated: number;
    throwsHit: number;
    maxCombo: number;
    elapsedSec: number;
    score?: number;
    rank?: ClearRank;
    noDamage?: boolean;
    allShards?: boolean;
    isNewBestTime?: boolean;
  }): void {
    this.resultBonuses.innerHTML = '';
    const addBonus = (label: string) => {
      const span = document.createElement('span');
      span.className = 'bonus-tag';
      span.textContent = label;
      this.resultBonuses.appendChild(span);
    };

    if (opts.outcome === 'clear' && opts.rank) {
      this.resultBadge.textContent = opts.isNewBestTime ? '✨ NEW RECORD!' : 'ADVENTURE 2 CLEAR!';
      this.resultTitle.textContent = 'こだま遺跡の宝玉を手に入れた！';
      this.resultDesc.textContent =
        opts.rank === 'S'
          ? '圧巻のアクション捌き！跳んで・持って・投げて遺跡を完全制覇しました！'
          : 'クリアおめでとう！全8個のマナの欠片やコンボ・ノーダメージで S ランクを狙おう！';

      this.resultRankMedal.className = `rank-medal rank-${opts.rank.toLowerCase()}`;
      this.resRankLetter.textContent = opts.rank;
      this.resTimeLabel.textContent = 'クリアタイム';
      this.resTime.textContent = `${opts.elapsedSec.toFixed(1)}s`;
      this.resScore.textContent = (opts.score ?? 0).toLocaleString();

      if (opts.isNewBestTime) addBonus('🏆 ベストタイム更新');
      if (opts.noDamage) addBonus('🛡️ ノーダメージ +600');
      if (opts.allShards) addBonus('💎 欠片コンプリート +400');
      if (opts.maxCombo >= 4) addBonus(`⚡ 最大 ${opts.maxCombo} CHAIN`);
      if (opts.throwsHit >= 5) addBonus('🏺 投げアクション達人');
    } else {
      this.resultBadge.textContent = 'KNOCKED OUT';
      this.resultTitle.textContent = '力尽きてしまった…';
      this.resultDesc.textContent = '草やツボを割ると回復キャンディが出ます！回避ロール [Q] やジャンプで安全に戦おう。';
      this.resultRankMedal.className = 'rank-medal rank-none';
      this.resRankLetter.textContent = '-';
      this.resTimeLabel.textContent = '集めた紋章';
      this.resTime.textContent = `${opts.seals} / 3`;
      this.resScore.textContent = '---';
    }
    this.resCombat.textContent = `欠片 ${opts.shards}/${opts.shardsTotal} · 討伐 ${opts.defeated}`;
  }

  public syncControls(opts: {
    mode: GameMode;
    avatar: AvatarVariant;
    camera: CameraPreset;
    fx: boolean;
    bgm: boolean;
    sound: boolean;
  }): void {
    this.btnCamera.textContent = ZOOM_LABELS[opts.camera];
    this.btnBgm.classList.toggle('active', opts.bgm);
    this.btnSound.classList.toggle('active', opts.sound);

    this.btnPauseMode.textContent = `モード：${opts.mode === 'adventure' ? '遺跡の冒険' : 'フリー散策'}`;
    this.btnPauseAvatar.textContent = AVATAR_LABELS[opts.avatar];
    this.btnPauseFx.textContent = `光演出 [H]：${opts.fx ? 'ON' : 'OFF'}`;
    this.btnPauseFx.classList.toggle('active', opts.fx);

    for (const el of this.fxLayers) {
      el.classList.toggle('fx-off', !opts.fx);
    }
  }

  public updateStats(opts: {
    seals: readonly SealItem[];
    shards: number;
    shardsTotal: number;
    defeated: number;
    comboCount: number;
    elapsedSec: number;
    player: PlayerSnapshot;
    boss: BossGolemState;
    nearestHint: string;
  }): void {
    this.sealPipWind.classList.toggle('lit', opts.seals.some((s) => s.id === 'wind' && s.collected));
    this.sealPipEarth.classList.toggle('lit', opts.seals.some((s) => s.id === 'earth' && s.collected));
    this.sealPipFlame.classList.toggle('lit', opts.seals.some((s) => s.id === 'flame' && s.collected));
    this.shardsEl.textContent = `${opts.shards}/${opts.shardsTotal}`;
    this.defeatedEl.textContent = `${opts.defeated}`;
    this.timerEl.textContent = `${opts.elapsedSec.toFixed(1)}s`;

    // Mini-Boss HP Bar (visible while fighting イワゴロン!)
    const showBoss = opts.boss.active && !opts.boss.defeated;
    this.hudBoss.classList.toggle('hud-hidden', !showBoss);
    if (showBoss) {
      const pct = Math.max(0, Math.min(100, (opts.boss.hp / opts.boss.maxHp) * 100));
      this.bossFillEl.style.width = `${pct}%`;
      this.bossFillEl.classList.toggle('stunned', opts.boss.aiState === 'stunned');
      this.bossStateEl.textContent =
        opts.boss.aiState === 'stunned'
          ? '⚡ 気絶中！剣で攻撃チャンス！'
          : '🛡️ 装甲あり（ボム実・ツボ投げで破壊！）';
    }

    // Combo Badge
    const showCombo = opts.comboCount >= 2;
    this.hudCombo.classList.toggle('hud-hidden', !showCombo);
    if (showCombo) {
      this.hudComboText.textContent = `${opts.comboCount} CHAIN!`;
    }

    // HP & Power Gauge & Carrying Status
    this.ensureHpPips(opts.player.maxHp);
    for (let i = 0; i < this.hpPipEls.length; i++) {
      this.hpPipEls[i].classList.toggle('filled', i < opts.player.hp);
    }
    this.hpTextEl.textContent = `${opts.player.hp}/${opts.player.maxHp}`;

    const pct = Math.round(opts.player.chargeGauge * 100);
    const isReady = pct >= 100;
    this.powerFillEl.style.width = `${pct}%`;
    this.powerFillEl.classList.toggle('ready', isReady);
    this.powerPctEl.textContent = `${pct}%`;
    this.powerPctEl.classList.toggle('ready', isReady);

    if (opts.player.carryingKind) {
      this.hudCarryRow.classList.remove('carry-hidden');
      const throwHint =
        this.inputMode === 'gamepad'
          ? `${formatPadButtonShort(this.keyConfig.getPrimaryPad('action'))}・${formatPadButtonShort(this.keyConfig.getPrimaryPad('attack'))}`
          : `${formatKeyCodeShort(this.keyConfig.getPrimaryKey('action'))}/クリック`;
      const carryText: Record<ThrowableKind, string> = {
        pot: `🏺 ツボ（[${throwHint}]で投げる）`,
        rock: `🪨 重石（スイッチへ運ぶ／[${throwHint}]で投げる）`,
        bomb: `💣 ボム実（[${throwHint}]で早く投げよう！）`,
        'beetle-shell': `🐞 コロン玉（[${throwHint}]でボウリング投げ！）`,
      };
      this.hudCarryText.textContent = carryText[opts.player.carryingKind];
    } else {
      this.hudCarryRow.classList.add('carry-hidden');
    }

    // 8-Way Compass & Action State Monitor
    this.compassDirLabel.textContent = opts.player.dirName;
    for (const pip of this.dirPips) {
      pip.classList.toggle('active', pip.dataset.dir === opts.player.dirName);
    }
    if (opts.player.attack.active) {
      if (opts.player.attack.plungePhase !== 'none') {
        this.hudStateEl.textContent = opts.player.attack.isPowerStrike ? '黄金斬り落とし！' : '斬り落とし！';
      } else if (opts.player.attack.kind === 'just-counter') {
        this.hudStateEl.textContent = 'ジャストカウンター！';
      } else if (opts.player.attack.kind === 'spin') {
        this.hudStateEl.textContent = opts.player.attack.isPowerStrike ? '黄金回転斬り！' : '回転斬り！';
      } else if (opts.player.attack.kind === 'roll-strike') {
        this.hudStateEl.textContent = opts.player.attack.isPowerStrike ? '黄金ローリング斬り' : 'ローリング斬り';
      } else if (opts.player.attack.kind === 'dash-thrust') {
        this.hudStateEl.textContent = opts.player.attack.isPowerStrike ? '黄金ダッシュ突き' : 'ダッシュ突き';
      } else {
        this.hudStateEl.textContent = opts.player.attack.isPowerStrike ? '黄金強斬撃！' : '剣斬り';
      }
    } else if (opts.player.spinCharge > 0) {
      this.hudStateEl.textContent = opts.player.spinCharge >= 1 ? '回転斬りOK！' : '回転溜め中…';
    } else if (opts.player.rolling) {
      this.hudStateEl.textContent = opts.player.justDodgeBuffTimer > 0 ? 'ジャスト回避！' : '回避ロール';
    } else if (opts.player.throwAnimTimer > 0) {
      this.hudStateEl.textContent = 'なげる！';
    } else if (opts.player.carryingKind) {
      this.hudStateEl.textContent = !opts.player.grounded ? '運びジャンプ' : opts.player.isMoving ? '運び歩き' : '持ち上げ中';
    } else if (!opts.player.grounded) {
      this.hudStateEl.textContent = opts.player.vy > 0 ? 'ジャンプ上昇' : 'ジャンプ降下';
    } else if (opts.player.justDodgeBuffTimer > 0) {
      this.hudStateEl.textContent = '反撃チャンス！';
    } else {
      this.hudStateEl.textContent = opts.player.isDashing ? 'ダッシュ' : opts.player.isMoving ? '歩行中' : '待機';
    }

    const elevLvl = opts.player.groundY >= 16 ? '高台 2F' : opts.player.groundY > 2 ? '階段' : '平地 1F';
    this.hudElevEl.textContent = opts.player.airY > 1 ? `${elevLvl} +${Math.round(opts.player.airY)}` : elevLvl;
    this.hudNearestEl.textContent = opts.nearestHint;
  }

  public showAreaBanner(areaTitle: string, durationMs = 2100): void {
    this.areaBanner.textContent = `― ${areaTitle} ―`;
    this.areaBanner.classList.remove('area-hidden');
    if (this.areaBannerTimer !== null) window.clearTimeout(this.areaBannerTimer);
    this.areaBannerTimer = window.setTimeout(() => {
      this.areaBanner.classList.add('area-hidden');
    }, durationMs);
  }

  public hideAreaBanner(): void {
    this.areaBanner.classList.add('area-hidden');
    if (this.areaBannerTimer !== null) {
      window.clearTimeout(this.areaBannerTimer);
      this.areaBannerTimer = null;
    }
  }

  public showToast(message: string, durationMs = 2400): void {
    this.toastBanner.textContent = message;
    this.toastBanner.classList.remove('toast-hidden');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastBanner.classList.add('toast-hidden');
    }, durationMs);
  }
}
