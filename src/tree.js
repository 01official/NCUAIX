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

  return {
    treeGroup,
    foliageMeshes,
    topStar,
  };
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
    pos.setY(i, drift + mound - 0.04);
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

function createDistantForest() {
  // Single clean 2-tier silhouette pine geometry
  const lower = new THREE.ConeGeometry(1.0, 2.2, 7);
  lower.translate(0, 1.1, 0);
  const upper = new THREE.ConeGeometry(0.72, 1.85, 7);
  upper.translate(0, 2.15, 0);

  const mergedGeo = mergeBufferGeometries([lower, upper]);
  lower.dispose();
  upper.dispose();

  const count = 46;
  const mat = new THREE.MeshStandardMaterial({
    color: 0x0b1622,
    roughness: 0.96,
    metalness: 0.0,
  });

  const instanced = new THREE.InstancedMesh(mergedGeo, mat, count);
  instanced.name = 'distant-pines';

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const radius = 18 + rand() * 24;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    const hScale = 1.2 + rand() * 2.1;
    const wScale = hScale * (0.72 + rand() * 0.25);

    dummy.position.set(x, -0.1, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();
    instanced.setMatrixAt(i, dummy.matrix);

    const shade = 0.78 + rand() * 0.35;
    color.setRGB(0.045 * shade, 0.095 * shade, 0.135 * shade);
    instanced.setColorAt(i, color);
  }

  instanced.instanceMatrix.needsUpdate = true;
  if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
  return instanced;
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
