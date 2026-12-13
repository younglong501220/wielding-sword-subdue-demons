import { AchievementDef } from './config';

export const ACHIEVEMENT_DEFINITIONS: AchievementDef[] = [
  {
    id: 'score_500',
    title: '初試鋒芒',
    description: '單局伏魔積分達到 500 分',
  },
  {
    id: 'no_damage_30s',
    title: '不動明王',
    description: '連續 30 秒未受任何傷害',
  },
  {
    id: 'kills_100',
    title: '百妖斬',
    description: '單局擊殺 100 隻妖獸',
  },
  {
    id: 'time_law_cast',
    title: '歲月真言',
    description: '施展沈青川「時間法則」操控妖獸流速',
  },
  {
    id: 'full_array_108',
    title: '萬劍歸宗',
    description: '展開 108 把滿配碧竹流雲劍陣',
  },
];

const STORAGE_KEY = 'jianjue_achievements_v1';

export class AchievementTracker {
  private unlocked = new Set<string>();
  private readonly onUnlock: (achievement: AchievementDef) => void;

  constructor(onUnlock: (achievement: AchievementDef) => void) {
    this.onUnlock = onUnlock;
    this.loadFromStorage();
  }

  private loadFromStorage(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const id of parsed) {
            if (typeof id === 'string') {
              this.unlocked.add(id);
            }
          }
        }
      }
    } catch {
      // Ignore storage failures
    }
  }

  private saveToStorage(): void {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(Array.from(this.unlocked)),
      );
    } catch {
      // Ignore storage failures
    }
  }

  public getUnlockedIds(): string[] {
    return Array.from(this.unlocked);
  }

  public unlock(id: string): void {
    if (this.unlocked.has(id)) return;
    const def = ACHIEVEMENT_DEFINITIONS.find((a) => a.id === id);
    if (!def) return;

    this.unlocked.add(id);
    this.saveToStorage();
    this.onUnlock(def);
  }

  public evaluateCombatMetrics(params: {
    score: number;
    kills: number;
    noDamageSeconds: number;
  }): void {
    if (params.score >= 500) {
      this.unlock('score_500');
    }
    if (params.noDamageSeconds >= 30) {
      this.unlock('no_damage_30s');
    }
    if (params.kills >= 100) {
      this.unlock('kills_100');
    }
  }

  public resetAll(): void {
    this.unlocked.clear();
    this.saveToStorage();
  }
}
