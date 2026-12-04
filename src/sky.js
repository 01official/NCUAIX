import * as THREE from 'three';

const STAR_COUNT = 1800;

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

    // Deep winter midnight gradient: soft indigo horizon to cosmic zenith
    vec3 horizonColor = vec3(0.055, 0.115, 0.225);
    vec3 midColor = vec3(0.028, 0.062, 0.145);
    vec3 zenithColor = vec3(0.012, 0.025, 0.072);

    vec3 col = mix(horizonColor, midColor, smoothstep(0.38, 0.65, h));
    col = mix(col, zenithColor, smoothstep(0.62, 0.96, h));

    // Subtle tilted Milky Way band across the upper dome
    vec3 bandAxis = normalize(vec3(0.45, 0.72, -0.52));
    float bandDist = abs(dot(dir, bandAxis));
    float bandMask = exp(-bandDist * bandDist * 14.0) * smoothstep(0.02, 0.45, dir.y);
    float wave = 0.65 + 0.35 * sin(dir.x * 5.0 + dir.z * 4.0);
    col += vec3(0.045, 0.075, 0.14) * bandMask * wave;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const STAR_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;

  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSparkle;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.62 + 0.38 * sin(uTime * aSpeed + aPhase);
    float shimmer = 0.88 + 0.12 * sin(uTime * aSpeed * 2.3 + aPhase * 1.7);

    vColor = aColor;
    vAlpha = twinkle * shimmer;
    vSparkle = aSparkle;

    float sizePulse = 0.9 + 0.16 * twinkle;
    gl_PointSize = clamp(
      aSize * sizePulse * uPixelRatio * (52.0 / max(-mvPosition.z, 1.0)),
      1.5,
      36.0
    );
  }
`;

const STAR_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    // Crisp luminous core + soft exponential halo
    float core = exp(-d * d * 46.0);
    float halo = exp(-d * 7.5) * 0.55;

    // Delicate 4-point diffraction spikes on hero stars
    float spikeH = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 5.5);
    float spikeV = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 5.5);
    float spikes = (spikeH + spikeV) * 0.55 * vSparkle;

    float intensity = clamp(core + halo + spikes, 0.0, 1.25);
    float alpha = intensity * vAlpha;
    if (alpha < 0.01) discard;

    // Hot white center blending out into star's color tint
    vec3 finalColor = mix(vColor, vec3(1.0), core * 0.72);
    gl_FragColor = vec4(finalColor * (0.78 + 0.35 * vSparkle), alpha);
  }
`;

/**
 * Create a rich layered winter night sky:
 * 1. Smooth zenith-to-horizon midnight sky dome with subtle Milky Way band
 * 2. 1,800 custom-shader twinkling stars with natural color tints, soft halos, and 4-point hero sparkles
 * 3. Occasional graceful shooting star streaking across the upper sky
 */
export function createNightSky(pixelRatio = 1) {
  const skyGroup = new THREE.Group();
  skyGroup.name = 'night-sky';

  // 1. Gradient night sky dome
  const domeGeo = new THREE.SphereGeometry(68, 32, 24);
  const domeMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  skyGroup.add(domeMesh);

  // 2. Multi-scale twinkling starfield
  const { starPoints, starMat } = createTwinklingStarfield(pixelRatio);
  skyGroup.add(starPoints);

  // 3. Occasional shooting star
  const shootingStar = createShootingStar();
  skyGroup.add(shootingStar.line);

  function setPixelRatio(nextPixelRatio) {
    starMat.uniforms.uPixelRatio.value = nextPixelRatio;
  }

  function update(dt, elapsed) {
    starMat.uniforms.uTime.value = elapsed;
    // Ultra-slow celestial drift
    starPoints.rotation.y = elapsed * 0.004;
    shootingStar.update(dt);
  }

  function dispose() {
    domeGeo.dispose();
    domeMat.dispose();
    starPoints.geometry.dispose();
    starMat.dispose();
    shootingStar.dispose();
  }

  return {
    skyGroup,
    setPixelRatio,
    update,
    dispose,
  };
}

function createTwinklingStarfield(pixelRatio) {
  const positions = new Float32Array(STAR_COUNT * 3);
  const sizes = new Float32Array(STAR_COUNT);
  const phases = new Float32Array(STAR_COUNT);
  const speeds = new Float32Array(STAR_COUNT);
  const sparkles = new Float32Array(STAR_COUNT);
  const colors = new Float32Array(STAR_COUNT * 3);

  // Realistic astronomical star tint palette (ice-blue, pure white, champagne, warm amber)
  const palette = [
    new THREE.Color(0xbcdbff),
    new THREE.Color(0xdcebff),
    new THREE.Color(0xf8faff),
    new THREE.Color(0xfff1d6),
    new THREE.Color(0xffdba8),
  ];

  // Deterministic pseudo-random generator for stable star layout
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < STAR_COUNT; i++) {
    const theta = rand() * Math.PI * 2;
    // Concentrate gently toward upper dome while still reaching near horizon
    const cosPhi = -0.06 + Math.pow(rand(), 0.85) * 1.06;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const radius = 44 + rand() * 18;

    positions[i * 3] = radius * sinPhi * Math.cos(theta);
    positions[i * 3 + 1] = radius * cosPhi;
    positions[i * 3 + 2] = radius * sinPhi * Math.sin(theta);

    // Power-law size hierarchy: many faint dust stars, fewer bright hero stars
    const r = rand();
    let size;
    let sparkle = 0.0;
    if (r > 0.965) {
      // Hero sparkling stars with 4-point diffraction spikes
      size = 7.5 + rand() * 5.0;
      sparkle = 0.75 + rand() * 0.25;
    } else if (r > 0.82) {
      // Medium crisp stars
      size = 3.8 + rand() * 2.6;
      sparkle = 0.15 + rand() * 0.2;
    } else {
      // Fine distant star dust
      size = 1.6 + rand() * 1.8;
      sparkle = 0.0;
    }

    sizes[i] = size;
    phases[i] = rand() * Math.PI * 2;
    speeds[i] = 0.8 + rand() * 2.4;
    sparkles[i] = sparkle;

    const c = palette[Math.floor(rand() * palette.length)];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aSparkle', new THREE.BufferAttribute(sparkles, 1));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: STAR_VERTEX_SHADER,
    fragmentShader: STAR_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const starPoints = new THREE.Points(geometry, starMat);
  starPoints.name = 'twinkling-stars';
  return { starPoints, starMat };
}

function createShootingStar() {
  const segments = 14;
  const positions = new Float32Array(segments * 3);
  const colors = new Float32Array(segments * 3);

  for (let i = 0; i < segments; i++) {
    // Bright head (index 0) fading smoothly into transparent tail
    const fade = Math.pow(1 - i / (segments - 1), 1.8);
    colors[i * 3] = 0.92 * fade;
    colors[i * 3 + 1] = 0.96 * fade;
    colors[i * 3 + 2] = 1.0 * fade;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const line = new THREE.Line(geo, mat);
  line.visible = false;
  line.frustumCulled = false;

  let active = false;
  let timer = 0;
  let duration = 1.0;
  let cooldown = 3.5 + Math.random() * 4.0;
  const startPos = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const tailDir = new THREE.Vector3();

  function spawn() {
    const theta = Math.random() * Math.PI * 2;
    const elevation = 0.42 + Math.random() * 0.45;
    const r = 46;

    startPos.set(
      Math.cos(theta) * Math.cos(elevation) * r,
      Math.sin(elevation) * r,
      Math.sin(theta) * Math.cos(elevation) * r
    );

    // Tangential downward diagonal streak across the sky dome
    const tangent = new THREE.Vector3(
      -Math.sin(theta),
      -0.45 - Math.random() * 0.25,
      Math.cos(theta)
    ).normalize();
    if (Math.random() < 0.5) tangent.negate().setY(-Math.abs(tangent.y));

    const speed = 18 + Math.random() * 10;
    velocity.copy(tangent).multiplyScalar(speed);
    tailDir.copy(tangent).negate();

    duration = 0.85 + Math.random() * 0.45;
    timer = 0;
    active = true;
    line.visible = true;
  }

  function update(dt) {
    if (!active) {
      cooldown -= dt;
      if (cooldown <= 0) spawn();
      return;
    }

    timer += dt;
    const progress = timer / duration;
    if (progress >= 1) {
      active = false;
      line.visible = false;
      mat.opacity = 0;
      cooldown = 6.5 + Math.random() * 6.5;
      return;
    }

    const head = startPos.clone().addScaledVector(velocity, timer);
    const tailLen = 3.8 + Math.sin(progress * Math.PI) * 3.2;
    const posAttr = geo.attributes.position;

    for (let i = 0; i < segments; i++) {
      const frac = i / (segments - 1);
      posAttr.setXYZ(
        i,
        head.x + tailDir.x * tailLen * frac,
        head.y + tailDir.y * tailLen * frac,
        head.z + tailDir.z * tailLen * frac
      );
    }
    posAttr.needsUpdate = true;

    // Smooth fade-in and fade-out envelope
    const envelope = Math.sin(progress * Math.PI);
    mat.opacity = envelope * 0.9;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return { line, update, dispose };
}
