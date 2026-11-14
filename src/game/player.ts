import * as THREE from 'three';
import { GameConfig } from './config';
import { ModelAssetManager } from './models';
import { ProceduralTextures } from './textures';

export class HanLiPlayer {
  private readonly scene: THREE.Scene;
  private readonly modelManager: ModelAssetManager;

  public hp: number = GameConfig.player.maxHp;
  public readonly maxHp: number = GameConfig.player.maxHp;
  private hitFlash = 0;
  private castPulse = 0;
  private castAnimRemaining = 0;

  public readonly group: THREE.Group;
  private readonly fallbackGroup: THREE.Group;
  private gltfRoot: THREE.Object3D | null = null;
  private gltfMaterials: THREE.MeshStandardMaterial[] = [];
  private mixer: THREE.AnimationMixer | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private castAction: THREE.AnimationAction | null = null;
  private activeAction: THREE.AnimationAction | null = null;
  private rightArmBone: THREE.Object3D | null = null;

  private readonly auraMesh: THREE.Mesh;
  private readonly auraMat: THREE.MeshBasicMaterial;
  private readonly timeWheelGroup: THREE.Group;
  private readonly timeWheelMat: THREE.MeshBasicMaterial;
  private timeWheelAlpha = 0;

  private readonly fallbackBodyMat: THREE.MeshStandardMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  constructor(scene: THREE.Scene, modelManager: ModelAssetManager) {
    this.scene = scene;
    this.modelManager = modelManager;

    this.group = new THREE.Group();
    this.group.position.set(0, 0, 0);

    const shadowTex = ProceduralTextures.createContactShadowTexture();
    this.textures.push(shadowTex);

    // Contact shadow grounded at y=0.02
    const shadowGeo = new THREE.PlaneGeometry(2.2, 2.2);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = 0.02;

    // Ground Qi Ring
    const auraGeo = new THREE.RingGeometry(0.84, 0.98, 32);
    auraGeo.rotateX(-Math.PI / 2);
    this.auraMat = new THREE.MeshBasicMaterial({
      color: 0x58fcec,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
    this.auraMesh.position.y = 0.04;

    // Time Law Golden Wheel (真言化輪)
    this.timeWheelGroup = new THREE.Group();
    this.timeWheelGroup.position.y = 0.06;
    this.timeWheelMat = new THREE.MeshBasicMaterial({
      color: 0xffd84d,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const outerWheelGeo = new THREE.RingGeometry(1.75, 1.92, 48);
    outerWheelGeo.rotateX(-Math.PI / 2);
    const innerWheelGeo = new THREE.RingGeometry(1.25, 1.33, 24);
    innerWheelGeo.rotateX(-Math.PI / 2);
    const spokeGeo = new THREE.PlaneGeometry(0.06, 3.6);
    spokeGeo.rotateX(-Math.PI / 2);

    const outerWheel = new THREE.Mesh(outerWheelGeo, this.timeWheelMat);
    const innerWheel = new THREE.Mesh(innerWheelGeo, this.timeWheelMat);
    const spokeA = new THREE.Mesh(spokeGeo, this.timeWheelMat);
    const spokeB = new THREE.Mesh(spokeGeo, this.timeWheelMat);
    spokeB.rotation.y = Math.PI / 2;
    const spokeC = new THREE.Mesh(spokeGeo, this.timeWheelMat);
    spokeC.rotation.y = Math.PI / 4;
    const spokeD = new THREE.Mesh(spokeGeo, this.timeWheelMat);
    spokeD.rotation.y = -Math.PI / 4;

    this.timeWheelGroup.add(
      outerWheel,
      innerWheel,
      spokeA,
      spokeB,
      spokeC,
      spokeD,
    );
    this.timeWheelGroup.visible = false;

    // Temporary fallback figure while GLB downloads from CDN
    this.fallbackGroup = new THREE.Group();
    const robeTex = ProceduralTextures.createHanLiRobeTexture();
    const headTex = ProceduralTextures.createHanLiHeadTexture();
    this.textures.push(robeTex, headTex);

    const bodyGeo = new THREE.BoxGeometry(0.82, 1.32, 0.58);
    this.fallbackBodyMat = new THREE.MeshStandardMaterial({
      map: robeTex,
      roughness: 0.72,
      metalness: 0.08,
      emissive: new THREE.Color(0x0b3b24),
      emissiveIntensity: 0.45,
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, this.fallbackBodyMat);
    bodyMesh.position.y = 0.72;
    bodyMesh.castShadow = true;

    const headGeo = new THREE.BoxGeometry(0.52, 0.52, 0.52);
    const headMat = new THREE.MeshStandardMaterial({
      map: headTex,
      roughness: 0.65,
    });
    const headMesh = new THREE.Mesh(headGeo, headMat);
    headMesh.position.y = 1.66;
    headMesh.castShadow = true;

    this.fallbackGroup.add(bodyMesh, headMesh);

    this.group.add(
      contactShadow,
      this.auraMesh,
      this.timeWheelGroup,
      this.fallbackGroup,
    );
    this.scene.add(this.group);

    this.geometries.push(
      shadowGeo,
      auraGeo,
      outerWheelGeo,
      innerWheelGeo,
      spokeGeo,
      bodyGeo,
      headGeo,
    );
    this.materials.push(
      shadowMat,
      this.auraMat,
      this.timeWheelMat,
      this.fallbackBodyMat,
      headMat,
    );
  }

  public attachGltfModel(): boolean {
    if (this.gltfRoot) return true;
    const instance = this.modelManager.instantiate('hanLi');
    if (!instance) return false;

    this.gltfRoot = instance.root;
    this.gltfMaterials = instance.clonedMaterials;

    // Subtle emerald-jade cultivator tint without overwriting PBR albedo/normal textures
    for (const mat of this.gltfMaterials) {
      mat.emissive.setHex(0x0a3822);
      mat.emissiveIntensity = 0.35;
    }

    this.group.remove(this.fallbackGroup);
    this.group.add(this.gltfRoot);

    this.mixer = new THREE.AnimationMixer(this.gltfRoot);
    const clips = instance.animations;

    const idleClip =
      THREE.AnimationClip.findByName(clips, 'Idle') ?? clips[0] ?? null;
    const castClip =
      THREE.AnimationClip.findByName(clips, 'Run') ??
      THREE.AnimationClip.findByName(clips, 'Walk') ??
      clips[1] ??
      idleClip;

    if (idleClip) {
      this.idleAction = this.mixer.clipAction(idleClip);
      this.idleAction.setLoop(THREE.LoopRepeat, Infinity);
      this.idleAction.play();
      this.activeAction = this.idleAction;
    }

    if (castClip && castClip !== idleClip) {
      this.castAction = this.mixer.clipAction(castClip);
      this.castAction.setLoop(THREE.LoopRepeat, Infinity);
      this.castAction.timeScale = 1.35;
    }

    // Locate right arm bone for spell-casting sword-finger gesture enhancement
    this.gltfRoot.traverse((obj) => {
      if (
        !this.rightArmBone &&
        /rightarm|right_arm|upperarm_r/i.test(obj.name)
      ) {
        this.rightArmBone = obj;
      }
    });

    return true;
  }

  public faceTarget(targetPoint: THREE.Vector3): void {
    const dx = targetPoint.x - this.group.position.x;
    const dz = targetPoint.z - this.group.position.z;
    if (dx * dx + dz * dz > 0.01) {
      this.group.rotation.y = Math.atan2(dx, dz);
    }
    this.triggerCast();
  }

  public triggerCast(): void {
    this.castPulse = 1.0;
    this.castAnimRemaining = 0.42;

    if (
      this.castAction &&
      this.idleAction &&
      this.activeAction !== this.castAction
    ) {
      this.castAction.reset();
      this.castAction.setEffectiveWeight(1);
      this.castAction.play();
      this.idleAction.crossFadeTo(this.castAction, 0.12, true);
      this.activeAction = this.castAction;
    }
  }

  public takeDamage(amount: number): void {
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 1.0;
  }

  public update(dt: number, elapsed: number, timeScale: number): void {
    this.auraMesh.rotation.z = elapsed * 1.4;

    // Update Time Law Golden Wheel visibility & rotation
    const timeLawActive = timeScale < 0.99;
    this.timeWheelAlpha = THREE.MathUtils.damp(
      this.timeWheelAlpha,
      timeLawActive ? 0.78 : 0,
      7.5,
      dt,
    );
    if (this.timeWheelAlpha > 0.01) {
      this.timeWheelGroup.visible = true;
      this.timeWheelMat.opacity = this.timeWheelAlpha;
      this.timeWheelGroup.rotation.y = -elapsed * 1.1;
      const wheelScale = 0.85 + 0.15 * this.timeWheelAlpha;
      this.timeWheelGroup.scale.setScalar(wheelScale);
    } else {
      this.timeWheelGroup.visible = false;
    }

    // Update GLTF skeletal animation mixer
    if (this.mixer) {
      if (this.castAnimRemaining > 0) {
        this.castAnimRemaining = Math.max(0, this.castAnimRemaining - dt);
        if (
          this.castAnimRemaining === 0 &&
          this.idleAction &&
          this.castAction &&
          this.activeAction === this.castAction
        ) {
          this.idleAction.reset();
          this.idleAction.setEffectiveWeight(1);
          this.idleAction.play();
          this.castAction.crossFadeTo(this.idleAction, 0.22, true);
          this.activeAction = this.idleAction;
        }
      }

      this.mixer.update(dt);

      // Subtle bone-level spell gesture raise on cast
      if (this.rightArmBone && this.castPulse > 0.01) {
        this.rightArmBone.rotation.x -= this.castPulse * 0.55;
      }
    } else {
      const bob = Math.sin(elapsed * 3.0) * 0.05;
      this.fallbackGroup.position.y = bob;
    }

    // Damage flash vs cast aura glow
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 5);
      for (const mat of this.gltfMaterials) {
        mat.emissive.setRGB(
          0.9 * this.hitFlash,
          0.1 * (1 - this.hitFlash),
          0.1,
        );
        mat.emissiveIntensity = 0.4 + this.hitFlash * 1.4;
      }
      this.fallbackBodyMat.emissive.setRGB(
        0.85 * this.hitFlash,
        0.1 * (1 - this.hitFlash),
        0.1,
      );
      this.fallbackBodyMat.emissiveIntensity = 0.45 + this.hitFlash * 1.2;
    } else {
      const emissiveHex = timeLawActive ? 0x3b2f08 : 0x0a3822;
      const emissivePower = 0.35 + this.castPulse * 0.65;
      for (const mat of this.gltfMaterials) {
        mat.emissive.setHex(emissiveHex);
        mat.emissiveIntensity = emissivePower;
      }
      this.fallbackBodyMat.emissive.setHex(emissiveHex);
      this.fallbackBodyMat.emissiveIntensity = 0.45 + this.castPulse * 0.6;
    }

    if (this.castPulse > 0) {
      this.castPulse = Math.max(0, this.castPulse - dt * 2.8);
    }
  }

  public reset(): void {
    this.hp = this.maxHp;
    this.hitFlash = 0;
    this.castPulse = 0;
    this.castAnimRemaining = 0;
    this.group.rotation.y = 0;

    if (this.idleAction && this.activeAction !== this.idleAction) {
      this.idleAction.reset().play();
      if (this.castAction) {
        this.castAction.stop();
      }
      this.activeAction = this.idleAction;
    }
  }

  public dispose(): void {
    this.scene.remove(this.group);
    if (this.mixer) {
      this.mixer.stopAllAction();
    }
    for (const mat of this.gltfMaterials) {
      mat.dispose();
    }
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
