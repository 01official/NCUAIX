import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createOrnamentMesh } from './ornaments.js';

const THUMB_SIZE = 128;

/**
 * Render crisp transparent 3D miniature PNG thumbnails directly from each ornament's
 * live Three.js mesh in ORNAMENT_CATALOG using an offscreen studio pass, then dispose
 * the temporary WebGL context immediately so runtime GPU overhead stays zero.
 */
export function renderOrnamentThumbnails(catalog) {
  const thumbnails = new Map();
  let thumbRenderer = null;
  let pmrem = null;
  let roomEnv = null;
  let envRT = null;

  try {
    thumbRenderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    thumbRenderer.setSize(THUMB_SIZE, THUMB_SIZE);
    thumbRenderer.setPixelRatio(1);
    thumbRenderer.setClearColor(0x000000, 0);
    thumbRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    thumbRenderer.toneMappingExposure = 1.22;

    const previewScene = new THREE.Scene();

    pmrem = new THREE.PMREMGenerator(thumbRenderer);
    roomEnv = new RoomEnvironment();
    envRT = pmrem.fromScene(roomEnv, 0.04);
    previewScene.environment = envRT.texture;
    previewScene.environmentIntensity = 0.85;

    const hemi = new THREE.HemisphereLight(0xd2e2ff, 0x3b2d22, 1.1);
    previewScene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4df, 2.2);
    keyLight.position.set(2.4, 3.2, 3.0);
    previewScene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffdca6, 1.3);
    rimLight.position.set(-2.6, 1.4, -2.0);
    previewScene.add(rimLight);

    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 10);
    cam.position.set(0, 0, 1.0);
    cam.lookAt(0, 0, 0);

    // Compute visible frustum height at z = 0 (distance = 1.0)
    const viewHeight = 2 * Math.tan(THREE.MathUtils.degToRad(32 / 2)) * 1.0;
    const targetSpan = viewHeight * 0.76;

    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();

    for (const item of catalog) {
      const pivot = new THREE.Group();
      const mesh = createOrnamentMesh(item.id);

      const [rx, ry, rz] = item.previewRotation || [0.16, 0.35, 0];
      mesh.rotation.set(rx, ry, rz);
      pivot.add(mesh);
      pivot.updateMatrixWorld(true);

      box.setFromObject(pivot);
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const scale = targetSpan / maxDim;
      mesh.position.sub(center);
      pivot.scale.setScalar(scale);

      previewScene.add(pivot);
      thumbRenderer.render(previewScene, cam);

      thumbnails.set(item.id, thumbRenderer.domElement.toDataURL('image/png'));

      previewScene.remove(pivot);
      disposeTempMesh(mesh);
    }
  } catch {
    // Gracefully fall back to color beads if offscreen WebGL context creation fails
  } finally {
    envRT?.dispose();
    roomEnv?.dispose();
    pmrem?.dispose();
    if (thumbRenderer) {
      thumbRenderer.dispose();
      thumbRenderer.forceContextLoss();
    }
  }

  return thumbnails;
}

function disposeTempMesh(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material?.dispose();
      }
    }
  });
}
