import * as THREE from 'three';
import { GameConfig, SwordCountOption } from './config';
import { LightningArcSystem } from './lightning';
import { BillboardParticleSystem } from './particles';

interface RingConfig {
  radius: number;
  baseY: number;
  speed: number;
  tiltX: number;
  tiltZ: number;
  bobAmp: number;
}

export interface FlyingSword {
  id: number;
  mesh: THREE.Group;
  state: 'ORBIT' | 'ATTACK' | 'RETURN';
  ringIndex: number;
  radialOffset: number;
  heightOffset: number;
  baseAngle: number;
  phase: number;
  velocity: THREE.Vector3;
  traveledDist: number;
  maxDist: number;
  trailAccumulator: number;
  lightningCooldown: number;
  returnTimer: number;
  box3: THREE.Box3;
  orbitPos: THREE.Vector3;
  orbitDir: THREE.Vector3;
}

const _prevPos = new THREE.Vector3();
const _stepPos = new THREE.Vector3();
const _desiredDir = new THREE.Vector3();
const _desiredVel = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _baseDir = new THREE.Vector3();
const _aimPoint = new THREE.Vector3();
const _flightDir = new THREE.Vector3();
const _boltEnd = new THREE.Vector3();

export class SwordFormation {
  private readonly scene: THREE.Scene;
  private readonly particles: BillboardParticleSystem;
  private readonly lightning: LightningArcSystem;

  public swords: FlyingSword[] = [];
  public totalCount: SwordCountOption = GameConfig.swords.defaultCount;
  public batchCount = 12;

  private readonly rings: RingConfig[] = [
    { radius: 2.25, baseY: 1.55, speed: 1.75, tiltX: 0.24, tiltZ: 0.14, bobAmp: 0.22 },
    { radius: 3.15, baseY: 2.35, speed: -1.35, tiltX: -0.32, tiltZ: 0.22, bobAmp: 0.28 },
    { radius: 1.75, baseY: 3.45, speed: 2.15, tiltX: 0.12, tiltZ: -0.28, bobAmp: 0.18 },
  ];

  // Shared geometries & PBR materials across 12 / 36 / 108 formation rebuilds (zero GPU memory leak)
  private readonly bladeGeo: THREE.BufferGeometry;
  private readonly spineGeo: THREE.BufferGeometry;
  private readonly guardGeo: THREE.BufferGeometry;
  private readonly hiltGeo: THREE.BufferGeometry;

  private readonly bladeMat: THREE.MeshStandardMaterial;
  private readonly guardMat: THREE.MeshStandardMaterial;
  private readonly hiltMat: THREE.MeshStandardMaterial;

  constructor(
    scene: THREE.Scene,
    particles: BillboardParticleSystem,
    lightning: LightningArcSystem,
  ) {
    this.scene = scene;
    this.particles = particles;
    this.lightning = lightning;

    this.bladeGeo = new THREE.ConeGeometry(0.19, 1.32, 3);
    this.bladeGeo.scale(1.0, 1.0, 0.22);
    this.bladeGeo.rotateX(Math.PI / 2);

    this.spineGeo = new THREE.BoxGeometry(0.05, 0.06, 1.05);
    this.guardGeo = new THREE.BoxGeometry(0.32, 0.07, 0.08);
    this.hiltGeo = new THREE.BoxGeometry(0.1, 0.05, 0.24);

    this.bladeMat = new THREE.MeshStandardMaterial({
      color: 0x7df9ff,
      emissive: 0x26e6d8,
      emissiveIntensity: 0.78,
      roughness: 0.2,
      metalness: 0.7,
    });

    this.guardMat = new THREE.MeshStandardMaterial({
      color: 0xf7dc6f,
      emissive: 0xb7950b,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.88,
    });

    this.hiltMat = new THREE.MeshStandardMaterial({
      color: 0x1e6b52,
      roughness: 0.6,
      metalness: 0.2,
    });

    this.setSwordCount(this.totalCount, 0);
  }

  public setSwordCount(count: SwordCountOption, elapsed = 0): void {
    for (const s of this.swords) {
      this.scene.remove(s.mesh);
    }
    this.swords.length = 0;

    this.totalCount = count;
    this.batchCount = count === 12 ? 4 : count === 36 ? 12 : 36;

    const perRingCount = count / this.rings.length;

    for (let i = 0; i < count; i++) {
      const swordGroup = new THREE.Group();

      const blade = new THREE.Mesh(this.bladeGeo, this.bladeMat);
      blade.castShadow = true;

      const spine = new THREE.Mesh(this.spineGeo, this.guardMat);
      spine.position.z = -0.1;

      const guard = new THREE.Mesh(this.guardGeo, this.guardMat);
      guard.position.z = -0.58;

      const hilt = new THREE.Mesh(this.hiltGeo, this.hiltMat);
      hilt.position.z = -0.74;

      swordGroup.add(blade, spine, guard, hilt);
      this.scene.add(swordGroup);

      const ringIndex = i % this.rings.length;
      const slotInRing = Math.floor(i / this.rings.length);

      let radialOffset = 0;
      let heightOffset = 0;
      if (count > 36) {
        const subLayer = Math.floor(slotInRing / 12);
        radialOffset = (subLayer - 1) * 0.58;
        heightOffset = (subLayer - 1) * 0.42;
      }

      const sword: FlyingSword = {
        id: i,
        mesh: swordGroup,
        state: 'ORBIT',
        ringIndex,
        radialOffset,
        heightOffset,
        baseAngle: (slotInRing / perRingCount) * Math.PI * 2 + ringIndex * 0.35,
        phase: i * 0.55,
        velocity: new THREE.Vector3(),
        traveledDist: 0,
        maxDist: GameConfig.swords.maxTravelDist,
        trailAccumulator: 0,
        lightningCooldown: 0,
        returnTimer: 0,
        box3: new THREE.Box3(),
        orbitPos: new THREE.Vector3(),
        orbitDir: new THREE.Vector3(),
      };

      this.computeOrbitTransform(sword, elapsed);
      swordGroup.position.copy(sword.orbitPos);
      _lookTarget.copy(sword.orbitPos).add(sword.orbitDir);
      swordGroup.lookAt(_lookTarget);

      this.swords.push(sword);
    }
  }

  private computeOrbitTransform(sword: FlyingSword, time: number): void {
    const ring = this.rings[sword.ringIndex];
    const radius = ring.radius + sword.radialOffset;
    const angle = sword.baseAngle + time * ring.speed;
    const dirSign = ring.speed >= 0 ? 1 : -1;

    const lx = Math.cos(angle) * radius;
    const lz = Math.sin(angle) * radius;
    const ly = Math.sin(angle * 2.0 + sword.phase) * ring.bobAmp;

    const cosX = Math.cos(ring.tiltX);
    const sinX = Math.sin(ring.tiltX);
    const cosZ = Math.cos(ring.tiltZ);
    const sinZ = Math.sin(ring.tiltZ);

    const y1 = ly * cosX - lz * sinX;
    const z1 = ly * sinX + lz * cosX;
    const x1 = lx;

    const x2 = x1 * cosZ - y1 * sinZ;
    const y2 = x1 * sinZ + y1 * cosZ;
    const z2 = z1;

    sword.orbitPos.set(x2, ring.baseY + sword.heightOffset + y2, z2);

    const dlx = -Math.sin(angle) * dirSign;
    const dlz = Math.cos(angle) * dirSign;
    const dly = Math.cos(angle * 2.0 + sword.phase) * ring.bobAmp * 0.35;

    const dy1 = dly * cosX - dlz * sinX;
    const dz1 = dly * sinX + dlz * cosX;
    const dx1 = dlx;

    const dx2 = dx1 * cosZ - dy1 * sinZ;
    const dy2 = dx1 * sinZ + dy1 * cosZ;
    const dz2 = dz1;

    sword.orbitDir.set(dx2, dy2, dz2).normalize();
  }

  public launchBatch(targetPoint: THREE.Vector3): boolean {
    const orbiting = this.swords.filter((s) => s.state === 'ORBIT');
    if (orbiting.length === 0) return false;

    orbiting.sort(
      (a, b) =>
        a.mesh.position.distanceToSquared(targetPoint) -
        b.mesh.position.distanceToSquared(targetPoint),
    );
    const count = Math.min(this.batchCount, orbiting.length);

    _baseDir.set(targetPoint.x, 0, targetPoint.z);
    if (_baseDir.lengthSq() < 0.05) {
      _baseDir.set(0, 0, 1);
    } else {
      _baseDir.normalize();
    }

    const targetDist = Math.max(Math.hypot(targetPoint.x, targetPoint.z), 4.5);
    const totalSpread = count > 12 ? 0.68 : count < 12 ? 0.32 : 0.46;

    for (let i = 0; i < count; i++) {
      const sword = orbiting[i];
      const ratio = count > 1 ? i / (count - 1) - 0.5 : 0;
      const spreadAngle = ratio * totalSpread;

      const cosA = Math.cos(spreadAngle);
      const sinA = Math.sin(spreadAngle);
      const aimX = (_baseDir.x * cosA - _baseDir.z * sinA) * targetDist;
      const aimZ = (_baseDir.x * sinA + _baseDir.z * cosA) * targetDist;
      const aimY = 0.72 + (i % 3) * 0.14;

      _aimPoint.set(aimX, aimY, aimZ);
      _flightDir.subVectors(_aimPoint, sword.mesh.position).normalize();

      sword.state = 'ATTACK';
      sword.velocity.copy(_flightDir).multiplyScalar(GameConfig.swords.attackSpeed);
      sword.traveledDist = 0;
      sword.maxDist = Math.max(targetDist + 4.5, GameConfig.swords.maxTravelDist);
      sword.trailAccumulator = 0;
      sword.lightningCooldown = Math.random() * 0.03;

      _lookTarget.copy(sword.mesh.position).add(_flightDir);
      sword.mesh.lookAt(_lookTarget);
    }

    return true;
  }

  public triggerReturn(sword: FlyingSword): void {
    sword.state = 'RETURN';
    sword.returnTimer = 0;
    sword.velocity.y = Math.max(sword.velocity.y, 4.5);
  }

  public getOrbitingCount(): number {
    let count = 0;
    for (const s of this.swords) {
      if (s.state === 'ORBIT') count++;
    }
    return count;
  }

  public update(dt: number, elapsed: number): void {
    const trailRate = GameConfig.particles.trailRatePerSec;

    for (let i = 0; i < this.swords.length; i++) {
      const sword = this.swords[i];
      this.computeOrbitTransform(sword, elapsed);

      if (sword.state === 'ORBIT') {
        sword.mesh.position.lerp(sword.orbitPos, Math.min(1, dt * 12));
        _lookTarget.copy(sword.mesh.position).add(sword.orbitDir);
        sword.mesh.lookAt(_lookTarget);
      } else if (sword.state === 'ATTACK') {
        _prevPos.copy(sword.mesh.position);
        const stepLen = sword.velocity.length() * dt;
        sword.mesh.position.addScaledVector(sword.velocity, dt);
        sword.traveledDist += stepLen;

        sword.trailAccumulator += trailRate * dt;
        const emitCount = Math.floor(sword.trailAccumulator);
        if (emitCount > 0) {
          sword.trailAccumulator -= emitCount;
          for (let e = 0; e < emitCount; e++) {
            const alpha = (e + 0.5) / emitCount;
            _stepPos.lerpVectors(_prevPos, sword.mesh.position, alpha);
            this.particles.emitSwordTrail(_stepPos, sword.velocity);
          }
        }

        sword.lightningCooldown -= dt;
        if (sword.lightningCooldown <= 0) {
          sword.lightningCooldown = 0.032 + Math.random() * 0.045;
          _boltEnd
            .copy(sword.mesh.position)
            .addScaledVector(sword.velocity, -0.085)
            .add(_stepPos.set((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.7));
          this.lightning.spawnBolt(sword.mesh.position, _boltEnd, 0.28, 0.075);
        }

        sword.mesh.updateMatrixWorld(true);
        sword.box3.setFromObject(sword.mesh).expandByScalar(0.38);

        if (sword.traveledDist >= sword.maxDist) {
          this.triggerReturn(sword);
        }
      } else if (sword.state === 'RETURN') {
        sword.returnTimer += dt;
        _desiredDir.subVectors(sword.orbitPos, sword.mesh.position);
        const dist = _desiredDir.length();

        if (dist < 0.55 || sword.returnTimer > 2.2) {
          sword.state = 'ORBIT';
          sword.mesh.position.copy(sword.orbitPos);
          continue;
        }

        _desiredDir.normalize();
        _desiredVel.copy(_desiredDir).multiplyScalar(GameConfig.swords.returnSpeed);
        const steerStrength = Math.min(1, dt * (6.5 + sword.returnTimer * 4));
        sword.velocity.lerp(_desiredVel, steerStrength);
        sword.mesh.position.addScaledVector(sword.velocity, dt);

        if (sword.velocity.lengthSq() > 0.1) {
          _lookTarget.copy(sword.mesh.position).add(sword.velocity);
          sword.mesh.lookAt(_lookTarget);
        }

        sword.trailAccumulator += trailRate * 0.45 * dt;
        while (sword.trailAccumulator >= 1) {
          sword.trailAccumulator -= 1;
          this.particles.emitSwordTrail(sword.mesh.position, sword.velocity);
        }
      }
    }
  }

  public reset(): void {
    for (const sword of this.swords) {
      sword.state = 'ORBIT';
      sword.traveledDist = 0;
      sword.returnTimer = 0;
      this.computeOrbitTransform(sword, 0);
      sword.mesh.position.copy(sword.orbitPos);
      _lookTarget.copy(sword.orbitPos).add(sword.orbitDir);
      sword.mesh.lookAt(_lookTarget);
    }
  }

  public dispose(): void {
    for (const s of this.swords) {
      this.scene.remove(s.mesh);
    }
    this.swords.length = 0;
    this.bladeGeo.dispose();
    this.spineGeo.dispose();
    this.guardGeo.dispose();
    this.hiltGeo.dispose();
    this.bladeMat.dispose();
    this.guardMat.dispose();
    this.hiltMat.dispose();
  }
}
