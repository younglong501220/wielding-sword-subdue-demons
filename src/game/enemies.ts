import * as THREE from 'three';
import { GameConfig } from './config';
import { DamageTextSystem } from './damageText';
import { ModelAssetManager } from './models';
import { BillboardParticleSystem } from './particles';
import { ProceduralTextures } from './textures';

export interface GateAnchor {
  pos: THREE.Vector3;
  rotY: number;
}

export interface EnemyEntity {
  mesh: THREE.Group;
  flashMaterials: THREE.MeshStandardMaterial[];
  mixer: THREE.AnimationMixer | null;
  walkAction: THREE.AnimationAction | null;
  attackAction: THREE.AnimationAction | null;
  animState: 'WALK' | 'ATTACK';
  attackTimer: number;
  fallbackLegs: THREE.Mesh[];
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  scoreValue: number;
  isElite: boolean;
  hitFlash: number;
  walkPhase: number;
  box3: THREE.Box3;
}

const _toCenter = new THREE.Vector3();

export class EnemyManager {
  private readonly scene: THREE.Scene;
  private readonly gates: GateAnchor[];
  private readonly particles: BillboardParticleSystem;
  private readonly damageText: DamageTextSystem;
  private readonly modelManager: ModelAssetManager;

  public enemies: EnemyEntity[] = [];
  public spawnTimer = 0.6;
  private spawnCount = 0;
  public hasActiveWave = false;

  // Fallback geometries & shared shadow assets
  private readonly unitBox = new THREE.BoxGeometry(1, 1, 1);
  private readonly eyeMatNormal = new THREE.MeshBasicMaterial({ color: 0xff2e4c });
  private readonly eyeMatElite = new THREE.MeshBasicMaterial({ color: 0xffd84d });
  private readonly shadowTex: THREE.CanvasTexture;
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly shadowGeo: THREE.BufferGeometry;

  constructor(
    scene: THREE.Scene,
    gates: GateAnchor[],
    particles: BillboardParticleSystem,
    damageText: DamageTextSystem,
    modelManager: ModelAssetManager,
  ) {
    this.scene = scene;
    this.gates = gates;
    this.particles = particles;
    this.damageText = damageText;
    this.modelManager = modelManager;

    this.shadowTex = ProceduralTextures.createContactShadowTexture();
    this.shadowGeo = new THREE.PlaneGeometry(1.7, 1.9);
    this.shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    });
  }

  private createFallbackBeetle(isElite: boolean): {
    group: THREE.Group;
    flashMaterials: THREE.MeshStandardMaterial[];
    legs: THREE.Mesh[];
  } {
    const group = new THREE.Group();
    const s = isElite ? 1.45 : 1.0;

    const carapaceMat = new THREE.MeshStandardMaterial({
      color: isElite ? 0x3b250e : 0x1d212d,
      roughness: 0.45,
      metalness: 0.48,
    });
    const shellDarkMat = new THREE.MeshStandardMaterial({
      color: isElite ? 0x5c3d18 : 0x11131a,
      roughness: 0.78,
      metalness: 0.2,
    });
    const eyeMat = isElite ? this.eyeMatElite : this.eyeMatNormal;

    const thorax = new THREE.Mesh(this.unitBox, carapaceMat);
    thorax.scale.set(0.76 * s, 0.52 * s, 0.85 * s);
    thorax.position.set(0, 0.45 * s, 0);
    thorax.castShadow = true;

    const head = new THREE.Mesh(this.unitBox, shellDarkMat);
    head.scale.set(0.52 * s, 0.38 * s, 0.42 * s);
    head.position.set(0, 0.38 * s, 0.56 * s);
    head.castShadow = true;

    const leftEye = new THREE.Mesh(this.unitBox, eyeMat);
    leftEye.scale.set(0.1 * s, 0.1 * s, 0.1 * s);
    leftEye.position.set(-0.16 * s, 0.44 * s, 0.75 * s);

    const rightEye = new THREE.Mesh(this.unitBox, eyeMat);
    rightEye.scale.set(0.1 * s, 0.1 * s, 0.1 * s);
    rightEye.position.set(0.16 * s, 0.44 * s, 0.75 * s);

    const legs: THREE.Mesh[] = [];
    for (let row = 0; row < 3; row++) {
      const zOff = (1 - row) * 0.38 * s;
      const leftLeg = new THREE.Mesh(this.unitBox, shellDarkMat);
      leftLeg.scale.set(0.36 * s, 0.12 * s, 0.12 * s);
      leftLeg.position.set(-0.5 * s, 0.18 * s, zOff);

      const rightLeg = new THREE.Mesh(this.unitBox, shellDarkMat);
      rightLeg.scale.set(0.36 * s, 0.12 * s, 0.12 * s);
      rightLeg.position.set(0.5 * s, 0.18 * s, zOff);

      legs.push(leftLeg, rightLeg);
      group.add(leftLeg, rightLeg);
    }

    group.add(thorax, head, leftEye, rightEye);
    return { group, flashMaterials: [carapaceMat, shellDarkMat], legs };
  }

  public spawnEnemy(killsCount: number, difficultyLevel: number): void {
    this.spawnCount++;
    this.hasActiveWave = true;

    const gate = this.gates[Math.floor(Math.random() * this.gates.length)];
    const isElite = this.spawnCount % 7 === 0 && killsCount >= 4;

    const container = new THREE.Group();
    const contactShadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    contactShadow.scale.setScalar(isElite ? 1.35 : 1.0);
    contactShadow.position.y = 0.02;
    container.add(contactShadow);

    let flashMaterials: THREE.MeshStandardMaterial[] = [];
    let mixer: THREE.AnimationMixer | null = null;
    let walkAction: THREE.AnimationAction | null = null;
    let attackAction: THREE.AnimationAction | null = null;
    let fallbackLegs: THREE.Mesh[] = [];

    const modelKey = isElite ? 'elite' : 'beast';
    const gltfInstance = this.modelManager.instantiate(modelKey);

    if (gltfInstance) {
      container.add(gltfInstance.root);
      flashMaterials = gltfInstance.clonedMaterials;

      // Dark demonic tint for Elite RobotExpressive puppet, fierce amber-dark tint on Fox beast
      if (isElite) {
        for (const mat of flashMaterials) {
          mat.color.multiplyScalar(0.55);
          mat.emissive.setHex(0x2a0812);
          mat.emissiveIntensity = 0.35;
        }
      } else {
        for (const mat of flashMaterials) {
          mat.emissive.setHex(0x1f0a05);
          mat.emissiveIntensity = 0.2;
        }
      }

      mixer = new THREE.AnimationMixer(gltfInstance.root);
      const clips = gltfInstance.animations;

      if (isElite) {
        const walkClip =
          THREE.AnimationClip.findByName(clips, 'Walking') ??
          THREE.AnimationClip.findByName(clips, 'Running') ??
          clips[0] ??
          null;
        const atkClip =
          THREE.AnimationClip.findByName(clips, 'Punch') ??
          THREE.AnimationClip.findByName(clips, 'Jump') ??
          walkClip;

        if (walkClip) {
          walkAction = mixer.clipAction(walkClip);
          walkAction.setLoop(THREE.LoopRepeat, Infinity);
          walkAction.play();
        }
        if (atkClip) {
          attackAction = mixer.clipAction(atkClip);
          attackAction.setLoop(THREE.LoopOnce, 1);
          attackAction.clampWhenFinished = true;
        }
      } else {
        const walkClip =
          THREE.AnimationClip.findByName(clips, 'Walk') ?? clips[0] ?? null;
        const atkClip =
          THREE.AnimationClip.findByName(clips, 'Run') ??
          THREE.AnimationClip.findByName(clips, 'Survey') ??
          walkClip;

        if (walkClip) {
          walkAction = mixer.clipAction(walkClip);
          walkAction.setLoop(THREE.LoopRepeat, Infinity);
          walkAction.timeScale = 1.25;
          walkAction.play();
        }
        if (atkClip) {
          attackAction = mixer.clipAction(atkClip);
          attackAction.setLoop(THREE.LoopRepeat, Infinity);
          attackAction.timeScale = 1.6;
        }
      }
    } else {
      const fb = this.createFallbackBeetle(isElite);
      container.add(fb.group);
      flashMaterials = fb.flashMaterials;
      fallbackLegs = fb.legs;
    }

    const jitter = (Math.random() - 0.5) * 1.4;
    container.position.copy(gate.pos);
    if (Math.abs(gate.pos.z) > Math.abs(gate.pos.x)) {
      container.position.x += jitter;
    } else {
      container.position.z += jitter;
    }
    container.lookAt(0, 0, 0);
    this.scene.add(container);

    const diffHpScale = 1 + (difficultyLevel - 1) * 0.12;
    const diffSpeedScale = 1 + Math.min(0.6, (difficultyLevel - 1) * 0.04);

    const maxHp = Math.round(
      (isElite ? 85 + killsCount * 1.5 : 30 + killsCount * 0.5) * diffHpScale,
    );
    const speed =
      (isElite ? 2.15 : 2.85 + Math.min(1.4, killsCount * 0.02)) * diffSpeedScale;

    this.enemies.push({
      mesh: container,
      flashMaterials,
      mixer,
      walkAction,
      attackAction,
      animState: 'WALK',
      attackTimer: 0,
      fallbackLegs,
      hp: maxHp,
      maxHp,
      speed,
      damage: isElite ? 22 : 12,
      scoreValue: (isElite ? 350 : 100) + (difficultyLevel - 1) * 20,
      isElite,
      hitFlash: 0,
      walkPhase: Math.random() * Math.PI * 2,
      box3: new THREE.Box3(),
    });
  }

  public damageEnemy(enemy: EnemyEntity, amount: number, isCrit: boolean): boolean {
    enemy.hp -= amount;
    enemy.hitFlash = 1.0;
    this.damageText.spawn(enemy.mesh.position, amount, isCrit);
    return enemy.hp <= 0;
  }

  public removeEnemy(index: number): void {
    const enemy = this.enemies[index];
    this.particles.emitDarkExplosion(enemy.mesh.position);
    if (enemy.mixer) {
      enemy.mixer.stopAllAction();
    }
    this.scene.remove(enemy.mesh);
    for (const mat of enemy.flashMaterials) {
      mat.dispose();
    }
    this.enemies.splice(index, 1);
  }

  public update(
    dt: number,
    timeScale: number,
    killsCount: number,
    difficultyLevel: number,
    spawnSpeedMultiplier: number,
    onPlayerHit: (damage: number) => void,
  ): void {
    const effectiveDt = dt * timeScale;

    const baseInterval = Math.max(
      0.35,
      GameConfig.enemies.initialSpawnInterval -
        killsCount * GameConfig.enemies.spawnRampPerKill,
    );
    const interval = Math.max(
      GameConfig.enemies.minSpawnInterval,
      baseInterval / spawnSpeedMultiplier,
    );

    this.spawnTimer -= effectiveDt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = interval;
      this.spawnEnemy(killsCount, difficultyLevel);
    }

    const timeSlowed = timeScale < 0.99;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];

      _toCenter.set(-enemy.mesh.position.x, 0, -enemy.mesh.position.z);
      const dist = _toCenter.length();

      if (enemy.animState === 'WALK') {
        if (dist <= GameConfig.enemies.attackRange) {
          enemy.animState = 'ATTACK';
          enemy.attackTimer = 0;

          if (enemy.attackAction && enemy.walkAction && enemy.attackAction !== enemy.walkAction) {
            enemy.attackAction.reset();
            enemy.attackAction.setEffectiveWeight(1);
            enemy.attackAction.play();
            enemy.walkAction.crossFadeTo(enemy.attackAction, 0.14, true);
          }
        } else {
          _toCenter.divideScalar(Math.max(dist, 0.001));
          enemy.mesh.position.addScaledVector(_toCenter, enemy.speed * effectiveDt);
          enemy.mesh.lookAt(0, 0, 0);
        }
      } else {
        // ATTACK state: play skeletal attack animation before landing hit
        enemy.mesh.lookAt(0, 0, 0);
        enemy.attackTimer += effectiveDt;
        if (enemy.attackTimer >= GameConfig.enemies.attackDuration) {
          onPlayerHit(enemy.damage);
          this.removeEnemy(i);
          continue;
        }
      }

      // Advance GLTF skeletal animation scaled by Han Li's Time Law
      if (enemy.mixer) {
        enemy.mixer.update(effectiveDt);
      } else if (enemy.fallbackLegs.length > 0) {
        enemy.walkPhase += effectiveDt * enemy.speed * 5.5;
        for (let l = 0; l < enemy.fallbackLegs.length; l++) {
          const sign = l % 2 === 0 ? 1 : -1;
          enemy.fallbackLegs[l].rotation.z =
            Math.sin(enemy.walkPhase + l * 1.1) * 0.35 * sign;
        }
      }

      // Hit flash or Time Law golden temporal distortion tint
      if (enemy.hitFlash > 0) {
        enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 6.5);
        for (const mat of enemy.flashMaterials) {
          mat.emissive.setRGB(
            enemy.hitFlash,
            0.04 * enemy.hitFlash,
            0.04 * enemy.hitFlash,
          );
          mat.emissiveIntensity = 1.6 * enemy.hitFlash;
        }
      } else if (timeSlowed) {
        for (const mat of enemy.flashMaterials) {
          mat.emissive.setHex(0x806210);
          mat.emissiveIntensity = 0.55;
        }
      } else {
        const baseEmissive = enemy.isElite ? 0x2a0812 : 0x1f0a05;
        const baseIntensity = enemy.isElite ? 0.35 : 0.2;
        for (const mat of enemy.flashMaterials) {
          mat.emissive.setHex(baseEmissive);
          mat.emissiveIntensity = baseIntensity;
        }
      }

      enemy.mesh.updateMatrixWorld(true);
      enemy.box3.setFromObject(enemy.mesh);
    }
  }

  public clear(): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (enemy.mixer) {
        enemy.mixer.stopAllAction();
      }
      this.scene.remove(enemy.mesh);
      for (const mat of enemy.flashMaterials) {
        mat.dispose();
      }
    }
    this.enemies.length = 0;
    this.spawnTimer = 0.6;
    this.spawnCount = 0;
    this.hasActiveWave = false;
  }

  public dispose(): void {
    this.clear();
    this.unitBox.dispose();
    this.eyeMatNormal.dispose();
    this.eyeMatElite.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    this.shadowTex.dispose();
  }
}
