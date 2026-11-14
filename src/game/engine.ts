import * as THREE from 'three';
import { AchievementTracker } from './achievements';
import { SoundEngine } from './audio';
import {
  AchievementDef,
  GameConfig,
  HudSnapshot,
  SwordCountOption,
  TimeScaleOption,
} from './config';
import { DamageTextSystem } from './damageText';
import { EnemyManager } from './enemies';
import { LightningArcSystem } from './lightning';
import { ModelAssetManager } from './models';
import { BillboardParticleSystem } from './particles';
import { HanLiPlayer } from './player';
import { SceneManager } from './scene';
import { SwordFormation } from './swords';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onWaveClear: (level: number) => void;
  onPlayerDamaged: () => void;
  onAchievementUnlocked: (achievement: AchievementDef) => void;
}

const _hitPos = new THREE.Vector3();

export class GameEngine {
  private readonly sceneMgr: SceneManager;
  private readonly modelManager: ModelAssetManager;
  private readonly particles: BillboardParticleSystem;
  private readonly lightning: LightningArcSystem;
  private readonly damageText: DamageTextSystem;
  private readonly player: HanLiPlayer;
  private readonly swordFormation: SwordFormation;
  private readonly enemyMgr: EnemyManager;
  public readonly sound: SoundEngine;
  public readonly achievements: AchievementTracker;

  private readonly raycaster = new THREE.Raycaster();
  private readonly mouseNDC = new THREE.Vector2(0, 0);
  private readonly cursorWorld = new THREE.Vector3(0, 0, 4);
  private readonly callbacks: EngineCallbacks;

  private score = 0;
  private kills = 0;
  private elapsed = 0;
  private noDamageSeconds = 0;
  private difficultyLevel = 1;
  private spawnSpeedMultiplier = 1.0;
  private timeScale: TimeScaleOption = 1.0;
  private modelsLoaded = false;
  private isPaused = false;
  private isGameOver = false;

  private frameId = 0;
  private timeoutId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private lastHudEmit = 0;

  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onContextMenuBound: (e: MouseEvent) => void;
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.sceneMgr = new SceneManager(container);
    this.modelManager = new ModelAssetManager();
    this.particles = new BillboardParticleSystem(
      this.sceneMgr.scene,
      this.sceneMgr.pixelRatio,
    );
    this.lightning = new LightningArcSystem(this.sceneMgr.scene, 96);
    this.damageText = new DamageTextSystem(this.sceneMgr.scene);
    this.player = new HanLiPlayer(this.sceneMgr.scene, this.modelManager);
    this.swordFormation = new SwordFormation(
      this.sceneMgr.scene,
      this.particles,
      this.lightning,
    );
    this.enemyMgr = new EnemyManager(
      this.sceneMgr.scene,
      this.sceneMgr.gates,
      this.particles,
      this.damageText,
      this.modelManager,
    );
    this.sound = new SoundEngine();
    this.achievements = new AchievementTracker((ach) => {
      this.callbacks.onAchievementUnlocked(ach);
    });

    // Preload real animated GLB models from CDN and attach Han Li once ready
    this.modelManager.preloadAll().then(() => {
      if (this.disposed) return;
      this.modelsLoaded = true;
      this.player.attachGltfModel();
      this.emitHud(true);
    });

    this.onPointerMoveBound = (e: PointerEvent) => {
      if (this.isPaused || this.isGameOver) return;
      this.updateMouseRay(e);
    };

    this.onPointerDownBound = (e: PointerEvent) => {
      this.sound.startAmbientBgm();

      if (this.isGameOver || this.isPaused) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, .interactive-ui')) return;

      if (e.button === 2) {
        // Right-click casts/toggles Han Li's Time Law
        this.toggleTimeLaw();
        return;
      }

      if (e.button !== 0) return;

      this.updateMouseRay(e);
      this.player.faceTarget(this.cursorWorld);
      const launched = this.swordFormation.launchBatch(this.cursorWorld);
      if (launched) {
        this.sound.playSwordLaunch(this.swordFormation.batchCount);
        this.emitHud(true);
      }
    };

    this.onContextMenuBound = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || !target.closest('.interactive-ui')) {
        e.preventDefault();
      }
    };

    this.onKeyDownBound = (e: KeyboardEvent) => {
      this.sound.startAmbientBgm();

      if (this.isGameOver) return;
      if (e.code === 'KeyP' || e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        this.togglePause();
      } else if (e.code === 'KeyT') {
        e.preventDefault();
        this.toggleTimeLaw();
      }
    };

    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('keydown', this.onKeyDownBound);

    this.emitHud(true);
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  public setSwordCount(count: SwordCountOption): void {
    this.swordFormation.setSwordCount(count, this.elapsed);
    if (count === 108) {
      this.achievements.unlock('full_array_108');
    }
    this.emitHud(true);
  }

  public setTimeScale(scale: TimeScaleOption): void {
    const prev = this.timeScale;
    this.timeScale = scale;
    if (scale !== prev) {
      const slowing = scale < 1.0;
      this.player.triggerCast();
      this.sound.playTimeLawCast(slowing);
      if (slowing) {
        this.sceneMgr.triggerFlash(this.player.group.position, 4.2);
        this.achievements.unlock('time_law_cast');
      }
    }
    this.emitHud(true);
  }

  public toggleTimeLaw(): void {
    const next: TimeScaleOption = this.timeScale < 1.0 ? 1.0 : 0.2;
    this.setTimeScale(next);
  }

  public togglePause(): void {
    if (this.isGameOver) return;
    this.isPaused = !this.isPaused;
    this.lastTime = performance.now();
    this.emitHud(true);
  }

  public setSfxMuted(muted: boolean): void {
    this.sound.setSfxMuted(muted);
  }

  public setBgmMuted(muted: boolean): void {
    this.sound.setBgmMuted(muted);
  }

  public setBgmVolume(volume: number): void {
    this.sound.setBgmVolume(volume);
  }

  public restart(): void {
    this.score = 0;
    this.kills = 0;
    this.elapsed = 0;
    this.noDamageSeconds = 0;
    this.difficultyLevel = 1;
    this.spawnSpeedMultiplier = 1.0;
    this.timeScale = 1.0;
    this.isPaused = false;
    this.isGameOver = false;

    this.player.reset();
    this.swordFormation.reset();
    this.enemyMgr.clear();
    this.particles.clear();
    this.lightning.clear();
    this.damageText.clear();

    this.lastTime = performance.now();
    this.emitHud(true);
  }

  private updateMouseRay(e: PointerEvent): void {
    const rect = this.sceneMgr.renderer.domElement.getBoundingClientRect();
    this.mouseNDC.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    this.mouseNDC.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;

    this.raycaster.setFromCamera(this.mouseNDC, this.sceneMgr.camera);
    const hits = this.raycaster.intersectObject(this.sceneMgr.raycastGround);
    if (hits.length > 0) {
      const p = hits[0].point;
      const limit = GameConfig.arena.halfSize - 0.3;
      this.cursorWorld.set(
        Math.max(-limit, Math.min(limit, p.x)),
        0,
        Math.max(-limit, Math.min(limit, p.z)),
      );
      this.sceneMgr.reticle.position.set(this.cursorWorld.x, 0.04, this.cursorWorld.z);
    }
  }

  private resolveSwordCollisions(): void {
    const swords = this.swordFormation.swords;
    const enemies = this.enemyMgr.enemies;
    let stateChanged = false;

    for (let i = 0; i < swords.length; i++) {
      const sword = swords[i];
      if (sword.state !== 'ATTACK') continue;

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (sword.box3.intersectsBox(enemy.box3)) {
          const isCrit = Math.random() < GameConfig.swords.critChance;
          const variance = 0.88 + Math.random() * 0.24;
          const dmg = Math.round(
            GameConfig.swords.baseDamage *
              variance *
              (isCrit ? GameConfig.swords.critMultiplier : 1),
          );

          _hitPos.copy(sword.mesh.position);

          const killed = this.enemyMgr.damageEnemy(enemy, dmg, isCrit);
          if (killed) {
            this.kills++;
            this.score += enemy.scoreValue;
            this.enemyMgr.removeEnemy(j);
            stateChanged = true;
          }

          this.particles.emitLightningBurst(
            _hitPos,
            GameConfig.particles.burstSparkCount,
          );
          this.lightning.spawnImpactBurst(_hitPos);
          this.sceneMgr.triggerFlash(_hitPos, isCrit ? 5.0 : 3.2);
          this.sound.playLightningHit(isCrit);

          this.swordFormation.triggerReturn(sword);
          break;
        }
      }
    }

    if (stateChanged) {
      this.achievements.evaluateCombatMetrics({
        score: this.score,
        kills: this.kills,
        noDamageSeconds: this.noDamageSeconds,
      });
      this.emitHud(true);
    }
  }

  private checkScreenCleared(): void {
    if (this.enemyMgr.hasActiveWave && this.enemyMgr.enemies.length === 0) {
      this.enemyMgr.hasActiveWave = false;
      this.difficultyLevel++;
      this.spawnSpeedMultiplier *= GameConfig.enemies.clearSpeedBoost;
      this.enemyMgr.spawnTimer = Math.min(this.enemyMgr.spawnTimer, 0.42);
      this.sound.playWaveClear();
      this.callbacks.onWaveClear(this.difficultyLevel);
      this.emitHud(true);
    }
  }

  private onPlayerDamaged(damage: number): void {
    if (this.isGameOver) return;
    this.noDamageSeconds = 0;
    this.player.takeDamage(damage);
    this.sound.playPlayerHit();
    this.callbacks.onPlayerDamaged();

    if (this.player.hp <= 0) {
      this.isGameOver = true;
      this.isPaused = false;
    }
    this.emitHud(true);
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 80) return;
    this.lastHudEmit = now;

    this.callbacks.onHudUpdate({
      score: this.score,
      kills: this.kills,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      swordReady: this.swordFormation.getOrbitingCount(),
      swordTotal: this.swordFormation.totalCount,
      swordBatch: this.swordFormation.batchCount,
      difficultyLevel: this.difficultyLevel,
      spawnSpeedMultiplier: this.spawnSpeedMultiplier,
      elapsedSeconds: Math.floor(this.elapsed),
      noDamageSeconds: Math.floor(this.noDamageSeconds),
      timeScale: this.timeScale,
      modelsLoaded: this.modelsLoaded,
      isPaused: this.isPaused,
      isGameOver: this.isGameOver,
    });
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.sceneMgr.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.timeoutId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.timeoutId = window.setTimeout(cb, 80);
          }
        };
        this.timeoutId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // Fallback to timeout below
    }
    this.timeoutId = window.setTimeout(cb, 80);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.sceneMgr.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.isPaused) {
      if (!this.isGameOver) {
        this.elapsed += dt;
        this.noDamageSeconds += dt;

        this.achievements.evaluateCombatMetrics({
          score: this.score,
          kills: this.kills,
          noDamageSeconds: this.noDamageSeconds,
        });

        this.player.update(dt, this.elapsed, this.timeScale);
        this.swordFormation.update(dt, this.elapsed);
        this.enemyMgr.update(
          dt,
          this.timeScale,
          this.kills,
          this.difficultyLevel,
          this.spawnSpeedMultiplier,
          (dmg) => this.onPlayerDamaged(dmg),
        );
        this.resolveSwordCollisions();
        this.checkScreenCleared();
        this.emitHud(false);
      }

      this.sceneMgr.update(dt, this.elapsed);
      this.particles.update(dt);
      this.lightning.update(dt);
      this.damageText.update(dt);
    }

    this.sceneMgr.render();
    this.scheduleNextTick();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.timeoutId);

    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('keydown', this.onKeyDownBound);

    this.sound.dispose();
    this.enemyMgr.dispose();
    this.swordFormation.dispose();
    this.player.dispose();
    this.damageText.dispose();
    this.lightning.dispose();
    this.particles.dispose();
    this.sceneMgr.dispose();
  }
}
