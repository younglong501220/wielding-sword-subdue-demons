import * as THREE from 'three';
import { GameConfig } from './config';

export class BillboardParticleSystem {
  private readonly scene: THREE.Scene;
  private readonly maxCount = GameConfig.particles.maxCount;
  private activeCount = 0;

  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly colors: Float32Array;
  private readonly sizes: Float32Array;
  private readonly initialSizes: Float32Array;
  private readonly alphas: Float32Array;
  private readonly ages: Float32Array;
  private readonly lifetimes: Float32Array;
  private readonly types: Float32Array;

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly points: THREE.Points;

  private readonly posAttr: THREE.BufferAttribute;
  private readonly colorAttr: THREE.BufferAttribute;
  private readonly sizeAttr: THREE.BufferAttribute;
  private readonly alphaAttr: THREE.BufferAttribute;
  private readonly typeAttr: THREE.BufferAttribute;

  constructor(scene: THREE.Scene, pixelRatio: number) {
    this.scene = scene;

    this.positions = new Float32Array(this.maxCount * 3);
    this.velocities = new Float32Array(this.maxCount * 3);
    this.colors = new Float32Array(this.maxCount * 3);
    this.sizes = new Float32Array(this.maxCount);
    this.initialSizes = new Float32Array(this.maxCount);
    this.alphas = new Float32Array(this.maxCount);
    this.ages = new Float32Array(this.maxCount);
    this.lifetimes = new Float32Array(this.maxCount);
    this.types = new Float32Array(this.maxCount);

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.colorAttr = new THREE.BufferAttribute(this.colors, 3);
    this.sizeAttr = new THREE.BufferAttribute(this.sizes, 1);
    this.alphaAttr = new THREE.BufferAttribute(this.alphas, 1);
    this.typeAttr = new THREE.BufferAttribute(this.types, 1);

    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.alphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.typeAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aColor', this.colorAttr);
    this.geometry.setAttribute('aSize', this.sizeAttr);
    this.geometry.setAttribute('aAlpha', this.alphaAttr);
    this.geometry.setAttribute('aType', this.typeAttr);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        attribute float aType;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vType;

        uniform float uPixelRatio;

        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vType = aType;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / -mvPosition.z), 1.0, 96.0);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vType;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);

          if (vType < 0.5) {
            vec2 flatUv = vec2(uv.x, uv.y * 1.45);
            float diamond = abs(flatUv.x) + abs(flatUv.y);
            if (diamond > 0.52) discard;

            float gridLine = smoothstep(0.08, 0.0, abs(abs(flatUv.x) - abs(flatUv.y)));
            float core = smoothstep(0.28, 0.0, diamond);
            float alpha = smoothstep(0.52, 0.08, diamond) * vAlpha;
            vec3 finalCol = mix(vColor, vec3(0.92, 1.0, 1.0), core * 0.7 + gridLine * 0.35);
            gl_FragColor = vec4(finalCol, alpha);
          } else {
            float dist = length(uv);
            if (dist > 0.5) discard;
            float flare = smoothstep(0.14, 0.0, abs(uv.x)) * smoothstep(0.5, 0.0, abs(uv.y))
                        + smoothstep(0.14, 0.0, abs(uv.y)) * smoothstep(0.5, 0.0, abs(uv.x));
            float core = smoothstep(0.24, 0.0, dist);
            float alpha = (smoothstep(0.5, 0.05, dist) + flare * 0.4) * vAlpha;
            vec3 finalCol = mix(vColor, vec3(1.0, 0.99, 0.85), core * 0.85);
            gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 1.0));
          }
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
  }

  public setPixelRatio(pixelRatio: number): void {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    size: number,
    lifetime: number,
    type: number,
  ): void {
    if (this.activeCount >= this.maxCount) return;
    const i = this.activeCount;
    const i3 = i * 3;

    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;

    this.velocities[i3] = vx;
    this.velocities[i3 + 1] = vy;
    this.velocities[i3 + 2] = vz;

    this.colors[i3] = r;
    this.colors[i3 + 1] = g;
    this.colors[i3 + 2] = b;

    this.initialSizes[i] = size;
    this.sizes[i] = size;
    this.alphas[i] = 1.0;
    this.ages[i] = 0.0;
    this.lifetimes[i] = lifetime;
    this.types[i] = type;

    this.activeCount++;
  }

  public emitSwordTrail(pos: THREE.Vector3, swordVel: THREE.Vector3): void {
    const jitter = 0.16;
    const px = pos.x + (Math.random() - 0.5) * jitter;
    const py = pos.y + (Math.random() - 0.5) * jitter;
    const pz = pos.z + (Math.random() - 0.5) * jitter;

    const vx = -swordVel.x * 0.06 + (Math.random() - 0.5) * 1.4;
    const vy = -swordVel.y * 0.06 + (Math.random() - 0.5) * 1.0;
    const vz = -swordVel.z * 0.06 + (Math.random() - 0.5) * 1.4;

    const shade = 0.85 + Math.random() * 0.15;
    this.spawn(
      px,
      py,
      pz,
      vx,
      vy,
      vz,
      0.35 * shade,
      0.98 * shade,
      0.95 * shade,
      0.34 + Math.random() * 0.18,
      GameConfig.particles.trailLifetime,
      0,
    );
  }

  public emitLightningBurst(
    hitPos: THREE.Vector3,
    count: number = GameConfig.particles.burstSparkCount,
  ): void {
    for (let k = 0; k < count; k++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.68;
      const speed = 5.5 + Math.random() * 10.5;

      const vx = Math.sin(phi) * Math.cos(theta) * speed;
      const vy = Math.cos(phi) * speed + 2.5;
      const vz = Math.sin(phi) * Math.sin(theta) * speed;

      const goldTint = 0.72 + Math.random() * 0.28;
      this.spawn(
        hitPos.x,
        Math.max(0.25, hitPos.y),
        hitPos.z,
        vx,
        vy,
        vz,
        1.0,
        goldTint,
        0.15 + Math.random() * 0.2,
        0.38 + Math.random() * 0.28,
        GameConfig.particles.sparkLifetime * (0.75 + Math.random() * 0.5),
        1,
      );
    }
  }

  public emitDarkExplosion(pos: THREE.Vector3, count = 18): void {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.0;
      this.spawn(
        pos.x,
        pos.y + 0.5,
        pos.z,
        Math.cos(a) * spd,
        3.0 + Math.random() * 4.5,
        Math.sin(a) * spd,
        0.65,
        0.15,
        0.35,
        0.45,
        0.42,
        1,
      );
    }
  }

  public update(dt: number): void {
    const gravity = GameConfig.particles.gravity;
    let i = 0;

    while (i < this.activeCount) {
      this.ages[i] += dt;
      if (this.ages[i] >= this.lifetimes[i]) {
        const last = this.activeCount - 1;
        if (i !== last) {
          const i3 = i * 3;
          const l3 = last * 3;
          this.positions[i3] = this.positions[l3];
          this.positions[i3 + 1] = this.positions[l3 + 1];
          this.positions[i3 + 2] = this.positions[l3 + 2];

          this.velocities[i3] = this.velocities[l3];
          this.velocities[i3 + 1] = this.velocities[l3 + 1];
          this.velocities[i3 + 2] = this.velocities[l3 + 2];

          this.colors[i3] = this.colors[l3];
          this.colors[i3 + 1] = this.colors[l3 + 1];
          this.colors[i3 + 2] = this.colors[l3 + 2];

          this.initialSizes[i] = this.initialSizes[last];
          this.sizes[i] = this.sizes[last];
          this.alphas[i] = this.alphas[last];
          this.ages[i] = this.ages[last];
          this.lifetimes[i] = this.lifetimes[last];
          this.types[i] = this.types[last];
        }
        this.activeCount--;
        continue;
      }

      const i3 = i * 3;
      const progress = this.ages[i] / this.lifetimes[i];
      const remain = 1.0 - progress;

      if (this.types[i] >= 0.5) {
        this.velocities[i3 + 1] -= gravity * dt;
        this.velocities[i3] *= 1.0 - 1.5 * dt;
        this.velocities[i3 + 2] *= 1.0 - 1.5 * dt;

        this.positions[i3] += this.velocities[i3] * dt;
        this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
        this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;

        if (this.positions[i3 + 1] < 0.06) {
          this.positions[i3 + 1] = 0.06;
          this.velocities[i3 + 1] = Math.abs(this.velocities[i3 + 1]) * 0.42;
        }
        this.sizes[i] = this.initialSizes[i] * (0.4 + 0.6 * remain);
        this.alphas[i] = remain * remain;
      } else {
        this.positions[i3] += this.velocities[i3] * dt;
        this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
        this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;

        this.sizes[i] = this.initialSizes[i] * remain;
        this.alphas[i] = remain;
      }

      i++;
    }

    this.posAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
    this.typeAttr.needsUpdate = true;
    this.geometry.setDrawRange(0, this.activeCount);
  }

  public clear(): void {
    this.activeCount = 0;
    this.geometry.setDrawRange(0, 0);
  }

  public dispose(): void {
    this.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
  }
}
