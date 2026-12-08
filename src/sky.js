import * as THREE from 'three';
import {
  CITY_PRESETS,
  REAL_STARS,
  CONSTELLATION_LINES,
  equatorialUnitVector,
  computeCelestialBasis,
} from './starCatalog.js';

const DUST_STAR_COUNT = 1600;

const TWILIGHT_HORIZON = new THREE.Color(0x1c2c47);
const TWILIGHT_MID = new THREE.Color(0x101c33);
const TWILIGHT_ZENITH = new THREE.Color(0x080f20);

const DEEP_HORIZON = new THREE.Color(0x050811);
const DEEP_MID = new THREE.Color(0x02040a);
const DEEP_ZENITH = new THREE.Color(0x010205);

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uHorizonColor;
  uniform vec3 uMidColor;
  uniform vec3 uZenithColor;
  uniform vec3 uGalacticAxis;
  uniform float uDarkness;

  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.38, 0.65, h));
    col = mix(col, uZenithColor, smoothstep(0.62, 0.96, h));

    // Real oriented Milky Way band along the transformed Galactic equator
    vec3 bandAxis = normalize(uGalacticAxis);
    float bandDist = abs(dot(dir, bandAxis));
    float horizonFade = smoothstep(-0.04, 0.35, dir.y);
    float bandMask = exp(-bandDist * bandDist * 13.0) * horizonFade;
    float cloudWave = 0.68 + 0.32 * sin(dir.x * 5.2 + dir.z * 4.3 + dir.y * 3.1);
    float milkyIntensity = mix(0.22, 1.4, uDarkness);
    col += vec3(0.038, 0.068, 0.13) * bandMask * cloudWave * milkyIntensity;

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
  attribute float aDimFactor;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;
  varying float vDimFactor;
  varying float vWorldY;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldY = worldPos.y;

    vec4 mvPosition = viewMatrix * worldPos;
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.64 + 0.36 * sin(uTime * aSpeed + aPhase);
    float shimmer = 0.88 + 0.12 * sin(uTime * aSpeed * 2.2 + aPhase * 1.7);

    vColor = aColor;
    vAlpha = twinkle * shimmer;
    vSparkle = aSparkle;
    vDimFactor = aDimFactor;

    float sizePulse = 0.9 + 0.14 * twinkle;
    gl_PointSize = clamp(
      aSize * sizePulse * uPixelRatio * (52.0 / max(-mvPosition.z, 1.0)),
      1.4,
      38.0
    );
  }
`;

const STAR_FRAGMENT_SHADER = /* glsl */ `
  uniform float uDarkness;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;
  varying float vDimFactor;
  varying float vWorldY;

  void main() {
    float horizonFade = smoothstep(-1.0, 3.5, vWorldY);
    if (horizonFade < 0.01) discard;

    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 46.0);
    float halo = exp(-d * 7.5) * 0.55;

    float spikeH = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 5.5);
    float spikeV = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 5.5);
    float spikes = (spikeH + spikeV) * 0.58 * vSparkle;

    // Bright stars remain crisp in twilight; fainter dust stars emerge as sky gets darker
    float darknessVisibility = mix(mix(0.18, 0.72, 1.0 - vDimFactor), 1.15, uDarkness);

    float intensity = clamp(core + halo + spikes, 0.0, 1.3);
    float alpha = intensity * vAlpha * horizonFade * darknessVisibility;
    if (alpha < 0.01) discard;

    vec3 finalColor = mix(vColor, vec3(1.0), core * 0.72);
    gl_FragColor = vec4(finalColor * (0.8 + 0.38 * vSparkle), alpha);
  }
`;

const CONSTELLATION_VERTEX_SHADER = /* glsl */ `
  varying float vWorldY;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldY = worldPos.y;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CONSTELLATION_FRAGMENT_SHADER = /* glsl */ `
  uniform float uDarkness;
  varying float vWorldY;

  void main() {
    float horizonFade = smoothstep(-0.5, 4.0, vWorldY);
    if (horizonFade < 0.01) discard;
    float alpha = mix(0.15, 0.34, uDarkness) * horizonFade;
    gl_FragColor = vec4(0.58, 0.78, 1.0, alpha);
  }
`;

/**
 * Create the location-aware winter night sky:
 * - Adjustable sky darkness dome + oriented real Milky Way band
 * - Real J2000 catalog bright stars + 1,600 background equatorial stars
 * - Toggleable constellation stick lines + 4 subtle compass markers
 * - Occasional shooting stars
 */
export function createNightSky(pixelRatio = 1) {
  const skyGroup = new THREE.Group();
  skyGroup.name = 'night-sky';

  let darkness = 0.78;
  let currentLocation = { ...CITY_PRESETS[0] };
  let constellationsVisible = true;

  const horizonColor = new THREE.Color();
  const midColor = new THREE.Color();
  const zenithColor = new THREE.Color();

  // 1. Gradient sky dome + oriented Milky Way
  const domeGeo = new THREE.SphereGeometry(68, 32, 24);
  const domeMat = new THREE.ShaderMaterial({
    uniforms: {
      uHorizonColor: { value: horizonColor },
      uMidColor: { value: midColor },
      uZenithColor: { value: zenithColor },
      uGalacticAxis: { value: new THREE.Vector3(0.45, 0.72, -0.52) },
      uDarkness: { value: darkness },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  skyGroup.add(domeMesh);

  // 2. Equatorial celestial sphere group oriented dynamically by observer lat/lon + UTC time
  const celestialGroup = new THREE.Group();
  celestialGroup.name = 'celestial-sphere';
  celestialGroup.matrixAutoUpdate = false;
  skyGroup.add(celestialGroup);

  const { starPoints, starMat } = createEquatorialStarfield(pixelRatio, darkness);
  celestialGroup.add(starPoints);

  const { lineSegments, lineMat } = createConstellationLines(darkness);
  celestialGroup.add(lineSegments);

  // 3. Subtle horizon compass markers around outer snow rim
  const compassGroup = createCompassMarkers();
  skyGroup.add(compassGroup);

  // 4. Occasional shooting star
  const shootingStar = createShootingStar();
  skyGroup.add(shootingStar.line);

  const basisVecX = new THREE.Vector3();
  const basisVecY = new THREE.Vector3();
  const basisVecZ = new THREE.Vector3();
  let lastOrientationSync = -1;

  function syncDarknessColors() {
    horizonColor.copy(TWILIGHT_HORIZON).lerp(DEEP_HORIZON, darkness);
    midColor.copy(TWILIGHT_MID).lerp(DEEP_MID, darkness);
    zenithColor.copy(TWILIGHT_ZENITH).lerp(DEEP_ZENITH, darkness);

    domeMat.uniforms.uDarkness.value = darkness;
    starMat.uniforms.uDarkness.value = darkness;
    lineMat.uniforms.uDarkness.value = darkness;
  }

  function syncCelestialOrientation() {
    const basis = computeCelestialBasis(
      new Date(),
      currentLocation.lat,
      currentLocation.lon
    );
    basisVecX.fromArray(basis.eX);
    basisVecY.fromArray(basis.eY);
    basisVecZ.fromArray(basis.eZ);

    celestialGroup.matrix.makeBasis(basisVecX, basisVecY, basisVecZ);
    celestialGroup.matrixWorldNeedsUpdate = true;

    domeMat.uniforms.uGalacticAxis.value.fromArray(basis.galacticAxis);
  }

  syncDarknessColors();
  syncCelestialOrientation();

  function setDarkness(value01) {
    darkness = THREE.MathUtils.clamp(value01, 0, 1);
    syncDarknessColors();
    return darkness;
  }

  function getDarkness() {
    return darkness;
  }

  function getHorizonColor() {
    return horizonColor.clone();
  }

  function setLocation({ lat, lon, name }) {
    currentLocation = {
      lat: Number(lat),
      lon: Number(lon),
      name: name || '当前位置',
    };
    syncCelestialOrientation();
    return { ...currentLocation };
  }

  function getLocation() {
    return { ...currentLocation };
  }

  function setConstellationsVisible(visible) {
    constellationsVisible = Boolean(visible);
    lineSegments.visible = constellationsVisible;
    compassGroup.visible = constellationsVisible;
    return constellationsVisible;
  }

  function areConstellationsVisible() {
    return constellationsVisible;
  }

  function setPixelRatio(nextPixelRatio) {
    starMat.uniforms.uPixelRatio.value = nextPixelRatio;
  }

  function triggerWishStar(cameraDir) {
    shootingStar.trigger(cameraDir, true);
  }

  function update(dt, elapsed) {
    starMat.uniforms.uTime.value = elapsed;
    shootingStar.update(dt);

    // Sync sidereal rotation once per second for real-time sky drift
    if (elapsed - lastOrientationSync >= 1.0 || lastOrientationSync < 0) {
      lastOrientationSync = elapsed;
      syncCelestialOrientation();
    }
  }

  function dispose() {
    domeGeo.dispose();
    domeMat.dispose();
    starPoints.geometry.dispose();
    starMat.dispose();
    lineSegments.geometry.dispose();
    lineMat.dispose();
    compassGroup.traverse((child) => {
      if (child.isSprite) {
        child.material.map?.dispose();
        child.material.dispose();
      }
    });
    shootingStar.dispose();
  }

  return {
    skyGroup,
    setPixelRatio,
    setDarkness,
    getDarkness,
    getHorizonColor,
    setLocation,
    getLocation,
    setConstellationsVisible,
    areConstellationsVisible,
    triggerWishStar,
    update,
    dispose,
  };
}

function createEquatorialStarfield(pixelRatio, initialDarkness) {
  const totalCount = REAL_STARS.length + DUST_STAR_COUNT;
  const positions = new Float32Array(totalCount * 3);
  const sizes = new Float32Array(totalCount);
  const phases = new Float32Array(totalCount);
  const speeds = new Float32Array(totalCount);
  const sparkles = new Float32Array(totalCount);
  const dimFactors = new Float32Array(totalCount);
  const colors = new Float32Array(totalCount * 3);

  const tmpColor = new THREE.Color();

  // First: real catalog stars placed at exact J2000 equatorial positions (r = 50)
  REAL_STARS.forEach((star, i) => {
    const [ux, uy, uz] = equatorialUnitVector(star.ra, star.dec);
    const radius = 50;
    positions[i * 3] = ux * radius;
    positions[i * 3 + 1] = uy * radius;
    positions[i * 3 + 2] = uz * radius;

    // Brighter magnitude (smaller/negative mag) -> larger size & diffraction spikes
    const brightness = THREE.MathUtils.clamp((4.5 - star.mag) / 5.5, 0.15, 1.0);
    sizes[i] = 4.2 + brightness * 10.0;
    phases[i] = (i * 1.37) % (Math.PI * 2);
    speeds[i] = 0.8 + (i % 7) * 0.24;
    sparkles[i] = star.mag <= 1.65 ? 0.55 + brightness * 0.45 : star.mag <= 2.6 ? 0.22 : 0.0;
    dimFactors[i] = 0.0; // bright catalog stars stay visible

    tmpColor.setHex(star.color);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  });

  // Second: 1,600 background equatorial dust stars distributed uniformly over the whole celestial sphere
  const palette = [
    new THREE.Color(0xbcdbff),
    new THREE.Color(0xdcebff),
    new THREE.Color(0xf8faff),
    new THREE.Color(0xfff1d6),
    new THREE.Color(0xffdba8),
  ];

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let j = 0; j < DUST_STAR_COUNT; j++) {
    const i = REAL_STARS.length + j;
    const theta = rand() * Math.PI * 2;
    const cosPhi = rand() * 2 - 1;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const radius = 54 + rand() * 8;

    positions[i * 3] = radius * sinPhi * Math.cos(theta);
    positions[i * 3 + 1] = radius * sinPhi * Math.sin(theta);
    positions[i * 3 + 2] = radius * cosPhi;

    const r = rand();
    if (r > 0.94) {
      sizes[i] = 4.2 + rand() * 2.2;
      sparkles[i] = 0.16 + rand() * 0.18;
      dimFactors[i] = 0.45;
    } else if (r > 0.72) {
      sizes[i] = 2.6 + rand() * 1.6;
      sparkles[i] = 0.0;
      dimFactors[i] = 0.72;
    } else {
      sizes[i] = 1.5 + rand() * 1.4;
      sparkles[i] = 0.0;
      dimFactors[i] = 0.95;
    }

    phases[i] = rand() * Math.PI * 2;
    speeds[i] = 0.9 + rand() * 2.3;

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
  geometry.setAttribute('aDimFactor', new THREE.BufferAttribute(dimFactors, 1));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uDarkness: { value: initialDarkness },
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
  starPoints.frustumCulled = false;
  return { starPoints, starMat };
}

function createConstellationLines(initialDarkness) {
  const starMap = new Map(REAL_STARS.map((s) => [s.id, s]));
  const vertices = [];
  const radius = 49.8;

  for (const [idA, idB] of CONSTELLATION_LINES) {
    const a = starMap.get(idA);
    const b = starMap.get(idB);
    if (!a || !b) continue;

    const [ax, ay, az] = equatorialUnitVector(a.ra, a.dec);
    const [bx, by, bz] = equatorialUnitVector(b.ra, b.dec);
    vertices.push(
      ax * radius,
      ay * radius,
      az * radius,
      bx * radius,
      by * radius,
      bz * radius
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));

  const lineMat = new THREE.ShaderMaterial({
    uniforms: {
      uDarkness: { value: initialDarkness },
    },
    vertexShader: CONSTELLATION_VERTEX_SHADER,
    fragmentShader: CONSTELLATION_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const lineSegments = new THREE.LineSegments(geometry, lineMat);
  lineSegments.name = 'constellation-lines';
  lineSegments.frustumCulled = false;
  return { lineSegments, lineMat };
}

function createCompassMarkers() {
  const group = new THREE.Group();
  group.name = 'compass-markers';

  const directions = [
    { label: '南 S', x: 0, z: -4.8 },
    { label: '北 N', x: 0, z: 4.8 },
    { label: '东 E', x: -4.8, z: 0 },
    { label: '西 W', x: 4.8, z: 0 },
  ];

  for (const dir of directions) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, 128, 64);
    ctx.font = '500 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(225, 212, 188, 0.56)';
    ctx.fillText(dir.label, 64, 32);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(dir.x, 0.16, dir.z);
    sprite.scale.set(0.72, 0.36, 1);
    group.add(sprite);
  }

  return group;
}

function createShootingStar() {
  const segments = 14;
  const positions = new Float32Array(segments * 3);
  const colors = new Float32Array(segments * 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  function applyTrailColors(isWish) {
    const colorAttr = geo.attributes.color;
    for (let i = 0; i < segments; i++) {
      const fade = Math.pow(1 - i / (segments - 1), 1.7);
      if (isWish) {
        colorAttr.setXYZ(i, 1.0 * fade, 0.89 * fade, 0.64 * fade);
      } else {
        colorAttr.setXYZ(i, 0.92 * fade, 0.96 * fade, 1.0 * fade);
      }
    }
    colorAttr.needsUpdate = true;
  }

  applyTrailColors(false);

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
  let isWishMode = false;
  let timer = 0;
  let duration = 1.0;
  let cooldown = 3.5 + Math.random() * 4.0;
  const startPos = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const tailDir = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);

  function trigger(viewDir, isWish = false) {
    isWishMode = Boolean(isWish);
    applyTrailColors(isWishMode);

    if (isWishMode && viewDir) {
      const forward = new THREE.Vector3(viewDir.x, 0, viewDir.z);
      if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
      forward.normalize();
      const right = new THREE.Vector3(-forward.z, 0, forward.x).normalize();
      const sweepSign = Math.random() < 0.5 ? 1 : -1;

      startPos
        .copy(forward)
        .multiplyScalar(36)
        .addScaledVector(upVec, 24)
        .addScaledVector(right, -sweepSign * 16);

      const dir = new THREE.Vector3()
        .copy(right)
        .multiplyScalar(sweepSign * 0.85)
        .addScaledVector(upVec, -0.42)
        .addScaledVector(forward, 0.08)
        .normalize();

      velocity.copy(dir).multiplyScalar(23);
      tailDir.copy(dir).negate();
      duration = 1.45;
    } else {
      const theta = Math.random() * Math.PI * 2;
      const elevation = 0.42 + Math.random() * 0.45;
      const r = 46;

      startPos.set(
        Math.cos(theta) * Math.cos(elevation) * r,
        Math.sin(elevation) * r,
        Math.sin(theta) * Math.cos(elevation) * r
      );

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
    }

    timer = 0;
    active = true;
    line.visible = true;
  }

  function update(dt) {
    if (!active) {
      cooldown -= dt;
      if (cooldown <= 0) trigger(null, false);
      return;
    }

    timer += dt;
    const progress = timer / duration;
    if (progress >= 1) {
      active = false;
      isWishMode = false;
      line.visible = false;
      mat.opacity = 0;
      cooldown = 6.5 + Math.random() * 6.5;
      return;
    }

    const head = startPos.clone().addScaledVector(velocity, timer);
    const baseTail = isWishMode ? 5.4 : 3.8;
    const tailLen = baseTail + Math.sin(progress * Math.PI) * 3.2;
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

    const envelope = Math.sin(progress * Math.PI);
    mat.opacity = envelope * (isWishMode ? 0.98 : 0.9);
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return { line, trigger, update, dispose };
}
