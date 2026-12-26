import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import {
  acceleratedRaycast,
  computeBoundsTree,
  disposeBoundsTree,
} from 'three-mesh-bvh';

// Install three-mesh-bvh helpers once globally so BVH raycasting works everywhere.
if (!THREE.BufferGeometry.prototype.computeBoundsTree) {
  THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
  THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
  THREE.Mesh.prototype.raycast = acceleratedRaycast;
}

const DRACO_LOCAL_PATH = '/draco/';
const DRACO_CDN_FALLBACK = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

/**
 * Singleton GLB / glTF loader with DRACO + Meshopt compression support, prototype caching,
 * SkeletonUtils cloning (safe for SkinnedMesh rigs in 1v1/2v2), Vite SPA 404 detection,
 * and local File / Blob URL drag-and-drop support.
 */
class GLBCarLoaderSingleton {
  constructor() {
    this._draco = new DRACOLoader();
    this._draco.setDecoderPath(DRACO_LOCAL_PATH);

    this._loader = new GLTFLoader();
    this._loader.setDRACOLoader(this._draco);
    if (MeshoptDecoder) {
      this._loader.setMeshoptDecoder(MeshoptDecoder);
    }

    /** @type {Map<string, Promise<object|null>>} */
    this._cache = new Map();
    this._customUrlSet = new Set();
  }

  /** Verifies URL actually points to a binary glTF / JSON glTF rather than Vite's HTML SPA fallback. */
  async _verifyAssetExists(url) {
    if (url.startsWith('blob:') || url.startsWith('data:')) return true;
    try {
      const res = await fetch(url, { method: 'HEAD' });
      if (!res.ok) return false;
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (ctype.includes('text/html')) return false;
      return true;
    } catch {
      return false;
    }
  }

  /** Loads and caches a glTF prototype from `/models/cars/<file>.glb`. Returns null on missing/404. */
  loadPrototype(url) {
    if (!url) return Promise.resolve(null);
    if (this._cache.has(url)) return this._cache.get(url);

    const p = (async () => {
      const exists = await this._verifyAssetExists(url);
      if (!exists) return null;
      try {
        return await this._loader.loadAsync(url);
      } catch (err) {
        // Retry once with official gstatic Draco CDN if local decoder ever fails
        if (String(err?.message || err).toLowerCase().includes('draco')) {
          try {
            this._draco.setDecoderPath(DRACO_CDN_FALLBACK);
            return await this._loader.loadAsync(url);
          } catch {
            return null;
          }
        }
        console.warn(`[GLBCarLoader] Failed to load ${url}:`, err);
        return null;
      }
    })();

    this._cache.set(url, p);
    return p;
  }

  /** Returns a freshly cloned scene instance (SkeletonUtils-safe) or null if GLB is unavailable. */
  async loadClonedScene(url) {
    const gltf = await this.loadPrototype(url);
    if (!gltf?.scene) return null;
    const cloned = cloneSkinned(gltf.scene);
    cloned.name = `glb-clone-${url.split('/').pop()}`;
    return { scene: cloned, gltf };
  }

  /** Loads a local PC `.glb` File (drag-and-drop testing) without caching forever. */
  async loadFromFile(file) {
    const blobUrl = URL.createObjectURL(file);
    this._customUrlSet.add(blobUrl);
    try {
      const gltf = await this._loader.loadAsync(blobUrl);
      const cloned = cloneSkinned(gltf.scene);
      return { scene: cloned, gltf, name: file.name, blobUrl };
    } catch (err) {
      URL.revokeObjectURL(blobUrl);
      this._customUrlSet.delete(blobUrl);
      throw err;
    }
  }

  releaseBlobUrl(url) {
    if (this._customUrlSet.has(url)) {
      URL.revokeObjectURL(url);
      this._customUrlSet.delete(url);
    }
  }

  dispose() {
    for (const url of this._customUrlSet) URL.revokeObjectURL(url);
    this._customUrlSet.clear();
    this._draco.dispose();
    this._cache.clear();
  }
}

export const GLBCarLoader = new GLBCarLoaderSingleton();
