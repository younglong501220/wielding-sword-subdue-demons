import * as THREE from 'three';

interface DamageTextItem {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  tex: THREE.CanvasTexture;
  age: number;
  lifetime: number;
  vy: number;
  baseScale: number;
}

export class DamageTextSystem {
  private readonly scene: THREE.Scene;
  private readonly items: DamageTextItem[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawn(worldPos: THREE.Vector3, amount: number, isCrit = false): void {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 80;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, 160, 80);
    ctx.font = isCrit
      ? '900 42px "Noto Sans TC", sans-serif'
      : '800 34px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const text = isCrit ? `雷破 ${amount}` : `-${amount}`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
    ctx.strokeText(text, 80, 40);

    ctx.fillStyle = isCrit ? '#ffd84d' : '#7df9ff';
    ctx.fillText(text, 80, 40);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(
      worldPos.x + (Math.random() - 0.5) * 0.4,
      worldPos.y + 1.4,
      worldPos.z + (Math.random() - 0.5) * 0.4,
    );
    const baseScale = isCrit ? 1.85 : 1.45;
    sprite.scale.set(baseScale * 1.6, baseScale * 0.8, 1);

    this.scene.add(sprite);
    this.items.push({
      sprite,
      mat,
      tex,
      age: 0,
      lifetime: 0.72,
      vy: 2.3,
      baseScale,
    });
  }

  public update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.age += dt;
      if (item.age >= item.lifetime) {
        this.scene.remove(item.sprite);
        item.tex.dispose();
        item.mat.dispose();
        this.items.splice(i, 1);
        continue;
      }
      const t = item.age / item.lifetime;
      item.sprite.position.y += item.vy * dt;
      item.vy *= 1 - 2.2 * dt;

      const pop = t < 0.18 ? 0.7 + (t / 0.18) * 0.45 : 1.15 - (t - 0.18) * 0.25;
      item.sprite.scale.set(item.baseScale * 1.6 * pop, item.baseScale * 0.8 * pop, 1);
      item.mat.opacity = t > 0.55 ? 1.0 - (t - 0.55) / 0.45 : 1.0;
    }
  }

  public clear(): void {
    for (const item of this.items) {
      this.scene.remove(item.sprite);
      item.tex.dispose();
      item.mat.dispose();
    }
    this.items.length = 0;
  }

  public dispose(): void {
    this.clear();
  }
}
