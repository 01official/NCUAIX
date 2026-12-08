import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createNightSky } from './sky.js';
import { createAuroraSystem } from './aurora.js';

function isCoarseOrNarrowViewport(width = window.innerWidth) {
  return window.matchMedia?.('(pointer: coarse)').matches || width <= 768;
}

function getAdaptivePixelRatio() {
  return Math.min(window.devicePixelRatio || 1, isCoarseOrNarrowViewport() ? 1.5 : 2);
}

function computeInitialTarget(w, h) {
  const aspect = w / Math.max(h, 1);
  // Shift tree slightly higher in portrait so the bottom bead tray stays clear of gifts
  return new THREE.Vector3(0, aspect < 0.85 ? 1.98 : 2.3, 0);
}

function computeInitialCameraPos(w, h) {
  const aspect = w / Math.max(h, 1);
  if (aspect < 0.85) {
    const z = Math.min(13.8, 9.2 * (0.85 / Math.max(aspect, 0.44)));
    return new THREE.Vector3(0, 3.1, z);
  }
  return new THREE.Vector3(0, 3.2, 9.5);
}

/**
 * Create the WebGL scene, camera, renderer, OrbitControls, UnrealBloomPass composer,
 * lighting, starry backdrop, auto-rotate toggle, and screenshot helper.
 */
export function createScene(container) {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071124);
  scene.fog = new THREE.FogExp2(0x071124, 0.022);

  const isMobileViewport = isCoarseOrNarrowViewport(width);

  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 160);
  camera.position.copy(computeInitialCameraPos(width, height));

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(getAdaptivePixelRatio());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.target.copy(computeInitialTarget(width, height));
  controls.minDistance = 4.2;
  controls.maxDistance = width / Math.max(height, 1) < 0.85 ? 20 : 16;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.enablePan = false;
  controls.rotateSpeed = isMobileViewport ? 0.78 : 1.0;
  controls.zoomSpeed = isMobileViewport ? 0.88 : 1.0;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.75;
  controls.update();

  // Restrained filmic bloom (half resolution on mobile for smooth 60 FPS)
  const bloomWidth = isMobileViewport ? Math.max(1, Math.floor(width / 2)) : width;
  const bloomHeight = isMobileViewport ? Math.max(1, Math.floor(height / 2)) : height;
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(bloomWidth, bloomHeight),
    0.38,
    0.42,
    0.9
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  // Ambient sky-to-snow hemisphere fill
  const hemiLight = new THREE.HemisphereLight(0x7ca2d6, 0x151e2e, 0.52);
  scene.add(hemiLight);

  // Warm winter key light casting crisp soft shadows across layered boughs
  const keyLight = new THREE.DirectionalLight(0xf8e8cf, 1.45);
  keyLight.position.set(5.5, 9.5, 6.5);
  keyLight.castShadow = true;
  const shadowSize = isMobileViewport ? 1024 : 2048;
  keyLight.shadow.mapSize.set(shadowSize, shadowSize);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 28;
  keyLight.shadow.camera.left = -5.5;
  keyLight.shadow.camera.right = 5.5;
  keyLight.shadow.camera.top = 7.5;
  keyLight.shadow.camera.bottom = -2.5;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  // Cool moonlight rim from behind to separate silhouette from night sky
  const rimLight = new THREE.DirectionalLight(0x6c93c9, 0.85);
  rimLight.position.set(-6, 6, -6.5);
  scene.add(rimLight);

  // Soft warm glow near the tree topper
  const topperGlow = new THREE.PointLight(0xffcf80, 0.95, 8, 1.8);
  topperGlow.position.set(0, 5.2, 0.22);
  scene.add(topperGlow);

  // Layered location-aware night sky, real constellations, and shooting stars
  const nightSky = createNightSky(renderer.getPixelRatio());
  scene.add(nightSky.skyGroup);

  // Polar Aurora Borealis arching across upper night sky
  const aurora = createAuroraSystem({ isMobile: isMobileViewport });
  scene.add(aurora.auroraGroup);

  function syncEnvironmentToDarkness() {
    const darkness = nightSky.getDarkness();
    const horizon = nightSky.getHorizonColor();
    scene.background.copy(horizon);
    scene.fog.color.copy(horizon);
    hemiLight.intensity = THREE.MathUtils.lerp(0.78, 0.42, darkness);
    aurora.setDarkness(darkness);
  }

  syncEnvironmentToDarkness();

  function onResize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    const mobile = isCoarseOrNarrowViewport(w);
    const nextPixelRatio = getAdaptivePixelRatio();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    controls.maxDistance = w / Math.max(h, 1) < 0.85 ? 20 : 16;
    controls.rotateSpeed = mobile ? 0.78 : 1.0;
    controls.zoomSpeed = mobile ? 0.88 : 1.0;
    renderer.setSize(w, h);
    renderer.setPixelRatio(nextPixelRatio);
    nightSky.setPixelRatio(nextPixelRatio);
    composer.setSize(w, h);
    bloomPass.setSize(
      mobile ? Math.max(1, Math.floor(w / 2)) : w,
      mobile ? Math.max(1, Math.floor(h / 2)) : h
    );
  }

  window.addEventListener('resize', onResize);

  function resetView() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.position.copy(computeInitialCameraPos(w, h));
    controls.target.copy(computeInitialTarget(w, h));
    controls.update();
  }

  function setAutoRotate(enabled) {
    controls.autoRotate = Boolean(enabled);
  }

  function isAutoRotate() {
    return controls.autoRotate;
  }

  function setSkyDarkness(value01) {
    const next = nightSky.setDarkness(value01);
    syncEnvironmentToDarkness();
    return next;
  }

  function getSkyDarkness() {
    return nightSky.getDarkness();
  }

  function setSkyLocation(loc) {
    return nightSky.setLocation(loc);
  }

  function getSkyLocation() {
    return nightSky.getLocation();
  }

  function setConstellationsVisible(visible) {
    return nightSky.setConstellationsVisible(visible);
  }

  function areConstellationsVisible() {
    return nightSky.areConstellationsVisible();
  }

  const wishDirTmp = new THREE.Vector3();
  function triggerWishStar() {
    camera.getWorldDirection(wishDirTmp);
    nightSky.triggerWishStar(wishDirTmp);
  }

  function setAuroraEnabled(enabled) {
    return aurora.setEnabled(enabled);
  }

  function isAuroraEnabled() {
    return aurora.isEnabled();
  }

  function setAuroraIntensity(value01) {
    return aurora.setIntensity(value01);
  }

  function getAuroraIntensity() {
    return aurora.getIntensity();
  }

  function updateScene(dt, elapsed) {
    nightSky.update(dt, elapsed);
    aurora.update(dt, elapsed);
  }

  function renderFrame() {
    composer.render();
  }

  function captureScreenshot() {
    composer.render();
    const canvas = renderer.domElement;

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'christmas-tree-3d.png';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }, 'image/png');
      return;
    }

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'christmas-tree-3d.png';
    link.click();
  }

  function dispose() {
    window.removeEventListener('resize', onResize);
    aurora.dispose();
    nightSky.dispose();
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
    setSkyDarkness,
    getSkyDarkness,
    setSkyLocation,
    getSkyLocation,
    setConstellationsVisible,
    areConstellationsVisible,
    setAuroraEnabled,
    isAuroraEnabled,
    setAuroraIntensity,
    getAuroraIntensity,
    triggerWishStar,
    updateScene,
    renderFrame,
    captureScreenshot,
    dispose,
  };
}
