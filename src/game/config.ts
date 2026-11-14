export type SwordCountOption = 12 | 36 | 108;
export type TimeScaleOption = 1.0 | 0.5 | 0.2 | 0.05;

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

export interface HudSnapshot {
  score: number;
  kills: number;
  hp: number;
  maxHp: number;
  swordReady: number;
  swordTotal: SwordCountOption;
  swordBatch: number;
  difficultyLevel: number;
  spawnSpeedMultiplier: number;
  elapsedSeconds: number;
  noDamageSeconds: number;
  timeScale: TimeScaleOption;
  modelsLoaded: boolean;
  isPaused: boolean;
  isGameOver: boolean;
}

export const GameConfig = {
  arena: {
    gridDivisions: 16,
    tileSize: 1.5,
    size: 24,
    halfSize: 12,
  },
  player: {
    maxHp: 100,
    hitRadius: 1.05,
  },
  swords: {
    defaultCount: 36 as SwordCountOption,
    attackSpeed: 30,
    returnSpeed: 24,
    maxTravelDist: 17.5,
    baseDamage: 22,
    critChance: 0.25,
    critMultiplier: 1.65,
  },
  particles: {
    maxCount: 8192,
    trailRatePerSec: 150,
    trailLifetime: 0.2,
    burstSparkCount: 40,
    sparkLifetime: 0.55,
    gravity: 22.0,
  },
  enemies: {
    initialSpawnInterval: 1.35,
    minSpawnInterval: 0.18,
    spawnRampPerKill: 0.012,
    clearSpeedBoost: 1.15,
    attackRange: 2.35,
    attackDuration: 0.48,
  },
} as const;
