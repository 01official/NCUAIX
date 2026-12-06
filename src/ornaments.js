import * as THREE from 'three';

/**
 * ============================================================================
 * 挂件配置总表（单一数据源）
 * ----------------------------------------------------------------------------
 * 想要新增或修改挂件，只需要编辑这里！
 * 底部工具栏的按钮和点击树身生成的 3D 模型都会自动从这份配置读取：
 * - id: 唯一标识（用于本地存档与分享链接，不要与已有项重复）
 * - name: 按钮上显示的中文名称
 * - swatch: 釉色珠点颜色
 * - surfaceOffset: 沿着树表面法线向外偏移的距离（防止挂件陷进树枝里或悬空）
 * - alignToNormal: true 表示挂件朝树表面外侧倾贴，false 表示保持竖直下垂
 * - defaultScale: 默认缩放比例
 * - buildMesh(): 返回一个 THREE.Object3D 作为 3D 挂件模型
 * ============================================================================
 */
export const ORNAMENT_CATALOG = [
  {
    id: 'bauble-red',
    name: '勃艮第红球',
    swatch: '#a62639',
    surfaceOffset: 0.085,
    alignToNormal: false,
    defaultScale: 1.0,
    previewRotation: [0.16, 0.35, 0],
    buildMesh: () => createBaubleMesh(0x9e1b2d, 0x2b050b, 0.32, 0.18),
  },
  {
    id: 'bauble-gold',
    name: '香槟金球',
    swatch: '#d9b36c',
    surfaceOffset: 0.085,
    alignToNormal: false,
    defaultScale: 1.0,
    previewRotation: [0.16, -0.35, 0],
    buildMesh: () => createBaubleMesh(0xd9b36c, 0x3b2a0b, 0.86, 0.24),
  },
  {
    id: 'star-mini',
    name: '黄铜星坠',
    swatch: '#e5c685',
    surfaceOffset: 0.048,
    alignToNormal: true,
    defaultScale: 1.0,
    previewRotation: [0.12, 0.32, 0],
    buildMesh: createMiniStarMesh,
  },
  {
    id: 'gift-box',
    name: '靛蓝礼盒',
    swatch: '#3a5d85',
    surfaceOffset: 0.078,
    alignToNormal: true,
    defaultScale: 1.0,
    previewRotation: [0.34, 0.64, 0.04],
    buildMesh: createGiftBoxMesh,
  },
  {
    id: 'candy-cane',
    name: '手工糖杖',
    swatch: '#c94c5a',
    surfaceOffset: 0.052,
    alignToNormal: true,
    defaultScale: 1.0,
    previewRotation: [0.06, 0.22, -0.22],
    buildMesh: createCandyCaneMesh,
  },
  {
    id: 'bell-gold',
    name: '古铜小铃',
    swatch: '#c89e52',
    surfaceOffset: 0.075,
    alignToNormal: false,
    defaultScale: 1.0,
    previewRotation: [0.14, 0.22, 0.16],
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

function createBaubleMesh(colorHex, emissiveHex, metalness = 0.45, roughness = 0.2) {
  const group = new THREE.Group();

  const ballGeo = new THREE.SphereGeometry(0.105, 24, 20);
  const ballMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: emissiveHex,
    emissiveIntensity: 0.16,
    metalness,
    roughness,
  });
  const ball = new THREE.Mesh(ballGeo, ballMat);
  group.add(ball);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xcfb176,
    metalness: 0.85,
    roughness: 0.28,
  });

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.036, 12), brassMat);
  cap.position.y = 0.108;
  group.add(cap);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0055, 8, 16), brassMat);
  ring.position.y = 0.135;
  group.add(ring);

  return group;
}

function createMiniStarMesh() {
  const shape = new THREE.Shape();
  const points = 5;
  const outerR = 0.115;
  const innerR = 0.045;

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
    depth: 0.034,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.center();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xe8c982,
    emissive: 0xffc46b,
    emissiveIntensity: 0.95,
    metalness: 0.82,
    roughness: 0.24,
  });

  return new THREE.Mesh(geo, mat);
}

function createGiftBoxMesh() {
  const group = new THREE.Group();

  const boxMat = new THREE.MeshStandardMaterial({
    color: 0x284366,
    roughness: 0.62,
    metalness: 0.08,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xdcb973,
    emissive: 0x2b1d05,
    emissiveIntensity: 0.12,
    roughness: 0.34,
    metalness: 0.45,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.155, 0.155), boxMat);
  group.add(box);

  const ribbonX = new THREE.Mesh(new THREE.BoxGeometry(0.164, 0.164, 0.03), ribbonMat);
  const ribbonZ = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.164, 0.164), ribbonMat);
  group.add(ribbonX, ribbonZ);

  const bowGeo = new THREE.TorusGeometry(0.025, 0.0075, 8, 16);
  const leftLoop = new THREE.Mesh(bowGeo, ribbonMat);
  leftLoop.position.set(-0.022, 0.092, 0);
  leftLoop.rotation.set(0.35, 0, Math.PI / 6);

  const rightLoop = new THREE.Mesh(bowGeo, ribbonMat);
  rightLoop.position.set(0.022, 0.092, 0);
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

  ctx.fillStyle = '#f5eee3';
  ctx.fillRect(0, 0, 64, 64);

  ctx.fillStyle = '#9e1b2d';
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
    new THREE.Vector3(0, -0.13, 0),
    new THREE.Vector3(0, 0.035, 0),
    new THREE.Vector3(0.022, 0.105, 0),
    new THREE.Vector3(0.068, 0.112, 0),
    new THREE.Vector3(0.096, 0.068, 0),
  ]);

  const geo = new THREE.TubeGeometry(curve, 24, 0.02, 10, false);
  const mat = new THREE.MeshStandardMaterial({
    map: getCandyTexture(),
    roughness: 0.34,
    metalness: 0.06,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.x = -0.035;
  return mesh;
}

function createBellMesh() {
  const group = new THREE.Group();

  const profile = [
    new THREE.Vector2(0.0, 0.1),
    new THREE.Vector2(0.038, 0.092),
    new THREE.Vector2(0.052, 0.035),
    new THREE.Vector2(0.082, -0.055),
    new THREE.Vector2(0.096, -0.08),
    new THREE.Vector2(0.078, -0.08),
  ];

  const bellGeo = new THREE.LatheGeometry(profile, 22);
  const bellMat = new THREE.MeshStandardMaterial({
    color: 0xcda252,
    emissive: 0x2b1d04,
    emissiveIntensity: 0.14,
    metalness: 0.86,
    roughness: 0.25,
    side: THREE.DoubleSide,
  });
  const bell = new THREE.Mesh(bellGeo, bellMat);
  group.add(bell);

  const clapper = new THREE.Mesh(
    new THREE.SphereGeometry(0.023, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xb5893e, metalness: 0.85, roughness: 0.3 })
  );
  clapper.position.y = -0.088;
  group.add(clapper);

  const ribbon = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.007, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x8a1c2b, roughness: 0.55 })
  );
  ribbon.position.y = 0.11;
  group.add(ribbon);

  return group;
}
