import * as THREE from 'three';

const LIGHT_MODES = [
  { id: 'warm', label: '暖金星光' },
  { id: 'colorful', label: '缤纷彩灯' },
  { id: 'chase', label: '流光跑马' },
  { id: 'off', label: '灯光已关' },
];

const WARM_PALETTE = [0xffd27d, 0xffe4a8, 0xffbe55, 0xfff0c9];
const COLORFUL_PALETTE = [0xff4d6d, 0xffd166, 0x38d399, 0x4ea8ff, 0xff8c42];

const TIER_ENVELOPE = [
  { radius: 2.05, height: 1.55, y: 1.15 },
  { radius: 1.72, height: 1.4, y: 1.9 },
  { radius: 1.4, height: 1.28, y: 2.6 },
  { radius: 1.1, height: 1.15, y: 3.25 },
  { radius: 0.8, height: 1.0, y: 3.85 },
  { radius: 0.5, height: 0.86, y: 4.4 },
];

function getTreeEnvelopeRadius(y) {
  let maxR = 0.18;
  for (const tier of TIER_ENVELOPE) {
    const bottomY = tier.y - tier.height / 2;
    const topY = tier.y + tier.height / 2;
    if (y >= bottomY && y <= topY) {
      const t = (y - bottomY) / tier.height;
      const coneR = tier.radius * (1 - t);
      if (coneR > maxR) maxR = coneR;
    }
  }
  // Slight clearance outside scalloped foliage ridges
  return maxR * 1.1 + 0.045;
}

/**
 * Create a spiraling fairy-light garland with cord, ~110 bulbs across 16 animation phase buckets,
 * 3 warm tree fill PointLights, and 4 interactive lighting modes.
 */
export function createFairyLights() {
  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'fairy-lights';

  const turns = 5.5;
  const startY = 0.65;
  const endY = 4.65;
  const curveSamples = 140;
  const points = [];

  for (let i = 0; i <= curveSamples; i++) {
    const t = i / curveSamples;
    const angle = t * Math.PI * 2 * turns;
    const baseY = THREE.MathUtils.lerp(startY, endY, t);
    // Subtle catenary drape along the spiral
    const drape = Math.sin(angle * 3.0) * 0.035 * (1 - t * 0.6);
    const y = baseY + drape;
    const r = getTreeEnvelopeRadius(y);

    points.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }

  const curve = new THREE.CatmullRomCurve3(points);

  // Dark metallic-green wire cord
  const cordGeo = new THREE.TubeGeometry(curve, 220, 0.011, 6, false);
  const cordMat = new THREE.MeshStandardMaterial({
    color: 0x16291e,
    roughness: 0.7,
    metalness: 0.25,
  });
  const cordMesh = new THREE.Mesh(cordGeo, cordMat);
  lightsGroup.add(cordMesh);

  // Create 16 phase-bucket materials so bulbs twinkle/chase smoothly without 110 separate materials
  const bucketCount = 16;
  const bulbBuckets = Array.from({ length: bucketCount }, () =>
    new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: 0xffc663,
      emissiveIntensity: 2.1,
      roughness: 0.22,
      metalness: 0.08,
    })
  );

  const bulbCount = 110;
  const bulbGeo = new THREE.SphereGeometry(0.042, 10, 10);
  const bulbs = [];

  for (let i = 0; i < bulbCount; i++) {
    const t = (i + 0.5) / bulbCount;
    const pos = curve.getPointAt(t);
    const bucketIndex = i % bucketCount;
    const bulb = new THREE.Mesh(bulbGeo, bulbBuckets[bucketIndex]);
    bulb.position.copy(pos);
    lightsGroup.add(bulb);
    bulbs.push({ mesh: bulb, bucketIndex, index: i });
  }

  // Soft warm fill lights casting gentle cozy glow onto pine boughs and gifts
  const fillConfigs = [
    { y: 1.35, color: 0xffc56e, intensity: 1.5, distance: 5.5 },
    { y: 2.55, color: 0xffcf80, intensity: 1.35, distance: 4.8 },
    { y: 3.75, color: 0xffda96, intensity: 1.05, distance: 4.0 },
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
        mat.color.setHex(0x3a4654);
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
        light.color.setHex(0xffd2a8);
        light.intensity = baseIntensity * 0.9;
      } else {
        light.color.setHex(0xffcb77);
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
        const twinkle = 0.5 + 0.5 * Math.sin(elapsed * 2.3 + phase * 2.0);
        mat.emissiveIntensity = 1.35 + twinkle * 1.45;
      } else if (mode === 'colorful') {
        const twinkle = 0.5 + 0.5 * Math.sin(elapsed * 2.9 + phase * 3.0);
        mat.emissiveIntensity = 1.45 + twinkle * 1.55;
      } else if (mode === 'chase') {
        // Traveling luminous spiral wave
        const wave = Math.sin(elapsed * 4.2 - phase * 1.5);
        const pulse = Math.pow(Math.max(0, wave), 2.2);
        mat.emissiveIntensity = 0.55 + pulse * 2.75;
      }
    }

    // Subtle breathing on warm fill point lights
    const breathe = 0.92 + 0.08 * Math.sin(elapsed * 2.1);
    fillLights.forEach(({ light, baseIntensity }, idx) => {
      const factor = mode === 'colorful' ? 0.9 : 1.0;
      light.intensity = baseIntensity * factor * (breathe + idx * 0.02);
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
