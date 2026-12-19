import { dirIndexToArrow, vectorToDirIndex } from './direction';
import type { ClearRank, GameMode, GamePhase, GrandRelicState, SealItem, ShardItem } from './types';

const BEST_TIME_KEY = 'mana_adv2_best_time_v1';
const BEST_RANK_KEY = 'mana_adv2_best_rank_v1';
const CLEAR_CELEBRATION_SEC = 1.05;

const RANK_ORDER: Record<ClearRank, number> = { S: 4, A: 3, B: 2, C: 1 };

export interface ClearScoreSummary {
  rank: ClearRank;
  score: number;
  noDamage: boolean;
  allShards: boolean;
  isNewBestTime: boolean;
}

export class GameStateManager {
  public phase: GamePhase = 'title';
  public mode: GameMode = 'adventure';
  public elapsedSec = 0;
  public bestTimeSec: number | null = null;
  public bestRank: ClearRank | null = null;
  public tookDamage = false;

  private clearDelayTimer = 0;

  constructor() {
    this.loadRecords();
  }

  private loadRecords(): void {
    try {
      const rawTime = window.localStorage.getItem(BEST_TIME_KEY);
      if (rawTime) {
        const val = Number(rawTime);
        if (Number.isFinite(val) && val > 0) this.bestTimeSec = val;
      }
      const rawRank = window.localStorage.getItem(BEST_RANK_KEY) as ClearRank | null;
      if (rawRank && rawRank in RANK_ORDER) {
        this.bestRank = rawRank;
      }
    } catch {
      // ignore
    }
  }

  private saveRecords(timeSec: number, rank: ClearRank): boolean {
    let isNewBestTime = false;
    if (this.bestTimeSec === null || timeSec < this.bestTimeSec) {
      this.bestTimeSec = timeSec;
      isNewBestTime = true;
    }
    if (this.bestRank === null || RANK_ORDER[rank] > RANK_ORDER[this.bestRank]) {
      this.bestRank = rank;
    }
    try {
      if (this.bestTimeSec !== null) {
        window.localStorage.setItem(BEST_TIME_KEY, this.bestTimeSec.toFixed(2));
      }
      if (this.bestRank !== null) {
        window.localStorage.setItem(BEST_RANK_KEY, this.bestRank);
      }
    } catch {
      // ignore
    }
    return isNewBestTime;
  }

  public start(mode: GameMode): void {
    this.mode = mode;
    this.phase = 'playing';
    this.elapsedSec = 0;
    this.tookDamage = false;
    this.clearDelayTimer = 0;
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.clearDelayTimer = 0;
  }

  public togglePause(): boolean {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      return true;
    }
    if (this.phase === 'paused') {
      this.phase = 'playing';
      return false;
    }
    return false;
  }

  public switchToFreeRoam(): void {
    this.mode = 'free';
    this.phase = 'playing';
    this.clearDelayTimer = 0;
  }

  public startClearing(): void {
    if (this.phase === 'playing') {
      this.phase = 'clearing';
      this.clearDelayTimer = CLEAR_CELEBRATION_SEC;
    }
  }

  public triggerDefeat(): void {
    if (this.phase === 'playing' && this.mode === 'adventure') {
      this.phase = 'defeat';
    }
  }

  public update(dt: number): { finishedClearing: boolean } {
    if (this.phase === 'clearing') {
      this.clearDelayTimer -= dt;
      if (this.clearDelayTimer <= 0) {
        this.phase = 'clear';
        return { finishedClearing: true };
      }
      return { finishedClearing: false };
    }
    if (this.phase === 'playing') {
      this.elapsedSec += dt;
    }
    return { finishedClearing: false };
  }

  public evaluateClear(opts: {
    shardsCollected: number;
    shardsTotal: number;
    defeated: number;
    maxCombo: number;
    throwsHit: number;
  }): ClearScoreSummary {
    const noDamage = !this.tookDamage;
    const allShards = opts.shardsCollected >= opts.shardsTotal;
    const timeBonus = Math.max(0, Math.round((240 - this.elapsedSec) * 10));
    const score =
      1500 +
      timeBonus +
      opts.shardsCollected * 150 +
      opts.defeated * 80 +
      opts.throwsHit * 70 +
      opts.maxCombo * 90 +
      (noDamage ? 600 : 0) +
      (allShards ? 400 : 0);

    let rank: ClearRank = 'C';
    if (score >= 4200) rank = 'S';
    else if (score >= 3300) rank = 'A';
    else if (score >= 2400) rank = 'B';

    const isNewBestTime = this.saveRecords(this.elapsedSec, rank);
    return { rank, score, noDamage, allShards, isNewBestTime };
  }

  public getObjectiveHint(
    playerX: number,
    playerZ: number,
    seals: readonly SealItem[],
    shards: readonly ShardItem[],
    relic: GrandRelicState,
    bossDefeated: boolean,
  ): string {
    if (relic.spawned && !relic.collected) {
      const d = Math.hypot(relic.x - playerX, relic.z - playerZ);
      const dir = vectorToDirIndex(relic.x - playerX, relic.z - playerZ);
      return `宝玉 ${dirIndexToArrow(dir)} ${d.toFixed(0)}m`;
    }

    const uncollectedSeals = seals.filter((s) => !s.collected);
    if (uncollectedSeals.length > 0) {
      let best = uncollectedSeals[0];
      let bestD = Infinity;
      for (const s of uncollectedSeals) {
        const d = Math.hypot(s.x - playerX, s.z - playerZ);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      const dir = vectorToDirIndex(best.x - playerX, best.z - playerZ);
      const shortName = best.id === 'wind' ? '風紋章' : best.id === 'earth' ? '地紋章' : '炎紋章';
      return `${shortName} ${dirIndexToArrow(dir)} ${bestD.toFixed(0)}m`;
    }

    if (!bossDefeated) {
      const bx = 0;
      const bz = -14.0;
      const d = Math.hypot(bx - playerX, bz - playerZ);
      const dir = vectorToDirIndex(bx - playerX, bz - playerZ);
      return `北聖域 ${dirIndexToArrow(dir)} ${d.toFixed(0)}m`;
    }

    const leftShard = shards.find((s) => s.visible && !s.collected);
    if (leftShard) {
      const d = Math.hypot(leftShard.x - playerX, leftShard.z - playerZ);
      const dir = vectorToDirIndex(leftShard.x - playerX, leftShard.z - playerZ);
      return `欠片 ${dirIndexToArrow(dir)} ${d.toFixed(0)}m`;
    }
    return 'コンプリート！';
  }
}
