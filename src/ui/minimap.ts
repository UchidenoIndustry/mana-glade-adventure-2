import { WORLD_SIZE } from '../game/worldMap';
import type {
  BossGolemState,
  BridgeState,
  EnemyState,
  GrandRelicState,
  PlayerSnapshot,
  SealItem,
  ShardItem,
} from '../game/types';

export class MiniMapRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly bgImg: HTMLImageElement;
  private readonly size = 80;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.width = this.size;
    this.canvas.height = this.size;
    const ctx = canvas.getContext('2d')!;
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;

    this.bgImg = new Image();
    this.bgImg.src = './assets/world/ground-map.png';
  }

  private toMapCoord(worldVal: number): number {
    return Math.round(((worldVal + WORLD_SIZE / 2) / WORLD_SIZE) * this.size);
  }

  public render(
    timeSec: number,
    player: PlayerSnapshot,
    seals: readonly SealItem[],
    shards: readonly ShardItem[],
    enemies: readonly EnemyState[],
    boss: BossGolemState,
    relic: GrandRelicState,
    bridges: BridgeState,
  ): void {
    const ctx = this.ctx;
    const S = this.size;
    ctx.imageSmoothingEnabled = false;

    if (this.bgImg.complete && this.bgImg.naturalWidth > 0) {
      ctx.drawImage(this.bgImg, 0, 0, S, S);
    } else {
      ctx.fillStyle = '#3c8856';
      ctx.fillRect(0, 0, S, S);
    }

    ctx.fillStyle = 'rgba(12, 30, 34, 0.26)';
    ctx.fillRect(0, 0, S, S);

    // Draw open magic bridges crisply on minimap!
    if (bridges.sanctuaryOpen) {
      const bx0 = this.toMapCoord(-1.8);
      const bx1 = this.toMapCoord(1.8);
      const by0 = this.toMapCoord(-10.2);
      const by1 = this.toMapCoord(-6.2);
      ctx.fillStyle = '#7ef8ec';
      ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    }
    if (bridges.eastOpen) {
      const bx0 = this.toMapCoord(6.4);
      const bx1 = this.toMapCoord(10.4);
      const by0 = this.toMapCoord(-5.8);
      const by1 = this.toMapCoord(-4.2);
      ctx.fillStyle = '#7ef8ec';
      ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    }

    // Living enemies
    for (const e of enemies) {
      if (!e.alive) continue;
      const ex = this.toMapCoord(e.x);
      const ey = this.toMapCoord(e.z);
      ctx.fillStyle = e.variant === 'potcrab' ? '#ffd078' : '#ff8a78';
      ctx.fillRect(ex - 1, ey - 1, 2, 2);
    }

    // Remaining Mana Shards (cyan dots)
    const pulse = Math.sin(timeSec * 5.2) > 0;
    for (const sh of shards) {
      if (sh.collected || !sh.visible) continue;
      const sx = this.toMapCoord(sh.x);
      const sy = this.toMapCoord(sh.z);
      ctx.fillStyle = '#144c64';
      ctx.fillRect(sx - 1, sy - 1, 3, 3);
      ctx.fillStyle = pulse ? '#ffffff' : '#7ef8ec';
      ctx.fillRect(sx, sy, 1, 1);
    }

    // Uncollected 3 Ancient Seals (bold color-coded gems!)
    for (const seal of seals) {
      if (seal.collected) continue;
      const sx = this.toMapCoord(seal.x);
      const sy = this.toMapCoord(seal.z);
      const col = seal.id === 'wind' ? '#78fff4' : seal.id === 'earth' ? '#88ff9e' : '#ff9858';
      ctx.fillStyle = '#201824';
      ctx.fillRect(sx - 2, sy - 2, 5, 5);
      ctx.fillStyle = pulse ? '#fff8d0' : col;
      ctx.fillRect(sx - 1, sy - 1, 3, 3);
    }

    // Boss or Grand Relic marker in Northern Sanctuary
    if (relic.spawned && !relic.collected) {
      const rx = this.toMapCoord(relic.x);
      const ry = this.toMapCoord(relic.z);
      ctx.fillStyle = '#2a1808';
      ctx.fillRect(rx - 3, ry - 3, 6, 6);
      ctx.fillStyle = pulse ? '#ffffff' : '#ffe468';
      ctx.fillRect(rx - 2, ry - 2, 4, 4);
    } else if (!boss.defeated) {
      const bx = this.toMapCoord(boss.x);
      const by = this.toMapCoord(boss.z);
      ctx.fillStyle = '#381422';
      ctx.fillRect(bx - 2, by - 2, 5, 5);
      ctx.fillStyle = boss.active ? '#ff6478' : '#d2a2ff';
      ctx.fillRect(bx - 1, by - 1, 3, 3);
    }

    // Hero marker
    const px = this.toMapCoord(player.x);
    const py = this.toMapCoord(player.z);
    ctx.fillStyle = '#182420';
    ctx.fillRect(px - 2, py - 2, 5, 5);
    ctx.fillStyle = '#fff5a0';
    ctx.fillRect(px - 1, py - 1, 3, 3);
    ctx.fillStyle = '#4ee886';
    ctx.fillRect(px, py, 1, 1);
  }
}
