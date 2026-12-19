import { RetroSfx } from './audio/retroSfx';
import { GameStateManager } from './game/gameState';
import { FieldGuideStore } from './game/guide';
import { InputManager } from './game/input';
import {
  ACTION_METAS,
  KeyConfigStore,
  formatKeyCodeShort,
  formatPadButton,
  formatPadButtonShort,
  type ActionId,
  type GamepadPresetId,
  type KeyboardPresetId,
  type PadBindableActionId,
} from './game/keyConfig';
import { PlayerController } from './game/player';
import type { AvatarVariant, CameraPreset, GameMode } from './game/types';
import { buildWorldMap } from './game/worldMap';
import { WorldSim } from './game/worldSim';
import { Pixel2dRenderer } from './render/pixel2dRenderer';
import { HudController } from './ui/hud';
import { MiniMapRenderer } from './ui/minimap';

const AVATAR_ORDER: AvatarVariant[] = ['hero', 'base', 'partmap'];
const ZOOM_ORDER: CameraPreset[] = ['standard', 'cinematic', 'classic'];

function bindTouchControls(input: InputManager): void {
  const pad = document.getElementById('touch-pad');
  const knob = document.getElementById('touch-knob');
  const btnAtk = document.getElementById('touch-attack');
  const btnJump = document.getElementById('touch-jump');
  const btnAct = document.getElementById('touch-action');
  const btnRoll = document.getElementById('touch-roll');
  if (!pad || !knob || !btnAtk || !btnJump || !btnAct || !btnRoll) return;

  let activeId: number | null = null;
  const maxR = 34;

  const updateStick = (clientX: number, clientY: number) => {
    const rect = pad.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(dy, dx);
    knob.style.transform = `translate(calc(-50% + ${Math.cos(ang) * clamped}px), calc(-50% + ${Math.sin(ang) * clamped}px))`;
    if (dist > 8) input.setVirtualMove(dx / dist, dy / dist);
    else input.setVirtualMove(0, 0);
  };

  pad.addEventListener('pointerdown', (e) => {
    activeId = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerId === activeId) updateStick(e.clientX, e.clientY);
  });
  const resetStick = (e: PointerEvent) => {
    if (e.pointerId !== activeId) return;
    activeId = null;
    knob.style.transform = 'translate(-50%, -50%)';
    input.setVirtualMove(0, 0);
  };
  pad.addEventListener('pointerup', resetStick);
  pad.addEventListener('pointercancel', resetStick);

  btnAtk.addEventListener('pointerdown', (e) => { e.preventDefault(); input.queueAttack(); });
  btnJump.addEventListener('pointerdown', (e) => { e.preventDefault(); input.queueJump(); });
  btnAct.addEventListener('pointerdown', (e) => { e.preventDefault(); input.queueAction(); });
  btnRoll.addEventListener('pointerdown', (e) => { e.preventDefault(); input.queueRoll(); });
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;

  const mapData = buildWorldMap();
  const player = new PlayerController();
  const sim = new WorldSim(mapData);
  const gameState = new GameStateManager();
  const guide = new FieldGuideStore();
  const keyConfig = new KeyConfigStore();
  const sfx = new RetroSfx();
  const renderer = new Pixel2dRenderer(canvas, mapData);
  const minimap = new MiniMapRenderer(minimapCanvas);

  let avatarIdx = 0;
  let zoomIdx = 0;
  let fxEnabled = true;
  let hitstopTimer = 0;
  let slowmoTimer = 0;
  let slowmoScale = 1.0;
  let bossFinishTimer = 0;
  let bossFinishNextBurst = 0;
  let lastAreaId = '';
  let wasPlayingBeforeGuide = false;
  let wasPlayingBeforeConfig = false;

  const triggerSlowmo = (durationSec: number, scale: number): void => {
    if (durationSec > slowmoTimer || scale < slowmoScale) {
      slowmoTimer = Math.max(slowmoTimer, durationSec);
      slowmoScale = Math.min(slowmoScale, scale);
    }
  };

  const getAreaInfo = (x: number, z: number): { id: string; title: string } => {
    if (z <= -9.2) return { id: 'sanctuary', title: '北・こだま聖域' };
    if (x <= -7.2) return { id: 'wind', title: '西・風の段丘' };
    if (x >= 7.2 && z < 6.5) return { id: 'earth', title: '東・大地の段丘' };
    if (x >= 6.0 && z >= 6.5) return { id: 'flame', title: '南東・炎の遺跡' };
    return { id: 'plaza', title: 'こだま広場' };
  };

  const syncVisualOptions = (): void => {
    const avatar = AVATAR_ORDER[avatarIdx];
    const zoom = ZOOM_ORDER[zoomIdx];
    renderer.setAvatarVariant(avatar);
    renderer.setCameraPreset(zoom);
    renderer.setLightingEnabled(fxEnabled);
    hud.syncControls({
      mode: gameState.mode,
      avatar,
      camera: zoom,
      fx: fxEnabled,
      bgm: sfx.bgmEnabled,
      sound: sfx.sfxEnabled,
    });
    hud.syncTitleRecords(gameState.bestTimeSec, gameState.bestRank, guide);
  };

  const startMode = (mode: GameMode): void => {
    sfx.playClick();
    sfx.setBgmTheme('ruins');
    sfx.startBgm();
    hitstopTimer = 0;
    slowmoTimer = 0;
    slowmoScale = 1.0;
    bossFinishTimer = 0;
    bossFinishNextBurst = 0;
    lastAreaId = 'plaza';
    input.cancelCapture();
    hud.hideAreaBanner();
    hud.setConfigOpen(false);
    hud.setGuideOpen(false, guide);
    wasPlayingBeforeConfig = false;
    wasPlayingBeforeGuide = false;
    player.reset();
    sim.reset(mode);
    renderer.resetCameraAnchor(player.x, player.z);
    gameState.start(mode);
    hud.syncPhase(gameState.phase);
    syncVisualOptions();
    hud.showToast(
      mode === 'adventure'
        ? '⚔️ 西・東・南東の3つの紋章を集めて北のこだま聖域を開こう！'
        : '🌿 フリー散策：北の聖域橋も解放済み！自由にジャンプ＆投げを試そう！',
      3000,
    );
  };

  const returnToTitle = (): void => {
    sfx.playClick();
    sfx.stopBgm();
    sfx.setBgmTheme('ruins');
    slowmoTimer = 0;
    slowmoScale = 1.0;
    bossFinishTimer = 0;
    lastAreaId = '';
    input.cancelCapture();
    hud.hideAreaBanner();
    hud.setConfigOpen(false);
    hud.setGuideOpen(false, guide);
    wasPlayingBeforeConfig = false;
    wasPlayingBeforeGuide = false;
    player.reset();
    sim.reset('adventure');
    gameState.returnToTitle();
    hud.syncPhase(gameState.phase);
    syncVisualOptions();
  };

  const togglePause = (): void => {
    if (hud.isConfigOpen()) {
      toggleConfig();
      return;
    }
    if (hud.isGuideOpen()) {
      toggleGuide();
      return;
    }
    if (gameState.phase !== 'playing' && gameState.phase !== 'paused') return;
    sfx.playClick();
    gameState.togglePause();
    hud.syncPhase(gameState.phase);
  };

  const toggleConfig = (): void => {
    if (gameState.phase === 'clear' || gameState.phase === 'defeat' || gameState.phase === 'clearing') {
      return;
    }
    sfx.playClick();
    if (hud.isConfigOpen()) {
      input.cancelCapture();
      hud.setCapturingSlot(null);
      hud.setConfigOpen(false);
      if (wasPlayingBeforeConfig && gameState.phase === 'paused') {
        gameState.togglePause();
        hud.syncPhase(gameState.phase);
      }
      wasPlayingBeforeConfig = false;
    } else {
      if (hud.isGuideOpen()) {
        hud.setGuideOpen(false, guide);
      }
      wasPlayingBeforeConfig = gameState.phase === 'playing' || wasPlayingBeforeGuide;
      wasPlayingBeforeGuide = false;
      if (gameState.phase === 'playing') {
        gameState.togglePause();
        hud.syncPhase('playing');
      }
      hud.setConfigStatusMessage(
        '変更したい項目をクリックして、割り当てたいキー／ボタンを押してください（重複時は自動で入れ替え・自動保存）。',
        false,
      );
      hud.setConfigOpen(true);
    }
  };

  const toggleGuide = (): void => {
    if (gameState.phase === 'clear' || gameState.phase === 'defeat' || gameState.phase === 'clearing') {
      return;
    }
    sfx.playClick();
    if (hud.isGuideOpen()) {
      hud.setGuideOpen(false, guide);
      if (wasPlayingBeforeGuide && gameState.phase === 'paused') {
        gameState.togglePause();
        hud.syncPhase(gameState.phase);
      }
      wasPlayingBeforeGuide = false;
    } else {
      if (hud.isConfigOpen()) {
        input.cancelCapture();
        hud.setCapturingSlot(null);
        hud.setConfigOpen(false);
      }
      wasPlayingBeforeGuide = gameState.phase === 'playing' || wasPlayingBeforeConfig;
      wasPlayingBeforeConfig = false;
      if (gameState.phase === 'playing') {
        gameState.togglePause();
        hud.syncPhase('playing');
      }
      hud.setGuideOpen(true, guide);
    }
  };

  const toggleAvatar = (): void => {
    avatarIdx = (avatarIdx + 1) % AVATAR_ORDER.length;
    sfx.playClick();
    syncVisualOptions();
    const names: Record<AvatarVariant, string> = {
      hero: '冒険者（全8アクション32×32）',
      base: '32×32 ベース素体（8方向アクション）',
      partmap: '32×32 部位色分けガイド',
    };
    hud.showToast(`表示切替：${names[AVATAR_ORDER[avatarIdx]]}`);
  };

  const toggleCamera = (): void => {
    zoomIdx = (zoomIdx + 1) % ZOOM_ORDER.length;
    sfx.playClick();
    syncVisualOptions();
  };

  const toggleFx = (): void => {
    fxEnabled = !fxEnabled;
    sfx.playClick();
    syncVisualOptions();
    hud.showToast(fxEnabled ? '16-bit 光演出・蛍：ON' : '素のドット絵表示（光演出OFF）');
  };

  const toggleBgm = (): void => {
    sfx.setBgmEnabled(!sfx.bgmEnabled);
    sfx.playClick();
    syncVisualOptions();
    hud.showToast(sfx.bgmEnabled ? '🎵 こだま遺跡BGM：ON' : '🎵 こだま遺跡BGM：OFF');
  };

  const toggleSound = (): void => {
    sfx.sfxEnabled = !sfx.sfxEnabled;
    if (sfx.sfxEnabled) sfx.playClick();
    syncVisualOptions();
  };

  const retryGame = (): void => {
    if (gameState.phase === 'title') return;
    startMode(gameState.mode);
  };

  const getActionLabel = (id: ActionId): string =>
    ACTION_METAS.find((m) => m.id === id)?.label ?? id;

  let activeCaptureKey: string | null = null;

  const requestBindKey = (action: ActionId): void => {
    const token = `key:${action}`;
    if (activeCaptureKey === token && input.isCapturing()) {
      activeCaptureKey = null;
      input.cancelCapture();
      hud.setCapturingSlot(null);
      hud.setConfigStatusMessage('キー変更をキャンセルしました。', false);
      return;
    }
    input.cancelCapture();
    activeCaptureKey = token;
    sfx.playClick();
    hud.setCapturingSlot({ device: 'keyboard', action });
    hud.setConfigStatusMessage(`⌨️ 「${getActionLabel(action)}」に割り当てるキーを押してください…（Escでキャンセル）`, true);
    input.startCapture({
      device: 'keyboard',
      action,
      onDone: (code) => {
        activeCaptureKey = null;
        hud.setCapturingSlot(null);
        if (!code) {
          hud.setConfigStatusMessage('キー変更をキャンセルしました。', false);
          return;
        }
        const { swappedWith } = keyConfig.bindKey(action, code);
        sfx.playClick();
        const keyName = formatKeyCodeShort(code);
        const swapNote = swappedWith ? `（「${getActionLabel(swappedWith)}」と入れ替え）` : '';
        hud.setConfigStatusMessage(`✅ 「${getActionLabel(action)}」を [${keyName}] に設定しました${swapNote}`, false);
      },
    });
  };

  const requestBindPad = (action: PadBindableActionId): void => {
    const token = `pad:${action}`;
    if (activeCaptureKey === token && input.isCapturing()) {
      activeCaptureKey = null;
      input.cancelCapture();
      hud.setCapturingSlot(null);
      hud.setConfigStatusMessage('ボタン変更をキャンセルしました。', false);
      return;
    }
    input.cancelCapture();
    activeCaptureKey = token;
    sfx.playClick();
    hud.setCapturingSlot({ device: 'gamepad', action });
    const padHint = input.isGamepadConnected()
      ? `🎮 「${getActionLabel(action)}」に割り当てるパッドのボタンを押してください…（Escでキャンセル）`
      : `🎮 パッドを接続して「${getActionLabel(action)}」に割り当てるボタンを押してください…（Escでキャンセル）`;
    hud.setConfigStatusMessage(padHint, true);
    input.startCapture({
      device: 'gamepad',
      action,
      onDone: (btnIdx) => {
        activeCaptureKey = null;
        hud.setCapturingSlot(null);
        if (btnIdx === null) {
          hud.setConfigStatusMessage('ボタン変更をキャンセルしました。', false);
          return;
        }
        const { swappedWith } = keyConfig.bindPad(action, btnIdx);
        sfx.playClick();
        input.vibrate(45, 0.2, 0.25);
        const btnName = formatPadButton(btnIdx);
        const swapNote = swappedWith ? `（「${getActionLabel(swappedWith)}」と入れ替え）` : '';
        hud.setConfigStatusMessage(`✅ 「${getActionLabel(action)}」を [${btnName}] に設定しました${swapNote}`, false);
      },
    });
  };

  const applyKeyboardPreset = (preset: KeyboardPresetId): void => {
    input.cancelCapture();
    activeCaptureKey = null;
    hud.setCapturingSlot(null);
    keyConfig.applyKeyboardPreset(preset);
    sfx.playClick();
    hud.setConfigStatusMessage(
      preset === 'wasd'
        ? '⌨️ キーボードを「標準 (WASD + Space/Z/E/Q)」に設定しました。'
        : '⌨️ キーボードを「レトロ (矢印 + Z斬/X跳/C持投/A回避)」に設定しました。',
      false,
    );
  };

  const applyGamepadPreset = (preset: GamepadPresetId): void => {
    input.cancelCapture();
    activeCaptureKey = null;
    hud.setCapturingSlot(null);
    keyConfig.applyGamepadPreset(preset);
    sfx.playClick();
    input.vibrate(55, 0.22, 0.25);
    hud.setConfigStatusMessage(
      preset === 'standard'
        ? '🎮 ゲームパッドを「標準 (Xbox/PS風：A/×跳・X/□斬・B/○持投・R1回避)」に設定しました。'
        : '🎮 ゲームパッドを「Nintendo風 (A跳・Y斬・X持投・B/R1回避)」に設定しました。',
      false,
    );
  };

  const resetKeyConfig = (): void => {
    input.cancelCapture();
    activeCaptureKey = null;
    hud.setCapturingSlot(null);
    keyConfig.resetAll();
    sfx.playClick();
    hud.setConfigStatusMessage('↺ キーボード・ゲームパッドを初期設定に戻しました。', false);
  };

  const hud = new HudController(
    {
      onStartAdventure: () => startMode('adventure'),
      onStartFree: () => startMode('free'),
      onRetry: () => startMode('adventure'),
      onSwitchToFree: () => startMode('free'),
      onReturnToTitle: returnToTitle,
      onTogglePause: togglePause,
      onToggleGuide: toggleGuide,
      onToggleConfig: toggleConfig,
      onToggleMode: () => startMode(gameState.mode === 'adventure' ? 'free' : 'adventure'),
      onToggleAvatar: toggleAvatar,
      onToggleCamera: toggleCamera,
      onToggleFx: toggleFx,
      onToggleBgm: toggleBgm,
      onToggleSound: toggleSound,
      onRequestBindKey: requestBindKey,
      onRequestBindPad: requestBindPad,
      onApplyKeyboardPreset: applyKeyboardPreset,
      onApplyGamepadPreset: applyGamepadPreset,
      onResetKeyConfig: resetKeyConfig,
    },
    keyConfig,
  );

  const syncRendererActionLabel = (): void => {
    const label =
      input.getInputMode() === 'gamepad'
        ? formatPadButtonShort(keyConfig.getPrimaryPad('action'))
        : formatKeyCodeShort(keyConfig.getPrimaryKey('action'));
    renderer.setActionHintLabel(label);
  };

  keyConfig.onChange(() => {
    hud.syncKeyConfigHints();
    syncRendererActionLabel();
  });

  const input = new InputManager(
    canvas,
    {
      onTogglePause: togglePause,
      onToggleGuide: toggleGuide,
      onToggleAvatar: toggleAvatar,
      onToggleCamera: toggleCamera,
      onToggleFx: toggleFx,
      onToggleSound: toggleSound,
      onToggleBgm: toggleBgm,
      onRetry: retryGame,
      onGamepadChange: (connected, padName) => {
        hud.syncGamepadStatus(connected, padName);
        if (connected) {
          hud.showToast(`🎮 ゲームパッド接続（${padName}）— ⚙️設定からボタン変更できます`, 3400);
        } else {
          hud.showToast('🎮 ゲームパッドの接続が切れました（キーボード操作に戻ります）', 2400);
        }
      },
      onInputDeviceChange: (mode) => {
        hud.syncInputMode(mode);
        syncRendererActionLabel();
      },
    },
    keyConfig,
  );

  syncRendererActionLabel();

  bindTouchControls(input);
  hud.syncPhase(gameState.phase);
  syncVisualOptions();

  let prevTimeMs = performance.now();
  let totalTimeSec = 0;

  const loop = (nowMs: number): void => {
    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - prevTimeMs) / 1000));
    prevTimeMs = nowMs;

    const frozen = gameState.phase === 'paused' || hud.isGuideOpen() || hud.isConfigOpen();
    if (!frozen) totalTimeSec += rawDt;

    // Dramatic Boss Finish Staggered Fireworks!
    if (!frozen && bossFinishTimer > 0) {
      bossFinishTimer = Math.max(0, bossFinishTimer - rawDt);
      bossFinishNextBurst -= rawDt;
      if (bossFinishNextBurst <= 0) {
        bossFinishNextBurst = 0.17;
        const ox = (Math.random() - 0.5) * 2.2;
        const oz = (Math.random() - 0.5) * 1.6;
        renderer.spawnExplosion(sim.boss.x + ox, sim.boss.z + oz, sim.boss.groundY + 12 + Math.random() * 14);
        renderer.triggerShake(3.2, 0.14);
      }
    }

    // Smooth Time-Scale Slow-Mo (Just Dodge, Enemy KO, Boss Finisher!)
    let activeScale = 1.0;
    if (!frozen && slowmoTimer > 0) {
      slowmoTimer = Math.max(0, slowmoTimer - rawDt);
      activeScale = slowmoScale;
      if (slowmoTimer <= 0) slowmoScale = 1.0;
    }

    const cinematicLock = renderer.isCinematicActive() && bossFinishTimer <= 0;
    let simDt = frozen || cinematicLock ? 0 : rawDt * activeScale;
    if (!frozen && hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - rawDt);
      simDt = 0;
    }

    const inMenu = gameState.phase !== 'playing' || hud.isGuideOpen() || hud.isConfigOpen();
    const { input: inputState, menu: menuInput } = input.sample(rawDt, inMenu);

    // Handle Gamepad navigation across Title, Pause, Result, Field Guide & Key Config overlays
    if (inMenu && !input.isCapturing()) {
      if (hud.isConfigOpen()) {
        if (menuInput.navDir !== 0) {
          if (hud.moveMenuFocus(menuInput.navDir)) sfx.playClick();
        }
        if (menuInput.confirmPressed) {
          hud.activateFocusedMenuButton();
        } else if (menuInput.cancelPressed || menuInput.startPressed) {
          toggleConfig();
        }
      } else if (hud.isGuideOpen()) {
        if (Math.abs(menuInput.scrollY) > 0.05) {
          hud.scrollGuide(menuInput.scrollY, rawDt);
        }
        if (menuInput.cancelPressed || menuInput.selectPressed || menuInput.startPressed) {
          toggleGuide();
        }
      } else {
        if (menuInput.navDir !== 0) {
          if (hud.moveMenuFocus(menuInput.navDir)) sfx.playClick();
        }
        if (menuInput.confirmPressed) {
          hud.activateFocusedMenuButton();
        } else if (menuInput.startPressed) {
          if (gameState.phase === 'paused') {
            togglePause();
          } else {
            hud.activatePrimaryMenuButton();
          }
        } else if (menuInput.cancelPressed) {
          if (gameState.phase === 'paused') togglePause();
        } else if (menuInput.selectPressed) {
          if (gameState.phase === 'title' || gameState.phase === 'paused') toggleGuide();
        }
      }
    }

    const allowPlay = gameState.phase === 'playing' && !hud.isGuideOpen() && !hud.isConfigOpen() && !cinematicLock;

    // Update Hero (8-way move, jump, roll, sword slash, elevation physics!)
    const snapshot = player.update(
      simDt,
      inputState,
      mapData.colliders,
      sim.cuttables,
      sim.crackedRocks,
      sim.bridges,
      allowPlay,
    );

    // Player movement audio & particles
    if (snapshot.stepEvent) {
      if (snapshot.isDashing && snapshot.carryingId === null) {
        renderer.spawnSprintDust(snapshot.x, snapshot.z, snapshot.groundY, snapshot.dirIndex);
      } else {
        renderer.spawnFootDust(snapshot.x, snapshot.z, snapshot.groundY, snapshot.isDashing);
      }
      sfx.playStep(snapshot.isDashing);
    }
    if (snapshot.jumpStarted) {
      renderer.spawnFootDust(snapshot.x, snapshot.z, snapshot.groundY, true);
      sfx.playJump(snapshot.carryingId !== null);
    }
    if (snapshot.landedEvent) {
      renderer.spawnFootDust(snapshot.x, snapshot.z, snapshot.groundY, true);
      sfx.playLand();
    }
    if (snapshot.rollStarted) {
      renderer.spawnFootDust(snapshot.x, snapshot.z, snapshot.groundY, true);
      sfx.playRoll();
    }
    if (snapshot.waterSplashEvent) {
      renderer.spawnWaterSplash(snapshot.x, snapshot.z);
      sfx.playSplash();
      if (gameState.mode === 'adventure') {
        if (player.applyDamage(1, snapshot.x, snapshot.z)) {
          gameState.tookDamage = true;
          sim.addPopup(snapshot.x, snapshot.z, snapshot.y + 8, '-1 ぽちゃん！', '#8ee4ff', false);
        }
      } else {
        sim.addPopup(snapshot.x, snapshot.z, snapshot.y + 8, 'ぽちゃん！', '#8ee4ff', false);
      }
    }
    if (snapshot.spinChargeJustReady && allowPlay) {
      sfx.playSpinChargeReady();
      input.vibrate(35, 0.14, 0.24);
    }
    if (snapshot.attackStarted) {
      if (snapshot.attackKind === 'just-counter') {
        sfx.playJustCounter();
        renderer.spawnJustCounterBurst(snapshot.x, snapshot.z, snapshot.groundY, snapshot.attack.dirIndex);
        renderer.triggerShake(3.0, 0.14);
        input.vibrate(95, 0.5, 0.38);
      } else if (snapshot.attackKind === 'spin') {
        sfx.playSpinSlash(snapshot.attackIsPower);
        renderer.spawnSpinBurst(snapshot.x, snapshot.z, snapshot.groundY, snapshot.attackIsPower);
        renderer.triggerShake(snapshot.attackIsPower ? 2.6 : 1.6);
        input.vibrate(85, snapshot.attackIsPower ? 0.42 : 0.28, 0.32);
      } else if (snapshot.attackKind === 'roll-strike' || snapshot.attackKind === 'dash-thrust') {
        sfx.playDashStrike(snapshot.attackIsPower);
        renderer.spawnFootDust(snapshot.x, snapshot.z, snapshot.groundY, true);
        input.vibrate(50, snapshot.attackIsPower ? 0.28 : 0.18, 0.22);
      } else {
        sfx.playSwordSlash(snapshot.attackIsPower);
      }
    }
    if (snapshot.plungeImpactEvent) {
      renderer.spawnPlungeImpact(
        snapshot.x,
        snapshot.z,
        snapshot.groundY,
        snapshot.attack.dirIndex,
        snapshot.attack.isPowerStrike,
      );
      renderer.triggerShake(snapshot.attack.isPowerStrike ? 3.8 : 2.5);
      sfx.playPlungeImpact(snapshot.attack.isPowerStrike);
      input.vibrate(snapshot.attack.isPowerStrike ? 115 : 80, snapshot.attack.isPowerStrike ? 0.55 : 0.35, 0.3);
    }
    if (snapshot.gaugeJustReady && allowPlay) {
      sfx.playGaugeReady();
    }

    // Update World Simulation (Throwables, Gimmicks, Puzzles, Enemies, Mini-Boss!)
    const ev = sim.update(simDt, inputState, player, snapshot, gameState.mode, allowPlay);

    if (ev.hitstopSec > 0) hitstopTimer = Math.max(hitstopTimer, ev.hitstopSec);
    if (ev.shakePx > 0) renderer.triggerShake(ev.shakePx);

    if (ev.grabStarted) sfx.playGrab(ev.grabStarted === 'rock');
    if (ev.throwStarted) sfx.playThrow();

    for (const cut of ev.cutEvents) {
      renderer.spawnLeafBurst(cut.x, cut.z, cut.y, cut.kind);
      sfx.playGrassCut();
    }
    for (const pb of ev.potBreaks) {
      renderer.spawnPotBreak(pb.x, pb.z, pb.y);
      sfx.playPotBreak();
    }
    for (const rt of ev.rockThuds) {
      renderer.spawnFootDust(rt.x, rt.z, rt.y, true);
      sfx.playRockThud();
    }
    for (const ex of ev.explosions) {
      renderer.spawnExplosion(ex.x, ex.z, ex.y);
      sfx.playBombExplosion();
      input.vibrate(145, 0.65, 0.42);
    }
    for (const bn of ev.bounces) {
      renderer.spawnBounceSparks(bn.x, bn.z, bn.y);
      sfx.playBounce();
      input.vibrate(65, 0.16, 0.32);
    }

    if (ev.switchTriggered) {
      sfx.playSwitchChime();
      if (ev.switchTriggered === 'east-weight') {
        hud.showToast('✨ 重石スイッチ作動！大地の紋章のバリアが解除された！', 2800);
        renderer.spawnCrystalBurst(13.8, -0.5, 24);
        renderer.startCinematicPan(13.8, -0.5, 0.85, '― 大地の紋章の封印が解かれた！ ―');
      } else if (ev.switchTriggered === 'east-crystal') {
        hud.showToast('🌉 クリスタル作動！東の魔法橋＆隠しの欠片が出現！', 2800);
        renderer.spawnCrystalBurst(7.4, -2.5, 14);
        renderer.startCinematicPan(7.4, -2.5, 0.9, '― 東の魔法橋が出現！ ―');
      }
    }

    if (ev.sealCollected) {
      renderer.spawnCrystalBurst(ev.sealCollected.x, ev.sealCollected.z, ev.sealCollected.elev * 24);
      sfx.playSealFanfare();
      const got = sim.getSealsCollected();
      if (!ev.allSealsOpened) {
        hud.showToast(`🔮 ${ev.sealCollected.name}を手に入れた！（${got} / 3）`, 2600);
      }
    }

    if (ev.allSealsOpened) {
      renderer.spawnCelebrationRain(snapshot.x, snapshot.z, snapshot.y);
      renderer.spawnCelebrationRain(0, -8.2, 14);
      sfx.playClearFanfare();
      hud.showToast('🌉 3つの紋章が共鳴！北のこだま聖域への魔法橋が開いた！！', 3800);
      renderer.startCinematicPan(0, -8.2, 1.15, '― こだま聖域への魔法橋が開いた！ ―', 0.55, 0.50);
    }

    if (ev.shardCollected) {
      renderer.spawnCrystalBurst(ev.shardCollected.x, ev.shardCollected.z, ev.shardCollected.elev * 24);
      sfx.playShardPickup(sim.getShardsCollected());
      hud.showToast(`💎 ${ev.shardCollected.areaName}のマナの欠片を取得！（${sim.getShardsCollected()}/${sim.getShardsTotal()}）`);
    }

    if (ev.chestOpened) {
      renderer.spawnCrystalBurst(ev.chestOpened.x, ev.chestOpened.z, ev.chestOpened.elev * 24);
      sfx.playSealFanfare();
      hud.showToast(`🎁 ${ev.chestOpened.areaName}の宝箱を開けた！回復キャンディが出現！`);
    }

    if (ev.signRead) {
      sfx.playClick();
      hud.showToast(ev.signRead, 3600);
    }

    if (ev.niceJump) {
      sfx.playNiceJump();
    }

    if (ev.justDodged) {
      sfx.playJustDodge();
      renderer.spawnJustDodgeBurst(ev.justDodged.x, ev.justDodged.z, ev.justDodged.y);
      triggerSlowmo(0.28, 0.25);
      input.vibrate(75, 0.24, 0.45);
    }

    if (ev.bossAwakened) {
      sfx.playBossAwaken();
      sfx.setBgmTheme('boss');
      hud.hideAreaBanner();
      renderer.triggerScreenFlash('#ffd478', 0.18);
      renderer.startCinematicPan(sim.boss.x, sim.boss.z, 0.85, '― 遺跡の番人 イワゴロン 覚醒！ ―', 0.35, 0.38);
      input.vibrate(180, 0.65, 0.35);
      hud.showToast('🗿 遺跡の番人 イワゴロンが目覚めた！ボム実やツボをぶつけて殻を割ろう！', 3800);
    }

    if (ev.bossDefeated) {
      sfx.setBgmTheme('ruins');
      sfx.playBossFinish();
      sfx.playClearFanfare();
      bossFinishTimer = 0.85;
      bossFinishNextBurst = 0.05;
      triggerSlowmo(0.92, 0.24);
      renderer.triggerScreenFlash('#fff6c4', 0.42);
      renderer.triggerShake(5.0, 0.45);
      renderer.startCinematicPan(sim.boss.x, sim.boss.z, 1.05, '― 遺跡の番人 イワゴロン 撃破！ ―', 0.25, 0.45);
      renderer.spawnCelebrationRain(sim.boss.x, sim.boss.z, sim.boss.groundY + 12);
      input.vibrate(240, 0.85, 0.6);
      hud.showToast('🏆 イワゴロン撃破！！大マナの宝玉を手に入れよう！', 3400);
    }

    for (const hit of ev.enemyHits) {
      renderer.spawnHitSparks(hit.x, hit.z, hit.y, hit.isPower, hit.armorClang);
      if (hit.armorClang) {
        sfx.playArmorClang();
        input.vibrate(55, 0.2, 0.3);
      } else {
        if (hit.killed) {
          renderer.spawnCrystalBurst(hit.x, hit.z, hit.y);
          if (hit.speciesId !== 'boss-golem') {
            triggerSlowmo(0.075, 0.36);
          }
          const first = guide.recordDefeat(hit.speciesId);
          hud.syncTitleRecords(gameState.bestTimeSec, gameState.bestRank, guide);
          if (first) {
            hud.showToast(`📖 図鑑登録：「${hit.displayName}」を記録しました！`);
          }
        }
        sfx.playEnemyHit(hit.isPower, hit.killed);
        input.vibrate(hit.killed ? 75 : 45, hit.isPower ? 0.32 : 0.16, hit.killed ? 0.35 : 0.22);
      }
    }

    // SFC Area Transition Banner (subtle, non-intrusive when crossing between terraces!)
    if (allowPlay && (!sim.boss.active || sim.boss.defeated)) {
      const area = getAreaInfo(snapshot.x, snapshot.z);
      if (area.id !== lastAreaId) {
        lastAreaId = area.id;
        hud.showAreaBanner(area.title);
      }
    }

    if (ev.candyPicked) {
      renderer.spawnCrystalBurst(ev.candyPicked.x, ev.candyPicked.z, snapshot.groundY);
      sfx.playCandyHeal();
    }

    if (ev.playerDamaged) {
      gameState.tookDamage = true;
      sfx.playPlayerHurt();
      input.vibrate(115, 0.52, 0.28);
    }

    // Check player HP defeat
    if (allowPlay && player.hp <= 0) {
      if (gameState.mode === 'free') {
        player.heal(player.maxHp);
        hud.showToast('✨ フリーモード：HPが全回復しました！');
      } else {
        gameState.triggerDefeat();
        sfx.stopBgm();
        sfx.playDefeat();
        hud.syncPhase('defeat');
        hud.showResult({
          outcome: 'defeat',
          seals: sim.getSealsCollected(),
          shards: sim.getShardsCollected(),
          shardsTotal: sim.getShardsTotal(),
          defeated: sim.defeatedCount,
          throwsHit: sim.throwsHit,
          maxCombo: sim.maxCombo,
          elapsedSec: gameState.elapsedSec,
        });
      }
    }

    // Check Grand Relic Victory!
    if (ev.relicCollected) {
      renderer.spawnCelebrationRain(snapshot.x, snapshot.z, snapshot.y);
      if (gameState.mode === 'adventure') {
        sfx.stopBgm();
        sfx.playClearFanfare();
        gameState.startClearing();
        hud.showToast('🎉 大マナの宝玉を手に入れた！！冒険２クリア！！', 3000);
      } else {
        sfx.playClearFanfare();
        hud.showToast('🎉 大マナの宝玉を取得！フリー散策で自由に遊び続けられます！', 3200);
      }
    }

    const stateEv = gameState.update(simDt);
    if (stateEv.finishedClearing) {
      const summary = gameState.evaluateClear({
        shardsCollected: sim.getShardsCollected(),
        shardsTotal: sim.getShardsTotal(),
        defeated: sim.defeatedCount,
        maxCombo: sim.maxCombo,
        throwsHit: sim.throwsHit,
      });
      hud.syncTitleRecords(gameState.bestTimeSec, gameState.bestRank, guide);
      hud.syncPhase('clear');
      hud.showResult({
        outcome: 'clear',
        seals: sim.getSealsCollected(),
        shards: sim.getShardsCollected(),
        shardsTotal: sim.getShardsTotal(),
        defeated: sim.defeatedCount,
        throwsHit: sim.throwsHit,
        maxCombo: sim.maxCombo,
        elapsedSec: gameState.elapsedSec,
        score: summary.score,
        rank: summary.rank,
        noDamage: summary.noDamage,
        allShards: summary.allShards,
        isNewBestTime: summary.isNewBestTime,
      });
    }

    // Render 2D Pixel World
    renderer.render(
      frozen ? 0 : rawDt,
      totalTimeSec,
      snapshot,
      {
        cuttables: sim.cuttables,
        throwables: sim.throwables,
        bombBushes: sim.bombBushes,
        bounceShrooms: sim.bounceShrooms,
        floorSwitches: sim.floorSwitches,
        crystalSwitches: sim.crystalSwitches,
        crackedRocks: sim.crackedRocks,
        chests: sim.chests,
        seals: sim.seals,
        shards: sim.shards,
        relic: sim.relic,
        bridges: sim.bridges,
        enemies: sim.enemies,
        boss: sim.boss,
        shockwaves: sim.shockwaves,
        drops: sim.drops,
        popups: sim.popups,
        nearestPrompt: sim.nearestPrompt,
        throwPreview: sim.getThrowPreview(snapshot),
      },
      gameState.phase,
    );

    if (gameState.phase !== 'title') {
      minimap.render(totalTimeSec, snapshot, sim.seals, sim.shards, sim.enemies, sim.boss, sim.relic, sim.bridges);
    }

    hud.updateStats({
      seals: sim.seals,
      shards: sim.getShardsCollected(),
      shardsTotal: sim.getShardsTotal(),
      defeated: sim.defeatedCount,
      comboCount: sim.comboCount,
      elapsedSec: gameState.elapsedSec,
      player: snapshot,
      boss: sim.boss,
      nearestHint: gameState.getObjectiveHint(
        snapshot.x,
        snapshot.z,
        sim.seals,
        sim.shards,
        sim.relic,
        sim.boss.defeated,
      ),
    });

    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
}

bootstrap();
