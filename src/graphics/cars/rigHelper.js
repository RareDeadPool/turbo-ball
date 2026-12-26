import * as THREE from 'three';
import {
  BOOST_THEMES,
  buildAfterburners,
  buildWheelUnit,
  createCarMaterialPack,
  createRimGeometry,
} from './CarPartsLibrary.js';
import { CarPaintEngine, applyPaintAtlasUVs } from '../paint/CarPaintEngine.js';

/**
 * Shared rig builder normalizing grounding, non-overlapping paint atlas UVs,
 * wheel assemblies, live accent/rim/caliper/boost customization, and zero-leak disposal.
 */
export function finalizeArsenalRig({
  id,
  root,
  bodyGroup,
  paintableMeshes,
  wheelSpecs,
  thrusters,
  mats,
  config = {},
}) {
  const rimStyle = config.rimStyle ?? '5spoke';
  const boostTheme =
    config.customBoostColor
      ? { inner: '#fff8ea', outer: config.customBoostColor }
      : BOOST_THEMES.find((t) => t.id === config.boostThemeId) ?? BOOST_THEMES[0];

  const paintEngine = new CarPaintEngine({
    primaryColor: config.primaryColor ?? '#146ee0',
    secondaryColor: config.secondaryColor ?? '#f4f8fc',
    useGradient: Boolean(config.useGradient),
    finish: config.finish ?? 'satin',
    livery: config.livery ?? 'dual-stripes',
    liveryOpacity: config.liveryOpacity ?? 0.92,
    liveryScale: config.liveryScale ?? 1.0,
    wear: config.wear ?? 0.35,
    anisotropy: config.anisotropy ?? 8,
  });

  // Bind shared paintEngine material & apply deterministic non-overlapping UV atlas
  for (const pm of paintableMeshes) {
    pm.material = paintEngine.material;
    pm.castShadow = true;
    pm.receiveShadow = true;
  }
  applyPaintAtlasUVs(paintableMeshes);
  for (const pm of paintableMeshes) {
    try { pm.geometry.computeBoundsTree?.(); } catch { /* noop */ }
  }

  // Build articulated wheels & normalize bottom-of-tire to y = -0.72 relative to rigid-body center
  const wheelUnits = wheelSpecs.map((ws) => {
    const unit = buildWheelUnit({ ...ws, rimStyle, mats });
    root.add(unit.knuckle);
    return unit;
  });
  const wheels = {
    fl: wheelUnits.find((w) => w.name === 'FL') ?? wheelUnits[0],
    fr: wheelUnits.find((w) => w.name === 'FR') ?? wheelUnits[1],
    rl: wheelUnits.find((w) => w.name === 'RL') ?? wheelUnits[2],
    rr: wheelUnits.find((w) => w.name === 'RR') ?? wheelUnits[3],
  };

  // Shift internal groups vertically so lowest tire edge always rests cleanly at local y = -0.722
  let lowestY = Infinity;
  for (const w of wheelUnits) {
    const bottom = w.baseY - w.radius;
    if (bottom < lowestY) lowestY = bottom;
  }
  const yShift = -0.722 - lowestY;
  if (Math.abs(yShift) > 0.001) {
    bodyGroup.position.y += yShift;
    for (const w of wheelUnits) {
      w.baseY += yShift;
      w.knuckle.position.y = w.baseY;
    }
  }

  const boundingBox = new THREE.Box3().setFromObject(root);

  const decalGroup = new THREE.Group();
  decalGroup.name = 'car-decals';
  root.add(decalGroup);

  const shiftedThrusters = thrusters.map((t) => new THREE.Vector3(t.x, t.y, t.z));
  const { flamesGroup, boostLight, flameMats, setTheme } = buildAfterburners(shiftedThrusters, boostTheme);
  bodyGroup.add(flamesGroup, boostLight);
  const ownedMaterials = [...mats.owned, ...flameMats, paintEngine.texture, paintEngine.material];

  const setRimStyle = (styleId) => {
    for (const w of wheelUnits) {
      const { radius, width, side } = w.rimMesh.userData.rimMeta;
      const oldGeo = w.rimMesh.geometry;
      w.rimMesh.geometry = createRimGeometry(styleId, radius, width, side);
      oldGeo.dispose();
    }
  };

  return {
    id,
    source: `arsenal-${id}`,
    isGLB: false,
    root,
    bodyGroup,
    decalGroup,
    solidMeshes: paintableMeshes,
    paintableMeshes,
    accentMeshes: [],
    wheels,
    wheelAssemblies: wheelUnits,
    wheelContactOffsets: wheelUnits.map((w) => ({ x: w.baseX, y: 0, z: w.baseZ })),
    thrusters: shiftedThrusters,
    exhaustPositions: shiftedThrusters.map((t) => new THREE.Vector3(t.x, t.y + yShift, t.z)),
    flames: [flamesGroup],
    boostLight,
    brakeLightMat: mats.brakeLightMat,
    reverseLightMat: mats.reverseLightMat,
    accentMat: mats.accentMat,
    caliperMat: mats.caliperMat,
    rimMat: mats.rimMat,
    paintMaterial: paintEngine.material,
    paintEngine,
    boundingBox,
    ownedMaterials,
    hasAnimatedWheels: true,
    setRimStyle,
    setFlameTheme: setTheme,
    setPrimaryColor(hex) {
      paintEngine.updateConfig({ primaryColor: hex });
    },
    setFinish(finishId) {
      paintEngine.updateConfig({ finish: finishId });
    },
    setAccentColor(hex) {
      mats.accentMat.color.set(hex);
      mats.accentMat.emissive.set(hex);
    },
    setRimColor(hex) {
      mats.rimMat.color.set(hex);
    },
    setCaliperColor(hex) {
      mats.caliperMat.color.set(hex);
    },
  };
}

export function initRigMaterials(config = {}) {
  return createCarMaterialPack({
    anisotropy: config.anisotropy ?? 8,
    rimColor: config.rimColor ?? '#c4ced8',
    caliperColor: config.caliperColor ?? config.accentColor ?? '#4ec0ff',
    accentColor: config.accentColor ?? '#4ec0ff',
  });
}
