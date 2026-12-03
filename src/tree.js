import * as THREE from 'three';

const TIER_CONFIGS = [
  { radius: 2.05, height: 1.55, y: 1.15, lobes: 11 },
  { radius: 1.72, height: 1.4, y: 1.9, lobes: 10 },
  { radius: 1.4, height: 1.28, y: 2.6, lobes: 9 },
  { radius: 1.1, height: 1.15, y: 3.25, lobes: 8 },
  { radius: 0.8, height: 1.0, y: 3.85, lobes: 7 },
  { radius: 0.5, height: 0.86, y: 4.4, lobes: 6 },
];

/**
 * Build the layered 3D Christmas tree with snowy base, trunk, 6 organic foliage tiers,
 * and a beveled golden star topper.
 */
export function createChristmasTree() {
  const treeGroup = new THREE.Group();
  const foliageMeshes = [];

  // Snowy ground mound (restrained white so high-threshold Bloom keeps snow crisp)
  const snowBaseGeo = new THREE.CylinderGeometry(3.1, 3.45, 0.34, 48);
  const snowBaseMat = new THREE.MeshStandardMaterial({
    color: 0xd8e6f6,
    roughness: 0.9,
    metalness: 0.02,
  });
  const snowBase = new THREE.Mesh(snowBaseGeo, snowBaseMat);
  snowBase.position.y = -0.17;
  snowBase.receiveShadow = true;
  treeGroup.add(snowBase);

  // Subtle decorative snow rim ring
  const rimGeo = new THREE.TorusGeometry(3.1, 0.12, 12, 64);
  const rimMesh = new THREE.Mesh(rimGeo, snowBaseMat);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.y = -0.02;
  rimMesh.receiveShadow = true;
  treeGroup.add(rimMesh);

  // Tapered wooden trunk
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 1.05, 18);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a21,
    roughness: 0.92,
    metalness: 0.04,
  });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.45;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);

  // Shared spruce foliage material using vertex colors for frost dusting
  const foliageMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.04,
  });

  TIER_CONFIGS.forEach((tier, index) => {
    const geo = createOrganicFoliageGeometry(tier, index);
    const mesh = new THREE.Mesh(geo, foliageMat);
    mesh.name = `foliage-tier-${index + 1}`;
    mesh.position.y = tier.y;
    mesh.rotation.y = index * 0.48;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    treeGroup.add(mesh);
    foliageMeshes.push(mesh);
  });

  const topStar = createTopStar();
  topStar.position.set(0, 5.02, 0);
  treeGroup.add(topStar);

  // Decorative wrapped gift boxes resting under the tree (excluded from foliageMeshes)
  const giftsGroup = createUnderTreeGifts();
  treeGroup.add(giftsGroup);

  return {
    treeGroup,
    foliageMeshes,
    topStar,
  };
}

/**
 * Create a high-segment cone geometry with deterministic bough scalloping
 * and frost-dusted vertex colors while keeping the apex and center clean.
 */
function createOrganicFoliageGeometry({ radius, height, lobes }, tierIndex) {
  const radialSegments = 48;
  const heightSegments = 14;
  const geo = new THREE.ConeGeometry(radius, height, radialSegments, heightSegments, false);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const deepSpruce = new THREE.Color(0x0f3d26);
  const midPine = new THREE.Color(0x1b5c38);
  const frostTip = new THREE.Color(0xdbeeff);
  const tempColor = new THREE.Color();

  const halfH = height / 2;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const radialDist = Math.hypot(x, z);
    // Normalize height from bottom (0) to apex (1)
    const heightNorm = THREE.MathUtils.clamp((y + halfH) / height, 0, 1);

    // Keep apex and bottom-cap center untouched so cone closes cleanly
    if (radialDist > 0.001 && heightNorm < 0.96) {
      const angle = Math.atan2(z, x);
      const lowerWeight = 1 - heightNorm;

      // Scalloped bough ridges + subtle secondary organic wave
      const primaryRuffle = Math.sin(angle * lobes + tierIndex * 1.1);
      const secondaryWave = Math.cos(angle * (lobes * 2 - 1) - heightNorm * 4.0);
      const radialScale =
        1 + lowerWeight * (0.11 * primaryRuffle + 0.04 * secondaryWave);

      const newX = x * radialScale;
      const newZ = z * radialScale;
      // Gentle outward branch droop near the lower outer edge
      const droop = lowerWeight * lowerWeight * 0.08 * (0.5 + 0.5 * primaryRuffle);

      pos.setXYZ(i, newX, y - droop, newZ);

      // Rich evergreen gradient + soft frost tips on outer lower boughs
      tempColor.copy(deepSpruce).lerp(midPine, heightNorm * 0.75 + 0.15);
      const frostMask =
        THREE.MathUtils.smoothstep(lowerWeight, 0.35, 0.95) *
        THREE.MathUtils.smoothstep(primaryRuffle, -0.1, 0.85);
      tempColor.lerp(frostTip, frostMask * 0.34);
    } else {
      tempColor.copy(midPine);
    }

    colors[i * 3] = tempColor.r;
    colors[i * 3 + 1] = tempColor.g;
    colors[i * 3 + 2] = tempColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createTopStar() {
  const starShape = new THREE.Shape();
  const points = 5;
  const outerR = 0.34;
  const innerR = 0.15;

  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) starShape.moveTo(px, py);
    else starShape.lineTo(px, py);
  }
  starShape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  extrudeGeo.center();

  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffdf6b,
    emissive: 0xffb703,
    emissiveIntensity: 1.85,
    metalness: 0.78,
    roughness: 0.2,
  });

  const starGroup = new THREE.Group();
  const starMesh = new THREE.Mesh(extrudeGeo, starMat);
  starMesh.castShadow = true;
  starGroup.add(starMesh);

  // Small brass collar connecting star to tree apex
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.06, 0.16, 12),
    new THREE.MeshStandardMaterial({ color: 0xd4a638, metalness: 0.8, roughness: 0.3 })
  );
  collar.position.y = -0.28;
  starGroup.add(collar);

  return starGroup;
}

function createUnderTreeGifts() {
  const group = new THREE.Group();
  group.name = 'under-tree-gifts';

  const specs = [
    { w: 0.62, h: 0.48, d: 0.54, x: 1.15, z: 0.85, rotY: 0.35, wrap: 0xc92a3e, ribbon: 0xf4c44e },
    { w: 0.46, h: 0.56, d: 0.46, x: 1.55, z: 0.22, rotY: -0.45, wrap: 0x1b6b46, ribbon: 0xf7d06b },
    { w: 0.58, h: 0.42, d: 0.5, x: -1.1, z: 1.05, rotY: 0.75, wrap: 0x2559a8, ribbon: 0xe9eef7 },
    { w: 0.4, h: 0.36, d: 0.4, x: -0.62, z: 1.38, rotY: -0.2, wrap: 0xf0e6d2, ribbon: 0xc92a3e },
    { w: 0.55, h: 0.44, d: 0.48, x: -1.35, z: -0.65, rotY: 0.55, wrap: 0x7d1e38, ribbon: 0xf5c451 },
    { w: 0.48, h: 0.5, d: 0.44, x: 0.78, z: -1.25, rotY: -0.65, wrap: 0x1d5f43, ribbon: 0xd93848 },
  ];

  for (const s of specs) {
    const gift = new THREE.Group();

    const wrapMat = new THREE.MeshStandardMaterial({
      color: s.wrap,
      roughness: 0.52,
      metalness: 0.08,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: s.ribbon,
      roughness: 0.28,
      metalness: 0.55,
    });

    const box = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), wrapMat);
    box.castShadow = true;
    box.receiveShadow = true;
    gift.add(box);

    // Crossed metallic ribbons
    const bandA = new THREE.Mesh(
      new THREE.BoxGeometry(s.w + 0.016, s.h + 0.016, Math.min(s.w, s.d) * 0.2),
      ribbonMat
    );
    const bandB = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(s.w, s.d) * 0.2, s.h + 0.016, s.d + 0.016),
      ribbonMat
    );
    bandA.castShadow = true;
    bandB.castShadow = true;
    gift.add(bandA, bandB);

    // Top bow loops
    const bowRadius = Math.min(s.w, s.d) * 0.14;
    const bowGeo = new THREE.TorusGeometry(bowRadius, 0.018, 8, 16);
    const loopL = new THREE.Mesh(bowGeo, ribbonMat);
    loopL.position.set(-bowRadius * 0.75, s.h / 2 + bowRadius * 0.55, 0);
    loopL.rotation.set(0.35, 0, Math.PI / 5);

    const loopR = new THREE.Mesh(bowGeo, ribbonMat);
    loopR.position.set(bowRadius * 0.75, s.h / 2 + bowRadius * 0.55, 0);
    loopR.rotation.set(0.35, 0, -Math.PI / 5);

    gift.add(loopL, loopR);

    gift.position.set(s.x, s.h / 2 - 0.01, s.z);
    gift.rotation.y = s.rotY;
    group.add(gift);
  }

  return group;
}
