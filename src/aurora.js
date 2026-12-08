import * as THREE from 'three';

const AURORA_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;

  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Gentle organic curtain folds billowing slowly across azimuth
    float waveA = sin(uv.x * 9.0 + uTime * 0.22 + uPhase) * 2.4;
    float waveB = cos(uv.x * 16.0 - uTime * 0.16 + uPhase * 1.7) * 1.15;
    float foldAmp = sin(uv.y * 3.14159265);
    vec2 radial = normalize(pos.xz + vec2(0.0001));
    pos.xz += radial * (waveA + waveB) * (0.45 + 0.55 * foldAmp);
    pos.y += sin(uv.x * 6.0 + uTime * 0.14 + uPhase) * 0.8;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const AURORA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uIntensity;
  uniform float uEnabledAlpha;
  uniform float uDarkness;
  uniform vec3 uColorLow;
  uniform vec3 uColorMid;
  uniform vec3 uColorHigh;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      val += amp * noise(p);
      p = p * 2.02 + vec2(11.3, 7.1);
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    // Seamless wrap across horizontal arc with soft tapering ends
    float edgeX = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);

    // Subtle luminous lower curtain bottom edge, fading softly upward into wisps
    float edgeY = smoothstep(0.0, 0.16, vUv.y) * pow(smoothstep(1.0, 0.18, vUv.y), 1.35);

    // Vertically stretched curtain striations drifting slowly over time
    float drift = uTime * 0.055 + uPhase * 0.37;
    float raysA = fbm(vec2(vUv.x * 16.0 + drift, vUv.y * 1.35 - uTime * 0.03));
    float raysB = noise(vec2(vUv.x * 32.0 - drift * 1.4, vUv.y * 2.0 + uTime * 0.025));
    float curtainWave = 0.55 + 0.45 * sin(vUv.x * 11.0 + uTime * 0.18 + raysA * 3.8);

    float shimmer = smoothstep(0.26, 0.84, raysA * 0.72 + raysB * 0.35) * curtainWave;

    // Authentic northern lights vertical palette: emerald/cyan bottom -> sapphire mid -> orchid top
    vec3 col = mix(uColorLow, uColorMid, smoothstep(0.08, 0.48, vUv.y));
    col = mix(col, uColorHigh, smoothstep(0.42, 0.92, vUv.y));

    // Brighten delicate bottom emission ridge slightly
    float bottomRidge = smoothstep(0.02, 0.14, vUv.y) * smoothstep(0.36, 0.10, vUv.y);
    col += uColorLow * bottomRidge * 0.35;

    float skyVisibility = mix(0.45, 1.0, uDarkness);
    float alpha = edgeX * edgeY * shimmer * (0.14 + uIntensity * 0.36) * uEnabledAlpha * skyVisibility;

    gl_FragColor = vec4(col * (0.9 + bottomRidge * 0.3), alpha);
  }
`;

/**
 * Multi-curtain animated GLSL Polar Aurora Borealis arching across the night sky.
 */
export function createAuroraSystem({ isMobile = false } = {}) {
  const auroraGroup = new THREE.Group();
  auroraGroup.name = 'polar-aurora';

  let enabled = true;
  let enabledAlpha = 1;
  let intensity = 0.75;
  let darkness = 0.78;

  const segX = isMobile ? 48 : 72;
  const segY = 12;

  const layerConfigs = [
    {
      radius: 35,
      height: 15,
      yCenter: 17.5,
      thetaStart: -Math.PI * 0.85,
      thetaLength: 2.55,
      phase: 0.4,
      colorLow: new THREE.Color(0x28eb9e),
      colorMid: new THREE.Color(0x3898e6),
      colorHigh: new THREE.Color(0x944de0),
    },
    {
      radius: 40,
      height: 18,
      yCenter: 19.5,
      thetaStart: Math.PI * 0.15,
      thetaLength: 2.85,
      phase: 2.3,
      colorLow: new THREE.Color(0x3ed1dc),
      colorMid: new THREE.Color(0x367ee3),
      colorHigh: new THREE.Color(0x9b54df),
    },
    {
      radius: 45,
      height: 16.5,
      yCenter: 20.5,
      thetaStart: Math.PI * 0.92,
      thetaLength: 2.35,
      phase: 4.5,
      colorLow: new THREE.Color(0x2ae39a),
      colorMid: new THREE.Color(0x3482d8),
      colorHigh: new THREE.Color(0x8844c8),
    },
  ];

  const layers = layerConfigs.map((cfg) => {
    const geo = new THREE.CylinderGeometry(
      cfg.radius,
      cfg.radius * 1.04,
      cfg.height,
      segX,
      segY,
      true,
      cfg.thetaStart,
      cfg.thetaLength
    );

    const mat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VERTEX_SHADER,
      fragmentShader: AURORA_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: cfg.phase },
        uIntensity: { value: intensity },
        uEnabledAlpha: { value: enabledAlpha },
        uDarkness: { value: darkness },
        uColorLow: { value: cfg.colorLow },
        uColorMid: { value: cfg.colorMid },
        uColorHigh: { value: cfg.colorHigh },
      },
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = cfg.yCenter;
    mesh.renderOrder = -2;
    auroraGroup.add(mesh);
    return { geo, mat, mesh };
  });

  function setEnabled(next) {
    enabled = Boolean(next);
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  function setIntensity(value01) {
    intensity = Math.max(0, Math.min(1, Number(value01) || 0));
    layers.forEach(({ mat }) => {
      mat.uniforms.uIntensity.value = intensity;
    });
    return intensity;
  }

  function getIntensity() {
    return intensity;
  }

  function setDarkness(value01) {
    darkness = Math.max(0, Math.min(1, Number(value01) || 0));
    layers.forEach(({ mat }) => {
      mat.uniforms.uDarkness.value = darkness;
    });
    return darkness;
  }

  function update(dt, elapsed) {
    const targetAlpha = enabled ? 1 : 0;
    enabledAlpha += (targetAlpha - enabledAlpha) * Math.min(1, dt * 3.5);
    auroraGroup.visible = enabledAlpha > 0.005;

    for (const { mat } of layers) {
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uEnabledAlpha.value = enabledAlpha;
    }
  }

  function dispose() {
    for (const { geo, mat, mesh } of layers) {
      auroraGroup.remove(mesh);
      geo.dispose();
      mat.dispose();
    }
  }

  return {
    auroraGroup,
    setEnabled,
    isEnabled,
    setIntensity,
    getIntensity,
    setDarkness,
    update,
    dispose,
  };
}
