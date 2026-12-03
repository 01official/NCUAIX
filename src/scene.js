import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const INITIAL_CAMERA_POS = new THREE.Vector3(0, 3.2, 9.5);
const INITIAL_TARGET = new THREE.Vector3(0, 2.3, 0);

/**
 * Create the WebGL scene, camera, renderer, OrbitControls, UnrealBloomPass composer,
 * lighting, starry backdrop, auto-rotate toggle, and screenshot helper.
 */
export function createScene(container) {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071124);
  scene.fog = new THREE.FogExp2(0x071124, 0.03);

  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
  camera.position.copy(INITIAL_CAMERA_POS);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.target.copy(INITIAL_TARGET);
  controls.minDistance = 4.2;
  controls.maxDistance = 16;
  controls.maxPolarAngle = Math.PI * 0.53;
  controls.enablePan = false;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.75;
  controls.update();

  // Post-processing pipeline with high-threshold UnrealBloomPass so only glowing lights bloom
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.65,
    0.55,
    0.86
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  // Ambient sky-to-snow hemisphere fill
  const hemiLight = new THREE.HemisphereLight(0x8bb8ff, 0x162238, 0.7);
  scene.add(hemiLight);

  // Warm key light casting crisp soft shadows across the tree
  const keyLight = new THREE.DirectionalLight(0xfff0d4, 1.75);
  keyLight.position.set(5.5, 9.5, 6.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 28;
  keyLight.shadow.camera.left = -5.5;
  keyLight.shadow.camera.right = 5.5;
  keyLight.shadow.camera.top = 7.5;
  keyLight.shadow.camera.bottom = -2.5;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  // Cool moonlight rim from behind to separate silhouette from night sky
  const rimLight = new THREE.DirectionalLight(0x6fa8ff, 0.9);
  rimLight.position.set(-6, 6, -6.5);
  scene.add(rimLight);

  // Soft golden glow near the tree topper
  const topperGlow = new THREE.PointLight(0xffd27a, 1.45, 9, 1.8);
  topperGlow.position.set(0, 5.25, 0.25);
  scene.add(topperGlow);

  // Distant starry dome for atmosphere
  const stars = createStarDome(600);
  scene.add(stars);

  function onResize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    composer.setSize(w, h);
    bloomPass.setSize(w, h);
  }

  window.addEventListener('resize', onResize);

  function resetView() {
    camera.position.copy(INITIAL_CAMERA_POS);
    controls.target.copy(INITIAL_TARGET);
    controls.update();
  }

  function setAutoRotate(enabled) {
    controls.autoRotate = Boolean(enabled);
  }

  function isAutoRotate() {
    return controls.autoRotate;
  }

  function renderFrame() {
    composer.render();
  }

  function captureScreenshot() {
    composer.render();
    const dataUrl = renderer.domElement.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'christmas-tree-3d.png';
    link.click();
  }

  function dispose() {
    window.removeEventListener('resize', onResize);
    composer.dispose();
    controls.dispose();
    renderer.dispose();
  }

  return {
    scene,
    camera,
    renderer,
    controls,
    resetView,
    setAutoRotate,
    isAutoRotate,
    renderFrame,
    captureScreenshot,
    dispose,
  };
}

function createStarDome(count) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    // Deterministic pseudo-random distribution on upper/mid dome
    const u = ((i * 73.13) % 1 + 1) % 1;
    const v = ((i * 197.37) % 1 + 1) % 1;
    const theta = u * Math.PI * 2;
    const phi = Math.acos(0.15 + v * 0.85);
    const radius = 34 + (i % 11) * 1.4;

    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi) - 1.5;
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const material = new THREE.PointsMaterial({
    color: 0xe6f0ff,
    size: 0.14,
    transparent: true,
    opacity: 0.8,
    sizeAttenuation: true,
    fog: false,
  });

  return new THREE.Points(geometry, material);
}
