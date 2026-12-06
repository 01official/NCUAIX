import * as THREE from 'three';

const SNOW_RADIUS = 13;
const SNOW_TOP_Y = 12.5;
const SNOW_MIN_Y = -0.2;

/**
 * Create a soft radial-gradient snowflake texture on an offscreen canvas.
 */
function createSnowflakeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.35, 'rgba(232, 244, 255, 0.85)');
  gradient.addColorStop(0.7, 'rgba(200, 226, 255, 0.25)');
  gradient.addColorStop(1, 'rgba(200, 226, 255, 0)');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Create a falling snow particle system with per-flake velocity and gentle wind sway.
 */
export function createSnowSystem() {
  const isMobile =
    window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 768;
  const snowCount = isMobile ? 850 : 1400;

  const positions = new Float32Array(snowCount * 3);
  const meta = new Float32Array(snowCount * 4); // speedY, swayFreq, swayAmp, phase

  for (let i = 0; i < snowCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * SNOW_RADIUS;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = Math.random() * SNOW_TOP_Y;
    positions[i * 3 + 2] = Math.sin(angle) * radius;

    meta[i * 4] = 0.4 + Math.random() * 0.55; // gentler fall speed
    meta[i * 4 + 1] = 0.6 + Math.random() * 1.1; // sway frequency
    meta[i * 4 + 2] = 0.16 + Math.random() * 0.34; // sway amplitude
    meta[i * 4 + 3] = Math.random() * Math.PI * 2; // phase offset
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const material = new THREE.PointsMaterial({
    color: 0xdbe7f5,
    map: createSnowflakeTexture(),
    size: 0.105,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    blending: THREE.NormalBlending,
    sizeAttenuation: true,
  });

  const snowPoints = new THREE.Points(geometry, material);
  snowPoints.name = 'falling-snow';

  let enabled = true;

  function setEnabled(nextEnabled) {
    enabled = Boolean(nextEnabled);
    snowPoints.visible = enabled;
  }

  function isEnabled() {
    return enabled;
  }

  function update(dt, elapsed) {
    if (!enabled) return;

    const posAttr = geometry.attributes.position;
    const arr = posAttr.array;

    for (let i = 0; i < snowCount; i++) {
      const idx3 = i * 3;
      const idx4 = i * 4;

      const speedY = meta[idx4];
      const freq = meta[idx4 + 1];
      const amp = meta[idx4 + 2];
      const phase = meta[idx4 + 3];

      arr[idx3 + 1] -= speedY * dt;
      arr[idx3] += Math.sin(elapsed * freq + phase) * amp * dt;
      arr[idx3 + 2] += Math.cos(elapsed * freq * 0.8 + phase) * amp * 0.6 * dt;

      if (arr[idx3 + 1] < SNOW_MIN_Y) {
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random()) * SNOW_RADIUS;
        arr[idx3] = Math.cos(angle) * radius;
        arr[idx3 + 1] = SNOW_TOP_Y - Math.random() * 0.6;
        arr[idx3 + 2] = Math.sin(angle) * radius;
      }
    }

    posAttr.needsUpdate = true;
  }

  return {
    snowPoints,
    setEnabled,
    isEnabled,
    update,
  };
}
