import * as THREE from 'three';

interface LightningBolt {
  line: THREE.Line;
  geo: THREE.BufferGeometry;
  mat: THREE.LineBasicMaterial;
  positions: Float32Array;
  active: boolean;
  age: number;
  lifetime: number;
  start: THREE.Vector3;
  end: THREE.Vector3;
  jitter: number;
}

const _tmpEnd = new THREE.Vector3();

export class LightningArcSystem {
  private readonly scene: THREE.Scene;
  private readonly segments = 8;
  private readonly bolts: LightningBolt[] = [];

  constructor(scene: THREE.Scene, poolSize = 96) {
    this.scene = scene;

    for (let i = 0; i < poolSize; i++) {
      const positions = new Float32Array((this.segments + 1) * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const mat = new THREE.LineBasicMaterial({
        color: i % 3 === 0 ? 0xfff5ad : 0xffd22b,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.scene.add(line);

      this.bolts.push({
        line,
        geo,
        mat,
        positions,
        active: false,
        age: 0,
        lifetime: 0.08,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
        jitter: 0.35,
      });
    }
  }

  public spawnBolt(
    startPos: THREE.Vector3,
    endPos: THREE.Vector3,
    jitter = 0.38,
    lifetime = 0.085,
  ): void {
    const bolt = this.bolts.find((b) => !b.active) ?? this.bolts[0];
    bolt.active = true;
    bolt.age = 0;
    bolt.lifetime = lifetime;
    bolt.start.copy(startPos);
    bolt.end.copy(endPos);
    bolt.jitter = jitter;
    bolt.line.visible = true;
    bolt.mat.opacity = 1.0;
    this.rebuildVertices(bolt);
  }

  public spawnImpactBurst(hitPos: THREE.Vector3): void {
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const len = 1.3 + Math.random() * 1.6;
      _tmpEnd.set(
        hitPos.x + Math.cos(a) * len,
        Math.max(0.15, hitPos.y + (Math.random() - 0.2) * 1.8),
        hitPos.z + Math.sin(a) * len,
      );
      this.spawnBolt(hitPos, _tmpEnd, 0.45, 0.12);
    }
  }

  private rebuildVertices(bolt: LightningBolt): void {
    const { positions, start, end, jitter } = bolt;
    const n = this.segments;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      let x = start.x + (end.x - start.x) * t;
      let y = start.y + (end.y - start.y) * t;
      let z = start.z + (end.z - start.z) * t;

      if (i > 0 && i < n) {
        const envelope = Math.sin(t * Math.PI);
        x += (Math.random() - 0.5) * jitter * 2 * envelope;
        y += (Math.random() - 0.5) * jitter * 2 * envelope;
        z += (Math.random() - 0.5) * jitter * 2 * envelope;
      }
      const idx = i * 3;
      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;
    }
    bolt.geo.attributes.position.needsUpdate = true;
  }

  public update(dt: number): void {
    for (let i = 0; i < this.bolts.length; i++) {
      const bolt = this.bolts[i];
      if (!bolt.active) continue;

      bolt.age += dt;
      if (bolt.age >= bolt.lifetime) {
        bolt.active = false;
        bolt.line.visible = false;
        continue;
      }

      this.rebuildVertices(bolt);
      bolt.mat.opacity = 1.0 - bolt.age / bolt.lifetime;
    }
  }

  public clear(): void {
    for (const bolt of this.bolts) {
      bolt.active = false;
      bolt.line.visible = false;
    }
  }

  public dispose(): void {
    for (const bolt of this.bolts) {
      this.scene.remove(bolt.line);
      bolt.geo.dispose();
      bolt.mat.dispose();
    }
    this.bolts.length = 0;
  }
}
