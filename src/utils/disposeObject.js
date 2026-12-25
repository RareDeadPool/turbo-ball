/**
 * Recursively disposes Three.js geometries, materials, and texture maps
 * owned by the provided Object3D hierarchy.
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

export function disposeObject(root) {
  if (!root) {
    return;
  }

  const disposedGeometries = new Set();
  const disposedMaterials = new Set();
  const disposedTextures = new Set();

  root.traverse((node) => {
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
