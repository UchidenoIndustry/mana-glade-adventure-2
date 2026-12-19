import type { GuideSpeciesId } from './types';

export interface GuideEntry {
  id: GuideSpeciesId;
  name: string;
  habitat: string;
  hp: number;
  note: string;
  tip: string;
  spriteUrl: string;
  cellSize: number;
  isBoss?: boolean;
}

export const GUIDE_CATALOG: readonly GuideEntry[] = [
  {
    id: 'acorn',
    name: 'ドングリン',
    habitat: '森の小道・南西の草地',
    hp: 3,
    note: '若葉つきのどんぐり帽が自慢の元気な森の住人。',
    tip: '突進はジャンプで飛び越したり、ツボ投げで先制しよう！',
    spriteUrl: './assets/world/enemy-acorn.png',
    cellSize: 24,
  },
  {
    id: 'shroom',
    name: 'ポコダケ',
    habitat: '東の庭園の草むら',
    hp: 3,
    note: 'キノコになりすまして待ち伏せし、近づくとポコッと起き上がる。',
    tip: '起き上がり前にツボやボム実を投げると一撃で大ダメージ！',
    spriteUrl: './assets/world/enemy-shroom.png',
    cellSize: 24,
  },
  {
    id: 'beetle',
    name: 'コロンムシ',
    habitat: '南の試練小道・西の高台',
    hp: 4,
    note: '斬られるとツヤツヤの丸い玉になって固まる甲虫。',
    tip: '丸まったら [E/X] で持ち上げてボウリング投げ！連続ヒットを狙おう！',
    spriteUrl: './assets/world/enemy-beetle.png',
    cellSize: 24,
  },
  {
    id: 'frog',
    name: 'ケロッパ',
    habitat: '西川・東川の水辺',
    hp: 3,
    note: '蓮の葉ベレー帽をかぶった水辺の子ガエル。高くジャンプする。',
    tip: '跳び上がりに合わせて空中ジャンプ斬りを決めると爽快！',
    spriteUrl: './assets/world/enemy-frog.png',
    cellSize: 24,
  },
  {
    id: 'wisp',
    name: 'モリビ',
    habitat: '西の高台・東の段丘',
    hp: 2,
    note: '高台をふわりと舞う花びらフードの光精霊。',
    tip: '少し高い位置を飛ぶので、ジャンプ斬りやツボ投げが効果的！',
    spriteUrl: './assets/world/enemy-wisp.png',
    cellSize: 24,
  },
  {
    id: 'potcrab',
    name: 'ツボカブト（新種）',
    habitat: '東の遺跡庭・南東ボム遺跡',
    hp: 4,
    note: '古代の石ツボを兜にして身を守る用心深いカニ魔物。',
    tip: '普通の剣は弾かれる！ツボ・重石・ボム実投げ（または空中強斬撃）で殻を割ろう！',
    spriteUrl: './assets/world/enemy-potcrab.png',
    cellSize: 24,
  },
  {
    id: 'boss-golem',
    name: '遺跡の番人 イワゴロン',
    habitat: '北のこだま聖域アリーナ',
    hp: 12,
    note: '3つの紋章で封印された北の聖域を守る巨大な苔石ゴーレム。',
    tip: '衝撃波はジャンプで回避！ボム実やツボをぶつけて殻を割り、気絶中に100%強斬撃を叩き込もう！',
    spriteUrl: './assets/world/boss-golem.png',
    cellSize: 48,
    isBoss: true,
  },
] as const;

const STORAGE_KEY = 'mana_adv2_guide_v1';

export class FieldGuideStore {
  private counts: Partial<Record<GuideSpeciesId, number>> = {};

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, number>;
        if (parsed && typeof parsed === 'object') {
          this.counts = parsed as Partial<Record<GuideSpeciesId, number>>;
        }
      }
    } catch {
      // ignore
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.counts));
    } catch {
      // ignore
    }
  }

  public recordDefeat(id: GuideSpeciesId): boolean {
    const prev = this.counts[id] ?? 0;
    this.counts[id] = prev + 1;
    this.save();
    return prev === 0;
  }

  public getDefeatCount(id: GuideSpeciesId): number {
    return this.counts[id] ?? 0;
  }

  public getDiscoveredCount(): number {
    return GUIDE_CATALOG.filter((e) => (this.counts[e.id] ?? 0) > 0).length;
  }

  public getTotalCount(): number {
    return GUIDE_CATALOG.length;
  }
}
