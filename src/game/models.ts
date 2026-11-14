import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export const CDN_MODELS = {
  hanLi: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/Soldier.glb',
  beast: 'https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/Fox/glTF-Binary/Fox.glb',
  elite: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/RobotExpressive/RobotExpressive.glb',
} as const;

export interface CachedModelAsset {
  gltf: GLTF;
  normalizedScale: number;
  groundOffsetY: number;
  rotateY: number;
}

const _box = new THREE.Box3();
const _size = new THREE.Vector3();

export class ModelAssetManager {
  private readonly loader: GLTFLoader;
  private readonly cache = new Map<string, CachedModelAsset>();
  private loadingPromise: Promise<void> | null = null;
  public loaded = false;

  constructor() {
    THREE.Cache.enabled = true;
    this.loader = new GLTFLoader();
    this.loader.setCrossOrigin('anonymous');
  }

  public preloadAll(): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = Promise.allSettled([
      this.loadAndNormalize('hanLi', CDN_MODELS.hanLi, 2.25, Math.PI),
      this.loadAndNormalize('beast', CDN_MODELS.beast, 1.15, 0),
      this.loadAndNormalize('elite', CDN_MODELS.elite, 2.1, 0),
    ]).then(() => {
      this.loaded = true;
    });

    return this.loadingPromise;
  }

  private loadGLTF(url: string): Promise<GLTF> {
    return new Promise((resolve, reject) => {
      this.loader.load(url, resolve, undefined, reject);
    });
  }

  private async loadAndNormalize(
    key: string,
    url: string,
    targetHeight: number,
    rotateY: number,
  ): Promise<void> {
    try {
      const gltf = await this.loadGLTF(url);
      gltf.scene.updateMatrixWorld(true);
      _box.setFromObject(gltf.scene);
      _box.getSize(_size);

      const currentHeight = Math.max(_size.y, 0.001);
      const normalizedScale = targetHeight / currentHeight;
      const groundOffsetY = -_box.min.y * normalizedScale;

      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });

      this.cache.set(key, {
        gltf,
        normalizedScale,
        groundOffsetY,
        rotateY,
      });
    } catch (err) {
      console.warn(`Failed to load GLB model (${key}) from ${url}:`, err);
    }
  }

  public instantiate(
    key: 'hanLi' | 'beast' | 'elite',
  ): {
    root: THREE.Object3D;
    animations: THREE.AnimationClip[];
    clonedMaterials: THREE.MeshStandardMaterial[];
  } | null {
    const asset = this.cache.get(key);
    if (!asset) return null;

    const root = SkeletonUtils.clone(asset.gltf.scene);
    root.scale.setScalar(asset.normalizedScale);
    root.position.y = asset.groundOffsetY;
    root.rotation.y = asset.rotateY;

    const clonedMaterials: THREE.MeshStandardMaterial[] = [];
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => {
              const cloned = m.clone();
              if ((cloned as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                clonedMaterials.push(cloned as THREE.MeshStandardMaterial);
              }
              return cloned;
            });
          } else {
            const cloned = mesh.material.clone();
            mesh.material = cloned;
            if ((cloned as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
              clonedMaterials.push(cloned as THREE.MeshStandardMaterial);
            }
          }
        }
      }
    });

    return {
      root,
      animations: asset.gltf.animations,
      clonedMaterials,
    };
  }
}
