import * as THREE from 'three';

const TREE_BASE_Y = 0.65;
const TREE_HEIGHT = 4.18;

/**
 * Compute outer branch envelope radius at height y (used by lights & placement).
 */
export function getTreeOuterRadius(y) {
  const t = THREE.MathUtils.clamp((y - TREE_BASE_Y) / TREE_HEIGHT, 0, 1);
  const attachR = (1 - t) * 0.42 + 0.04;
  const reach = 1.56 * Math.pow(1 - t, 0.84) + 0.16;
  return attachR + reach * 0.92;
}

/**
 * Build the Nordic winter scene elements:
 * - Continuous undulating snowy clearing fading smoothly into mist
 * - Distant silhouetted pine forest encircling the clearing
 * - Recessed wooden trunk + dark inner foliage shadow core
 * - ~430 layered 3D pine boughs (InstancedMesh) with natural droop & frost dusting
 * - Sleek antique champagne-brass 8-point star topper
 * - 6 curated Scandinavian-wrapped gift parcels nestled in snow
 */
export function createChristmasTree() {
  const treeGroup = new THREE.Group();
  const foliageMeshes = [];

  // 1. Continuous snowy clearing terrain (no artificial floating disc)
  const snowTerrain = createSnowTerrain();
  treeGroup.add(snowTerrain);

  // 2. Distant dark pine silhouettes framing the clearing
  const distantForest = createDistantForest();
  treeGroup.add(distantForest);

  // 3. Textured dark bark trunk
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 1.35, 16);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x3b271a,
    roughness: 0.95,
    metalness: 0.02,
  });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.62;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);

  // 4. Inner dark evergreen shadow core so light never leaks hollowly through boughs
  const coreGeo = new THREE.ConeGeometry(1.18, 3.85, 24, 8);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x0a2117,
    roughness: 0.94,
    metalness: 0.02,
  });
  const innerCoreMesh = new THREE.Mesh(coreGeo, coreMat);
  innerCoreMesh.name = 'foliage-inner-core';
  innerCoreMesh.position.y = 2.68;
  innerCoreMesh.castShadow = true;
  innerCoreMesh.receiveShadow = true;
  treeGroup.add(innerCoreMesh);
  foliageMeshes.push(innerCoreMesh);

  // 5. Lush layered 3D pine boughs via InstancedMesh
  const { spruceMesh, frostMesh } = createInstancedBoughs();
  treeGroup.add(spruceMesh, frostMesh);
  foliageMeshes.push(spruceMesh, frostMesh);

  // 6. Sculpted antique champagne-brass star topper
  const topStar = createTopStar();
  topStar.position.set(0, 5.02, 0);
  treeGroup.add(topStar);

  // 7. Curated Scandinavian gift parcels resting naturally in the snow
  const giftsGroup = createUnderTreeGifts();
  treeGroup.add(giftsGroup);

  // 8. Interactive burgundy & gold-foil Christmas storybook on a low lectern
  const storybookProp = createUnderTreeStorybook();
  treeGroup.add(storybookProp.group);

  return {
    treeGroup,
    foliageMeshes,
    topStar,
    storybookProp,
  };
}

function getTerrainHeight(x, z) {
  const dist = Math.hypot(x, z);

  // Keep immediate area around trunk/gifts flat & cozy; gently undulate outward drifts
  const clearingBlend = THREE.MathUtils.smoothstep(dist, 2.6, 12.0);
  const drift =
    (Math.sin(x * 0.14 + z * 0.08) * 0.42 +
      Math.cos(x * 0.07 - z * 0.16) * 0.35 +
      Math.sin(dist * 0.22) * 0.22) *
    clearingBlend;

  // Gentle cozy mound right under the tree trunk
  const mound = Math.exp(-(dist * dist) / 9.5) * 0.09;
  return drift + mound - 0.04;
}

function createSnowTerrain() {
  const size = 140;
  const segments = 84;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, getTerrainHeight(x, z));
  }

  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xc5d2e3,
    roughness: 0.94,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'snow-terrain';
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build a 5-tier scalloped Nordic spruce canopy geometry or matching upper-bough
 * snow-mantle geometry so distant pines show organic layered silhouettes instead of crude cones.
 */
function buildDistantSpruceGeometry(isSnowCap = false) {
  const tiers = [
    { yBot: 0.62, yTop: 1.88, baseR: 1.14, phase: 0.2, skirtDrop: 0.17 },
    { yBot: 1.36, yTop: 2.62, baseR: 0.95, phase: 1.35, skirtDrop: 0.15 },
    { yBot: 2.08, yTop: 3.32, baseR: 0.77, phase: 2.5, skirtDrop: 0.12 },
    { yBot: 2.75, yTop: 3.96, baseR: 0.58, phase: 3.65, skirtDrop: 0.095 },
    { yBot: 3.36, yTop: 4.58, baseR: 0.38, phase: 4.8, skirtDrop: 0.068 },
  ];

  const radialSegs = 18;
  const geos = [];

  for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
    const spec = tiers[tIdx];
    const spanY = spec.yTop - spec.yBot;
    const widthScale = isSnowCap ? 1.02 : 1.0;

    // Snow mantle drapes slightly above & outside the upper 72% of each bough slope
    const profiles = isSnowCap
      ? [
          { rFrac: 0.02, yOff: spanY + 0.045, droopScale: 0 },
          { rFrac: 0.36, yOff: spanY * 0.68 + 0.048, droopScale: 0.22 },
          { rFrac: 0.66, yOff: spanY * 0.38 + 0.042, droopScale: 0.56 },
          { rFrac: 0.84, yOff: spanY * 0.22 + 0.018, droopScale: 0.82 },
          { rFrac: 0.62, yOff: spanY * 0.18, droopScale: 0.5 },
        ]
      : [
          { rFrac: 0.016, yOff: spanY, droopScale: 0 },
          { rFrac: 0.34, yOff: spanY * 0.68, droopScale: 0.16 },
          { rFrac: 0.72, yOff: spanY * 0.32, droopScale: 0.55 },
          { rFrac: 1.0, yOff: 0, droopScale: 1.0 },
          { rFrac: 0.24, yOff: 0.14, droopScale: 0.15 },
        ];

    const positions = [];
    const indices = [];

    for (let rIdx = 0; rIdx < profiles.length; rIdx++) {
      const p = profiles[rIdx];
      for (let aIdx = 0; aIdx <= radialSegs; aIdx++) {
        const aWrap = aIdx % radialSegs;
        const theta = (aWrap / radialSegs) * Math.PI * 2;
        const scallop =
          1 +
          0.22 * Math.cos(5 * theta + spec.phase) +
          0.12 * Math.sin(9 * theta - spec.phase * 1.4);
        const jitter =
          rIdx > 0 && rIdx < profiles.length - 1
            ? 0.036 * Math.sin(aWrap * 3.7 + tIdx * 2.1 + rIdx * 1.3)
            : 0;
        const radius =
          spec.baseR * widthScale * p.rFrac * (rIdx === 0 ? 1 : scallop + jitter);
        const droop =
          spec.skirtDrop *
          p.droopScale *
          (0.6 + 0.4 * (0.5 + 0.5 * Math.cos(5 * theta + spec.phase)));

        positions.push(
          Math.cos(theta) * radius,
          spec.yBot + p.yOff - droop,
          Math.sin(theta) * radius,
        );
      }
    }

    const stride = radialSegs + 1;
    for (let rIdx = 0; rIdx < profiles.length - 1; rIdx++) {
      for (let aIdx = 0; aIdx < radialSegs; aIdx++) {
        const a = rIdx * stride + aIdx;
        const b = a + 1;
        const c = (rIdx + 1) * stride + aIdx;
        const d = c + 1;
        // Outward-facing winding (ccw looking down + outside)
        indices.push(a, b, c, b, d, c);
      }
    }

    const tierGeo = new THREE.BufferGeometry();
    tierGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    tierGeo.setIndex(indices);
    tierGeo.computeVertexNormals();
    geos.push(tierGeo);
  }

  const merged = mergeBufferGeometries(geos);
  for (const g of geos) g.dispose();
  return merged;
}

function createDistantForest() {
  const group = new THREE.Group();
  group.name = 'distant-forest';

  const isMobile =
    window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 768;
  const count = isMobile ? 54 : 74;

  const trunkGeo = new THREE.CylinderGeometry(0.08, 0.16, 1.05, 8);
  trunkGeo.translate(0, 0.525, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x241913,
    roughness: 0.96,
    metalness: 0.0,
  });

  const foliageGeo = buildDistantSpruceGeometry(false);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.93,
    metalness: 0.02,
  });

  const snowCapGeo = buildDistantSpruceGeometry(true);
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.91,
    metalness: 0.03,
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  trunks.name = 'distant-pines-trunks';
  const foliage = new THREE.InstancedMesh(foliageGeo, foliageMat, count);
  foliage.name = 'distant-pines-foliage';
  const snowCaps = new THREE.InstancedMesh(snowCapGeo, snowCapMat, count);
  snowCaps.name = 'distant-pines-snow';

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const groveCenters = [0.24, 1.08, 2.04, 2.9, 3.84, 4.72, 5.56];
  const innerCount = Math.floor(count * 0.56);

  const dummy = new THREE.Object3D();
  const foliageCol = new THREE.Color();
  const snowCol = new THREE.Color();
  const deepPine = new THREE.Color(0x0b1f18);
  const midPine = new THREE.Color(0x163228);
  const mistyPine = new THREE.Color(0x112532);
  const snowShadow = new THREE.Color(0x88a0bd);
  const snowHighlight = new THREE.Color(0xb6cadf);

  for (let i = 0; i < count; i++) {
    let angle;
    let radius;
    let hScale;

    if (i < innerCount) {
      const centerAngle = groveCenters[i % groveCenters.length];
      angle = centerAngle + (rand() - 0.5) * 0.46;
      radius = 14.5 + rand() * 10.0;
      hScale = 0.9 + rand() * 0.85;
    } else {
      const outerIdx = i - innerCount;
      const outerTotal = Math.max(1, count - innerCount);
      angle = (outerIdx / outerTotal) * Math.PI * 2 + (rand() - 0.5) * 0.24;
      radius = 25.5 + rand() * 20.5;
      hScale = 1.45 + rand() * 1.25;
    }

    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const terrainY = getTerrainHeight(x, z);
    const wScale = hScale * (0.86 + rand() * 0.26);

    dummy.position.set(x, terrainY - 0.08, z);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();

    trunks.setMatrixAt(i, dummy.matrix);
    foliage.setMatrixAt(i, dummy.matrix);
    snowCaps.setMatrixAt(i, dummy.matrix);

    const distMix = THREE.MathUtils.clamp((radius - 14.5) / 31.5, 0, 1);
    foliageCol.copy(deepPine).lerp(midPine, rand() * 0.72).lerp(mistyPine, distMix * 0.48);
    foliage.setColorAt(i, foliageCol);

    snowCol.copy(snowHighlight).lerp(snowShadow, distMix * 0.55 + rand() * 0.25);
    snowCaps.setColorAt(i, snowCol);
  }

  trunks.instanceMatrix.needsUpdate = true;
  foliage.instanceMatrix.needsUpdate = true;
  snowCaps.instanceMatrix.needsUpdate = true;
  if (foliage.instanceColor) foliage.instanceColor.needsUpdate = true;
  if (snowCaps.instanceColor) snowCaps.instanceColor.needsUpdate = true;

  group.add(trunks, foliage, snowCaps);
  return group;
}

/**
 * Build a layered multi-frond pine bough geometry with V-ridged needle sprays
 * and subtle downward natural droop along +Z.
 */
function createPineBoughGeometry() {
  const frondSpecs = [
    { yaw: 0, pitch: 0.05, len: 1.0, width: 0.34, droop: 0.12 },
    { yaw: 0.48, pitch: 0.02, len: 0.82, width: 0.28, droop: 0.1 },
    { yaw: -0.48, pitch: 0.02, len: 0.82, width: 0.28, droop: 0.1 },
    { yaw: 0.86, pitch: -0.02, len: 0.58, width: 0.22, droop: 0.08 },
    { yaw: -0.86, pitch: -0.02, len: 0.58, width: 0.22, droop: 0.08 },
    { yaw: 0.14, pitch: 0.2, len: 0.68, width: 0.24, droop: 0.06 },
  ];

  const positions = [];
  const uvs = [];
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();

  function pushTri(a, b, c, uva, uvb, uvc) {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(uva[0], uva[1], uvb[0], uvb[1], uvc[0], uvc[1]);
  }

  for (const f of frondSpecs) {
    tmpEuler.set(-f.pitch, f.yaw, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);

    const segs = 4;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;

      const z0 = t0 * f.len;
      const z1 = t1 * f.len;

      // Natural parabolic bough droop + serrated needle profile
      const y0 = -t0 * t0 * f.droop;
      const y1 = -t1 * t1 * f.droop;

      const serration0 = s % 2 === 0 ? 1.0 : 0.86;
      const serration1 = (s + 1) % 2 === 0 ? 1.0 : 0.86;
      const w0 = f.width * (1 - t0 * 0.72) * (0.45 + 0.55 * Math.sin(t0 * Math.PI * 0.75 + 0.35)) * serration0;
      const w1 = f.width * (1 - t1 * 0.92) * serration1;

      const ridge0 = 0.045 * (1 - t0 * 0.5);
      const ridge1 = 0.045 * (1 - t1 * 0.7);

      const c0 = new THREE.Vector3(0, y0 + ridge0, z0).applyQuaternion(tmpQuat);
      const c1 = new THREE.Vector3(0, y1 + ridge1, z1).applyQuaternion(tmpQuat);
      const l0 = new THREE.Vector3(-w0, y0 - 0.015, z0).applyQuaternion(tmpQuat);
      const l1 = new THREE.Vector3(-w1, y1 - 0.015, z1).applyQuaternion(tmpQuat);
      const r0 = new THREE.Vector3(w0, y0 - 0.015, z0).applyQuaternion(tmpQuat);
      const r1 = new THREE.Vector3(w1, y1 - 0.015, z1).applyQuaternion(tmpQuat);

      // Left facet (upward-facing normal)
      pushTri(c0, l0, l1, [0.5, t0], [0, t0], [0, t1]);
      pushTri(c0, l1, c1, [0.5, t0], [0, t1], [0.5, t1]);

      // Right facet (upward-facing normal)
      pushTri(c0, r1, r0, [0.5, t0], [1, t1], [1, t0]);
      pushTri(c0, c1, r1, [0.5, t0], [0.5, t1], [1, t1]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function createInstancedBoughs() {
  const boughGeo = createPineBoughGeometry();

  const spruceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });

  const frostMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const spruceTransforms = [];
  const frostTransforms = [];

  let seed = 8089;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const isMobile =
    window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 768;

  // Build organic branch whorls from bottom to apex (slightly lighter on mobile GPU)
  const whorls = isMobile ? 15 : 18;
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1);
    const yBase = TREE_BASE_Y + t * TREE_HEIGHT;
    const branchesInWhorl = Math.round(
      THREE.MathUtils.lerp(isMobile ? 26 : 32, isMobile ? 9 : 10, t)
    );
    const attachR = (1 - t) * 0.42 + 0.04;
    const baseReach = 1.56 * Math.pow(1 - t, 0.84) + 0.16;

    for (let b = 0; b < branchesInWhorl; b++) {
      const azimuth =
        (b / branchesInWhorl) * Math.PI * 2 +
        w * 0.57 +
        (rand() - 0.5) * 0.24;

      const y = yBase + (rand() - 0.5) * 0.16;
      const reach = baseReach * (0.86 + rand() * 0.26);
      const widthScale =
        THREE.MathUtils.lerp(1.25, 0.42, t) *
        (0.85 + rand() * 0.3) *
        (isMobile ? 1.12 : 1.0);

      // Lower boughs droop gently; upper boughs near apex tilt slightly upward
      const pitch = THREE.MathUtils.lerp(0.24, -0.32, Math.pow(t, 1.35)) + (rand() - 0.5) * 0.12;
      const roll = (rand() - 0.5) * 0.22;

      const x = Math.sin(azimuth) * attachR;
      const z = Math.cos(azimuth) * attachR;

      const isFrosted = rand() < THREE.MathUtils.lerp(0.18, 0.32, t);
      const item = {
        x,
        y,
        z,
        azimuth,
        pitch,
        roll,
        scaleX: widthScale,
        scaleY: widthScale,
        scaleZ: reach,
        t,
        randVal: rand(),
      };

      if (isFrosted) frostTransforms.push(item);
      else spruceTransforms.push(item);
    }
  }

  const spruceMesh = new THREE.InstancedMesh(boughGeo, spruceMat, spruceTransforms.length);
  spruceMesh.name = 'foliage-spruce-boughs';
  spruceMesh.castShadow = true;
  spruceMesh.receiveShadow = true;

  const frostMesh = new THREE.InstancedMesh(boughGeo, frostMat, frostTransforms.length);
  frostMesh.name = 'foliage-frost-boughs';
  frostMesh.castShadow = true;
  frostMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const deepSpruce = new THREE.Color(0x0d2b1d);
  const midSpruce = new THREE.Color(0x1b4730);
  const sageSpruce = new THREE.Color(0x2a5a42);
  const frostTint = new THREE.Color(0x88a4b8);

  spruceTransforms.forEach((item, idx) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.set(item.pitch, item.azimuth, item.roll, 'YXZ');
    dummy.scale.set(item.scaleX, item.scaleY, item.scaleZ);
    dummy.updateMatrix();
    spruceMesh.setMatrixAt(idx, dummy.matrix);

    color.copy(deepSpruce).lerp(midSpruce, item.t * 0.55 + item.randVal * 0.45);
    spruceMesh.setColorAt(idx, color);
  });

  frostTransforms.forEach((item, idx) => {
    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.set(item.pitch, item.azimuth, item.roll, 'YXZ');
    dummy.scale.set(item.scaleX, item.scaleY, item.scaleZ);
    dummy.updateMatrix();
    frostMesh.setMatrixAt(idx, dummy.matrix);

    color.copy(sageSpruce).lerp(frostTint, 0.35 + item.randVal * 0.35);
    frostMesh.setColorAt(idx, color);
  });

  spruceMesh.instanceMatrix.needsUpdate = true;
  if (spruceMesh.instanceColor) spruceMesh.instanceColor.needsUpdate = true;

  frostMesh.instanceMatrix.needsUpdate = true;
  if (frostMesh.instanceColor) frostMesh.instanceColor.needsUpdate = true;

  return { spruceMesh, frostMesh };
}

function createTopStar() {
  const starShape = new THREE.Shape();
  const points = 8;
  const outerR = 0.32;
  const innerR = 0.085;
  const midOuterR = 0.21;

  for (let i = 0; i < points * 2; i++) {
    let r = innerR;
    if (i % 2 === 0) {
      r = i % 4 === 0 ? outerR : midOuterR;
    }
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) starShape.moveTo(px, py);
    else starShape.lineTo(px, py);
  }
  starShape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  extrudeGeo.center();

  const starMat = new THREE.MeshStandardMaterial({
    color: 0xe6ca8c,
    emissive: 0xffc971,
    emissiveIntensity: 1.05,
    metalness: 0.88,
    roughness: 0.22,
  });

  const starGroup = new THREE.Group();
  const starMesh = new THREE.Mesh(extrudeGeo, starMat);
  starMesh.castShadow = true;
  starGroup.add(starMesh);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.048, 0.18, 12),
    new THREE.MeshStandardMaterial({
      color: 0xc9a863,
      metalness: 0.86,
      roughness: 0.26,
    })
  );
  collar.position.y = -0.25;
  starGroup.add(collar);

  return starGroup;
}

function createUnderTreeGifts() {
  const group = new THREE.Group();
  group.name = 'under-tree-gifts';

  // Curated Nordic kraft/linen/burgundy/forest/navy tones
  const specs = [
    { w: 0.6, h: 0.46, d: 0.52, x: 1.05, z: 0.78, rotY: 0.32, wrap: 0x8a1c2b, ribbon: 0xdfc18b },
    { w: 0.44, h: 0.52, d: 0.44, x: 1.46, z: 0.18, rotY: -0.48, wrap: 0x244035, ribbon: 0xd9be8a },
    { w: 0.56, h: 0.4, d: 0.48, x: -1.02, z: 0.96, rotY: 0.72, wrap: 0x223247, ribbon: 0xddd4c4 },
    { w: 0.38, h: 0.34, d: 0.38, x: -0.54, z: 1.28, rotY: -0.24, wrap: 0xd8cbb8, ribbon: 0x8a1c2b },
    { w: 0.52, h: 0.42, d: 0.46, x: -1.24, z: -0.62, rotY: 0.52, wrap: 0x6b222e, ribbon: 0xdfc18b },
    { w: 0.46, h: 0.48, d: 0.42, x: 0.72, z: -1.16, rotY: -0.62, wrap: 0x9c856b, ribbon: 0x244035 },
  ];

  for (const s of specs) {
    const gift = new THREE.Group();

    const wrapMat = new THREE.MeshStandardMaterial({
      color: s.wrap,
      roughness: 0.72,
      metalness: 0.04,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: s.ribbon,
      roughness: 0.36,
      metalness: 0.42,
    });

    const box = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), wrapMat);
    box.castShadow = true;
    box.receiveShadow = true;
    gift.add(box);

    const ribbonWidth = Math.min(s.w, s.d) * 0.14;
    const bandA = new THREE.Mesh(
      new THREE.BoxGeometry(s.w + 0.012, s.h + 0.012, ribbonWidth),
      ribbonMat
    );
    const bandB = new THREE.Mesh(
      new THREE.BoxGeometry(ribbonWidth, s.h + 0.012, s.d + 0.012),
      ribbonMat
    );
    bandA.castShadow = true;
    bandB.castShadow = true;
    gift.add(bandA, bandB);

    const bowRadius = Math.min(s.w, s.d) * 0.13;
    const bowGeo = new THREE.TorusGeometry(bowRadius, 0.014, 8, 16);
    const loopL = new THREE.Mesh(bowGeo, ribbonMat);
    loopL.position.set(-bowRadius * 0.72, s.h / 2 + bowRadius * 0.5, 0);
    loopL.rotation.set(0.35, 0, Math.PI / 5);

    const loopR = new THREE.Mesh(bowGeo, ribbonMat);
    loopR.position.set(bowRadius * 0.72, s.h / 2 + bowRadius * 0.5, 0);
    loopR.rotation.set(0.35, 0, -Math.PI / 5);

    gift.add(loopL, loopR);

    gift.position.set(s.x, s.h / 2 - 0.01, s.z);
    gift.rotation.y = s.rotY;
    group.add(gift);
  }

  return group;
}

function createUnderTreeStorybook() {
  const group = new THREE.Group();
  group.name = 'under-tree-storybook';

  const propX = 0.28;
  const propZ = 1.36;
  const baseY = getTerrainHeight(propX, propZ);
  group.position.set(propX, baseY, propZ);
  group.rotation.y = -0.18;

  // Low dark-walnut wooden reading stand / cradle
  const standMat = new THREE.MeshStandardMaterial({
    color: 0x3a2518,
    roughness: 0.78,
    metalness: 0.06,
  });
  const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.42), standMat);
  standBase.position.y = 0.035;
  standBase.castShadow = true;
  standBase.receiveShadow = true;
  group.add(standBase);

  const standLip = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.045, 0.032), standMat);
  standLip.position.set(0, 0.085, 0.185);
  standLip.castShadow = true;
  standLip.receiveShadow = true;
  group.add(standLip);

  const backRest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.04), standMat);
  backRest.position.set(0, 0.13, -0.14);
  backRest.rotation.x = -0.34;
  backRest.castShadow = true;
  backRest.receiveShadow = true;
  group.add(backRest);

  // Tilted burgundy cloth & gold-foil hardcover book
  const bookPivot = new THREE.Group();
  bookPivot.position.set(0, 0.155, 0.02);
  bookPivot.rotation.x = -0.34;
  group.add(bookPivot);

  const clothMat = new THREE.MeshStandardMaterial({
    color: 0x6e1b28,
    roughness: 0.62,
    metalness: 0.08,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xdfc18b,
    metalness: 0.78,
    roughness: 0.26,
    emissive: 0xd9a85c,
    emissiveIntensity: 0.22,
  });
  const pageMat = new THREE.MeshStandardMaterial({
    color: 0xf2e8d5,
    roughness: 0.82,
    metalness: 0.04,
  });

  const lowerCover = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.018, 0.38), clothMat);
  lowerCover.position.y = -0.042;
  lowerCover.castShadow = true;
  lowerCover.receiveShadow = true;
  bookPivot.add(lowerCover);

  const pageBlock = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.075, 0.35), pageMat);
  pageBlock.position.set(0.008, 0, 0);
  pageBlock.castShadow = true;
  pageBlock.receiveShadow = true;
  bookPivot.add(pageBlock);

  const upperCover = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.018, 0.38), clothMat);
  upperCover.position.y = 0.042;
  upperCover.castShadow = true;
  upperCover.receiveShadow = true;
  bookPivot.add(upperCover);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.102, 0.386), clothMat);
  spine.position.set(-0.252, 0, 0);
  spine.castShadow = true;
  bookPivot.add(spine);

  // Subtle gold-foil frame bars, star emblem & spine bands
  const trimOffsets = [
    [0.5, 0.005, 0.012, 0, 0.052, 0.162],
    [0.5, 0.005, 0.012, 0, 0.052, -0.162],
    [0.012, 0.005, 0.324, -0.23, 0.052, 0],
    [0.012, 0.005, 0.324, 0.23, 0.052, 0],
  ];
  for (const [bw, bh, bd, bx, by, bz] of trimOffsets) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), goldMat);
    bar.position.set(bx, by, bz);
    bookPivot.add(bar);
  }

  for (const rz of [-0.11, 0, 0.11]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.088, 0.014), goldMat);
    band.position.set(-0.252, 0, rz);
    bookPivot.add(band);
  }

  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.008, 8), goldMat);
  emblem.position.set(0.01, 0.053, 0);
  emblem.rotation.y = Math.PI / 8;
  bookPivot.add(emblem);

  // Draping crimson satin bookmark ribbon
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0x9e2032,
    roughness: 0.48,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.004, 0.14), ribbonMat);
  ribbon.position.set(0.06, 0.01, 0.21);
  ribbon.rotation.x = 0.55;
  ribbon.rotation.y = 0.12;
  bookPivot.add(ribbon);

  // Miniature warm brass reading lantern beside the lectern
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(0.34, 0, 0.06);
  group.add(lanternGroup);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a863,
    metalness: 0.85,
    roughness: 0.28,
  });
  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.028, 12), brassMat);
  lanternBase.position.y = 0.014;
  lanternBase.castShadow = true;
  lanternGroup.add(lanternBase);

  const lanternCoreMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: 0xffcf78,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const lanternCore = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.095, 10), lanternCoreMat);
  lanternCore.position.y = 0.075;
  lanternGroup.add(lanternCore);

  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.055, 8), brassMat);
  lanternCap.position.y = 0.148;
  lanternCap.castShadow = true;
  lanternGroup.add(lanternCap);

  const lanternLight = new THREE.PointLight(0xffcb7d, 0.48, 2.4, 2.0);
  lanternLight.position.set(0, 0.11, 0);
  lanternGroup.add(lanternLight);

  // Generous invisible raycast hit volume covering book & lectern
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.62, 0.74),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.name = 'under-tree-storybook-hit';
  hitMesh.position.set(0.04, 0.24, 0.02);
  group.add(hitMesh);

  let isHighlighted = false;
  const anchorWorld = new THREE.Vector3();
  const anchorLocal = new THREE.Vector3(0.0, 0.42, 0.0);

  function setHighlighted(active) {
    isHighlighted = Boolean(active);
  }

  function update(elapsed) {
    const breath = 0.5 + 0.5 * Math.sin(elapsed * 2.1);
    const targetEmissive = isHighlighted ? 0.65 + breath * 0.14 : 0.22 + breath * 0.08;
    const targetLight = isHighlighted ? 0.78 + breath * 0.14 : 0.48 + breath * 0.08;
    const targetScale = isHighlighted ? 1.055 : 1.0;

    goldMat.emissiveIntensity += (targetEmissive - goldMat.emissiveIntensity) * 0.12;
    lanternLight.intensity += (targetLight - lanternLight.intensity) * 0.12;
    lanternCoreMat.emissiveIntensity = isHighlighted ? 1.65 + breath * 0.2 : 1.25 + breath * 0.2;
    bookPivot.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.12);
  }

  function getScreenAnchor(camera, domElement) {
    if (!camera || !domElement) {
      return { screenX: 0, screenY: 0, visible: false };
    }
    anchorWorld.copy(anchorLocal);
    group.localToWorld(anchorWorld);
    anchorWorld.project(camera);
    const rect = domElement.getBoundingClientRect();
    const visible = anchorWorld.z >= -1 && anchorWorld.z <= 1;
    return {
      screenX: rect.left + (anchorWorld.x * 0.5 + 0.5) * rect.width,
      screenY: rect.top + (-anchorWorld.y * 0.5 + 0.5) * rect.height,
      visible,
    };
  }

  return {
    group,
    hitMesh,
    setHighlighted,
    update,
    getScreenAnchor,
  };
}

function mergeBufferGeometries(geos) {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    positions.set(pos.array, vOffset * 3);
    if (norm) normals.set(norm.array, vOffset * 3);

    if (g.index) {
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i++) {
        indices[iOffset + i] = idx[i] + vOffset;
      }
      iOffset += idx.length;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += pos.count;
    }

    vOffset += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}
