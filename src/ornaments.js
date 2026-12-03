import * as THREE from 'three';

/**
 * ============================================================================
 * 挂件配置总表（单一数据源）
 * ----------------------------------------------------------------------------
 * 想要新增或修改挂件，只需要编辑这里！
 * 底部工具栏的按钮和点击树身生成的 3D 模型都会自动从这份配置读取：
 * - id: 唯一标识（用于本地存档，不要与已有项重复）
 * - name: 按钮上显示的中文名称
 * - icon: 按钮上的 Emoji 图标
 * - swatch: 按钮圆点颜色
 * - surfaceOffset: 沿着树表面法线向外偏移的距离（防止挂件陷进树叶里或悬空）
 * - alignToNormal: true 表示挂件朝树表面外侧倾贴，false 表示保持竖直下垂
 * - defaultScale: 默认缩放比例
 * - buildMesh(): 返回一个 THREE.Object3D 作为 3D 挂件模型
 * ============================================================================
 */
export const ORNAMENT_CATALOG = [
  {
    id: 'bauble-red',
    name: '红宝石彩球',
    icon: '🔴',
    swatch: '#e63946',
    surfaceOffset: 0.11,
    alignToNormal: false,
    defaultScale: 1.0,
    buildMesh: () => createBaubleMesh(0xd92638, 0x3b070e),
  },
  {
    id: 'bauble-gold',
    name: '鎏金彩球',
    icon: '🟡',
    swatch: '#f5c451',
    surfaceOffset: 0.11,
    alignToNormal: false,
    defaultScale: 1.0,
    buildMesh: () => createBaubleMesh(0xf6c445, 0x5c3c00, 0.88, 0.18),
  },
  {
    id: 'star-mini',
    name: '发光小星星',
    icon: '⭐',
    swatch: '#ffe066',
    surfaceOffset: 0.055,
    alignToNormal: true,
    defaultScale: 1.0,
    buildMesh: createMiniStarMesh,
  },
  {
    id: 'gift-box',
    name: '圣诞礼盒',
    icon: '🎁',
    swatch: '#4cc9f0',
    surfaceOffset: 0.09,
    alignToNormal: true,
    defaultScale: 1.0,
    buildMesh: createGiftBoxMesh,
  },
  {
    id: 'candy-cane',
    name: '拐杖糖',
    icon: '🍬',
    swatch: '#ff758f',
    surfaceOffset: 0.06,
    alignToNormal: true,
    defaultScale: 1.0,
    buildMesh: createCandyCaneMesh,
  },
  {
    id: 'bell-gold',
    name: '金色铃铛',
    icon: '🔔',
    swatch: '#ffd166',
    surfaceOffset: 0.085,
    alignToNormal: false,
    defaultScale: 1.0,
    buildMesh: createBellMesh,
  },
];

const CATALOG_MAP = new Map(ORNAMENT_CATALOG.map((item) => [item.id, item]));

export function getOrnamentConfig(id) {
  return CATALOG_MAP.get(id) || ORNAMENT_CATALOG[0];
}

export function createOrnamentMesh(id) {
  const config = getOrnamentConfig(id);
  const mesh = config.buildMesh();
  mesh.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return mesh;
}

// ----------------------------------------------------------------------------
// 3D 挂件几何构造器（全部由纯 Three.js 代码生成，无需外部素材文件）
// ----------------------------------------------------------------------------

function createBaubleMesh(colorHex, emissiveHex, metalness = 0.55, roughness = 0.16) {
  const group = new THREE.Group();

  const ballGeo = new THREE.SphereGeometry(0.115, 24, 20);
  const ballMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: emissiveHex,
    emissiveIntensity: 0.22,
    metalness,
    roughness,
  });
  const ball = new THREE.Mesh(ballGeo, ballMat);
  group.add(ball);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6be53,
    metalness: 0.85,
    roughness: 0.25,
  });

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.04, 12), goldMat);
  cap.position.y = 0.118;
  group.add(cap);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 16), goldMat);
  ring.position.y = 0.148;
  group.add(ring);

  return group;
}

function createMiniStarMesh() {
  const shape = new THREE.Shape();
  const points = 5;
  const outerR = 0.125;
  const innerR = 0.055;

  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.center();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffe478,
    emissive: 0xffaa2b,
    emissiveIntensity: 1.55,
    metalness: 0.72,
    roughness: 0.22,
  });

  return new THREE.Mesh(geo, mat);
}

function createGiftBoxMesh() {
  const group = new THREE.Group();

  const boxMat = new THREE.MeshStandardMaterial({
    color: 0x2b7de9,
    roughness: 0.45,
    metalness: 0.12,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xf7b801,
    emissive: 0x452b00,
    emissiveIntensity: 0.2,
    roughness: 0.32,
    metalness: 0.45,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), boxMat);
  group.add(box);

  // Crossed ribbons
  const ribbonX = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.036), ribbonMat);
  const ribbonZ = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.18), ribbonMat);
  group.add(ribbonX, ribbonZ);

  // Top bow loops
  const bowGeo = new THREE.TorusGeometry(0.028, 0.009, 8, 16);
  const leftLoop = new THREE.Mesh(bowGeo, ribbonMat);
  leftLoop.position.set(-0.025, 0.1, 0);
  leftLoop.rotation.set(0.35, 0, Math.PI / 6);

  const rightLoop = new THREE.Mesh(bowGeo, ribbonMat);
  rightLoop.position.set(0.025, 0.1, 0);
  rightLoop.rotation.set(0.35, 0, -Math.PI / 6);

  group.add(leftLoop, rightLoop);
  return group;
}

let cachedCandyTexture = null;
function getCandyTexture() {
  if (cachedCandyTexture) return cachedCandyTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#fff9f2';
  ctx.fillRect(0, 0, 64, 64);

  ctx.fillStyle = '#e0243c';
  for (let i = -64; i < 128; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 12, 0);
    ctx.lineTo(i + 76, 64);
    ctx.lineTo(i + 64, 64);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCandyTexture = tex;
  return tex;
}

function createCandyCaneMesh() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.14, 0),
    new THREE.Vector3(0, 0.04, 0),
    new THREE.Vector3(0.025, 0.115, 0),
    new THREE.Vector3(0.075, 0.125, 0),
    new THREE.Vector3(0.105, 0.075, 0),
  ]);

  const geo = new THREE.TubeGeometry(curve, 24, 0.024, 10, false);
  const mat = new THREE.MeshStandardMaterial({
    map: getCandyTexture(),
    roughness: 0.28,
    metalness: 0.08,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.x = -0.04;
  return mesh;
}

function createBellMesh() {
  const group = new THREE.Group();

  const profile = [
    new THREE.Vector2(0.0, 0.11),
    new THREE.Vector2(0.042, 0.1),
    new THREE.Vector2(0.058, 0.04),
    new THREE.Vector2(0.088, -0.06),
    new THREE.Vector2(0.105, -0.085),
    new THREE.Vector2(0.085, -0.085),
  ];

  const bellGeo = new THREE.LatheGeometry(profile, 22);
  const bellMat = new THREE.MeshStandardMaterial({
    color: 0xf4c542,
    emissive: 0x3f2900,
    emissiveIntensity: 0.18,
    metalness: 0.88,
    roughness: 0.22,
    side: THREE.DoubleSide,
  });
  const bell = new THREE.Mesh(bellGeo, bellMat);
  group.add(bell);

  // Clapper sphere inside the bell
  const clapper = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.85, roughness: 0.3 })
  );
  clapper.position.y = -0.095;
  group.add(clapper);

  // Small red bow at the top of the bell
  const ribbon = new THREE.Mesh(
    new THREE.TorusGeometry(0.025, 0.008, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0xd92638, roughness: 0.45 })
  );
  ribbon.position.y = 0.12;
  group.add(ribbon);

  return group;
}
