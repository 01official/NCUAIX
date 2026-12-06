import * as THREE from 'three';
import { getTreeOuterRadius } from './tree.js';

const LIGHT_MODES = [
  { id: 'warm', label: '暖金灯串' },
  { id: 'colorful', label: '琉璃彩灯' },
  { id: 'chase', label: '流光追逐' },
  { id: 'off', label: '熄灭灯串' },
];

// Curated 2700K incandescent tungsten filament tones
const WARM_PALETTE = [0xffcf87, 0xffe4b5, 0xffbe68, 0xfff0cf];
// Muted European stained-glass jewel tones (no harsh primaries)
const COLORFUL_PALETTE = [0xc9424b, 0xdeb464, 0x3f8f6b, 0x5282b8, 0xd47d4e];

/**
 * Create a delicate spiral micro-LED garland (~160 jewel-sized bulbs on a thin dark wire)
 * plus subtle warm interior/ground-bounce point lights.
 */
export function createFairyLights() {
  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'fairy-lights';

  const turns = 6.0;
  const startY = 0.72;
  const endY = 4.74;
  const curveSamples = 170;
  const points = [];

  for (let i = 0; i <= curveSamples; i++) {
    const t = i / curveSamples;
    const angle = t * Math.PI * 2 * turns;
    const baseY = THREE.MathUtils.lerp(startY, endY, t);
    const drape = Math.sin(angle * 3.0) * 0.032 * (1 - t * 0.55);
    const y = baseY + drape;
    const r = getTreeOuterRadius(y) + 0.02;

    points.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }

  const curve = new THREE.CatmullRomCurve3(points);

  // Hair-thin dark copper/pine cord
  const cordGeo = new THREE.TubeGeometry(curve, 240, 0.0055, 6, false);
  const cordMat = new THREE.MeshStandardMaterial({
    color: 0x1a221c,
    roughness: 0.75,
    metalness: 0.25,
  });
  const cordMesh = new THREE.Mesh(cordGeo, cordMat);
  lightsGroup.add(cordMesh);

  // 16 phase-bucket materials for smooth, varied twinkling
  const bucketCount = 16;
  const bulbBuckets = Array.from({ length: bucketCount }, () =>
    new THREE.MeshStandardMaterial({
      color: 0xfff2d6,
      emissive: 0xffcf86,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.05,
    })
  );

  // Delicate jewel-sized micro-LED bulbs
  const bulbCount = 160;
  const bulbGeo = new THREE.SphereGeometry(0.023, 8, 8);

  for (let i = 0; i < bulbCount; i++) {
    const t = (i + 0.5) / bulbCount;
    const pos = curve.getPointAt(t);
    const bucketIndex = i % bucketCount;
    const bulb = new THREE.Mesh(bulbGeo, bulbBuckets[bucketIndex]);
    bulb.position.copy(pos);
    lightsGroup.add(bulb);
  }

  // Soft warm core & ground-bounce lights so the tree illuminates the snow below
  const fillConfigs = [
    { y: 0.95, color: 0xffbd6b, intensity: 1.45, distance: 6.2 },
    { y: 2.25, color: 0xffcc80, intensity: 1.15, distance: 4.8 },
    { y: 3.65, color: 0xffd796, intensity: 0.9, distance: 3.8 },
  ];
  const fillLights = fillConfigs.map((cfg) => {
    const pl = new THREE.PointLight(cfg.color, cfg.intensity, cfg.distance, 1.8);
    pl.position.set(0, cfg.y, 0);
    lightsGroup.add(pl);
    return { light: pl, baseIntensity: cfg.intensity };
  });

  let currentModeIndex = 0;

  function getModeObj() {
    return LIGHT_MODES[currentModeIndex];
  }

  function applyStaticPalette() {
    const mode = getModeObj().id;
    for (let b = 0; b < bucketCount; b++) {
      const mat = bulbBuckets[b];
      if (mode === 'off') {
        mat.color.setHex(0x3a424d);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      } else if (mode === 'colorful') {
        const hex = COLORFUL_PALETTE[b % COLORFUL_PALETTE.length];
        mat.color.setHex(hex);
        mat.emissive.setHex(hex);
      } else {
        const hex = WARM_PALETTE[b % WARM_PALETTE.length];
        mat.color.setHex(hex);
        mat.emissive.setHex(hex);
      }
    }

    fillLights.forEach(({ light, baseIntensity }) => {
      if (mode === 'off') {
        light.intensity = 0;
      } else if (mode === 'colorful') {
        light.color.setHex(0xffcfa6);
        light.intensity = baseIntensity * 0.85;
      } else {
        light.color.setHex(0xffc97a);
        light.intensity = baseIntensity;
      }
    });
  }

  applyStaticPalette();

  function setMode(modeId) {
    const idx = LIGHT_MODES.findIndex((m) => m.id === modeId);
    if (idx !== -1) {
      currentModeIndex = idx;
      applyStaticPalette();
    }
    return getModeObj();
  }

  function cycleMode() {
    currentModeIndex = (currentModeIndex + 1) % LIGHT_MODES.length;
    applyStaticPalette();
    return getModeObj();
  }

  function getMode() {
    return getModeObj().id;
  }

  function getModeLabel() {
    return getModeObj().label;
  }

  function update(elapsed) {
    const mode = getModeObj().id;
    if (mode === 'off') return;

    for (let b = 0; b < bucketCount; b++) {
      const mat = bulbBuckets[b];
      const phase = (b / bucketCount) * Math.PI * 2;

      if (mode === 'warm') {
        const twinkle = 0.5 + 0.5 * Math.sin(elapsed * 2.1 + phase * 2.0);
        mat.emissiveIntensity = 1.05 + twinkle * 0.95;
      } else if (mode === 'colorful') {
        const twinkle = 0.5 + 0.5 * Math.sin(elapsed * 2.6 + phase * 3.0);
        mat.emissiveIntensity = 1.1 + twinkle * 1.0;
      } else if (mode === 'chase') {
        const wave = Math.sin(elapsed * 4.0 - phase * 1.5);
        const pulse = Math.pow(Math.max(0, wave), 2.2);
        mat.emissiveIntensity = 0.45 + pulse * 1.85;
      }
    }

    const breathe = 0.93 + 0.07 * Math.sin(elapsed * 1.9);
    fillLights.forEach(({ light, baseIntensity }, idx) => {
      const factor = mode === 'colorful' ? 0.85 : 1.0;
      light.intensity = baseIntensity * factor * (breathe + idx * 0.015);
    });
  }

  return {
    lightsGroup,
    setMode,
    cycleMode,
    getMode,
    getModeLabel,
    update,
  };
}
