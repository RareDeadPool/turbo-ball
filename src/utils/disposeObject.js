/**
 * Recursively disposes Three.js geometries, materials, texture maps, and
 * InstancedMesh GPU buffers owned by the provided Object3D hierarchy.
 *
 * Uses Sets to avoid double-disposing resources shared inside the same subtree.
 */
const TEXTURE_MAP_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'bumpMap',
  'displacementMap',
  'alphaMap',
  'envMap',
  'lightMap',
];

function disposeMaterial(material, disposedMaterials, disposedTextures) {
  if (!material || disposedMaterials.has(material)) {
    return;
  }
  disposedMaterials.add(material);

  for (const key of TEXTURE_MAP_KEYS) {
    const value = material[key];
    if (value && value.isTexture && !disposedTextures.has(value)) {
      disposedTextures.add(value);
      value.dispose();
    }
  }

  material.dispose();
}

export function disposeObject(root, extraMaterials = []) {
  const disposedGeometries = new Set();
  const disposedMaterials = new Set();
  const disposedTextures = new Set();

  if (root) {
    root.traverse((node) => {
      if (node.isInstancedMesh) {
        node.dispose();
      }

      if (node.geometry && !disposedGeometries.has(node.geometry)) {
        disposedGeometries.add(node.geometry);
        node.geometry.dispose();
      }

      if (node.material) {
        if (Array.isArray(node.material)) {
          for (const material of node.material) {
            disposeMaterial(material, disposedMaterials, disposedTextures);
          }
        } else {
          disposeMaterial(node.material, disposedMaterials, disposedTextures);
        }
      }
    });
  }

  for (const material of extraMaterials) {
    disposeMaterial(material, disposedMaterials, disposedTextures);
  }
}
