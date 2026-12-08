import * as THREE from 'three';

const UP_AXIS = new THREE.Vector3(0, 1, 0);

// Curated 4-tone winter starlight palette (base tint + HDR-boosted core color for UnrealBloomPass)
const METEOR_PALETTE = [
  { hex: 0xffe6a8, coreRgb: [2.4, 2.0, 1.25] }, // Champagne Gold
  { hex: 0xfff3d6, coreRgb: [2.35, 2.15, 1.75] }, // Warm Ivory
  { hex: 0xffd9c4, coreRgb: [2.35, 1.75, 1.45] }, // Pale Rose Gold
  { hex: 0xe6efff, coreRgb: [1.85, 2.05, 2.4] }, // Moonlight Ice-Gold
];

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function hashString(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createStarburstTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  // Soft radial glow
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.18, 'rgba(255, 246, 224, 0.85)');
  grad.addColorStop(0.45, 'rgba(255, 232, 184, 0.28)');
  grad.addColorStop(1, 'rgba(255, 220, 160, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 4 delicate diffraction rays
  for (let r = 0; r < 2; r++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((r * Math.PI) / 2);
    const rayGrad = ctx.createLinearGradient(-cx, 0, cx, 0);
    rayGrad.addColorStop(0, 'rgba(255, 250, 238, 0)');
    rayGrad.addColorStop(0.38, 'rgba(255, 250, 238, 0.36)');
    rayGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)');
    rayGrad.addColorStop(0.62, 'rgba(255, 250, 238, 0.36)');
    rayGrad.addColorStop(1, 'rgba(255, 250, 238, 0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, cx * 0.92, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTailGradientTexture() {
  const width = 32;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Vertical gradient: top (v=1 in Three.js UV) is bright head, bottom (v=0) fades to 0
  const vGrad = ctx.createLinearGradient(0, 0, 0, height);
  vGrad.addColorStop(0.0, 'rgba(255, 252, 240, 0.96)');
  vGrad.addColorStop(0.18, 'rgba(255, 244, 214, 0.72)');
  vGrad.addColorStop(0.52, 'rgba(255, 232, 186, 0.28)');
  vGrad.addColorStop(1.0, 'rgba(255, 224, 170, 0.0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, width, height);

  // Soft horizontal center core modulation
  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, width, 0);
  hGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.15)');
  hGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
  hGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.15)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSparkleTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;

  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.32, 'rgba(255, 242, 208, 0.72)');
  grad.addColorStop(1, 'rgba(255, 224, 168, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Interactive 3D falling Wish Meteor system:
 * - Renders wishes as luminous, slow-gliding meteors framing the Christmas tree
 * - Two-phase lifecycle (radiant glide + soft linger) for comfortable desktop & mobile tapping
 * - Adjustable visibility, shower frequency (density), and glow prominence (intensity)
 * - Screen-space hit detection covering head + tail so clicking opens the Wish Greeting Card
 */
export function createWishMeteorSystem({ camera, domElement, isMobile = false }) {
  const group = new THREE.Group();
  group.name = 'wish-meteors';

  const starburstTex = createStarburstTexture();
  const tailTex = createTailGradientTexture();
  const sparkleTex = createSparkleTexture();

  // Shared core & tapered tail geometries
  const coreGeo = new THREE.OctahedronGeometry(0.15, 0);
  const tailGeo = new THREE.ConeGeometry(0.115, 1.0, 10, 1, true);
  // Wide base to +Y head (0), sharp tip to -Y (-1.0)
  tailGeo.rotateX(Math.PI);
  tailGeo.translate(0, -0.5, 0);

  // Shared stardust particle pool for meteor trails & catch bursts
  const sparkleCount = isMobile ? 85 : 140;
  const sparklePos = new Float32Array(sparkleCount * 3);
  const sparkleCol = new Float32Array(sparkleCount * 3);
  const sparkleLife = new Float32Array(sparkleCount);
  const sparkleMaxLife = new Float32Array(sparkleCount);
  const sparkleVel = Array.from({ length: sparkleCount }, () => new THREE.Vector3());
  const sparkleBaseColors = Array.from({ length: sparkleCount }, () => new THREE.Color(0xffe6a8));

  for (let i = 0; i < sparkleCount; i++) {
    sparklePos[i * 3 + 1] = -999;
    sparkleLife[i] = 0;
    sparkleMaxLife[i] = 1;
  }

  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparklePos, 3));
  sparkleGeo.setAttribute('color', new THREE.BufferAttribute(sparkleCol, 3));

  const sparkleMat = new THREE.PointsMaterial({
    size: isMobile ? 0.34 : 0.28,
    map: sparkleTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    sizeAttenuation: true,
  });

  const sparklePoints = new THREE.Points(sparkleGeo, sparkleMat);
  sparklePoints.frustumCulled = false;
  group.add(sparklePoints);

  let nextSparkleIdx = 0;
  function emitSparkle(pos, vel, colorHex, maxLifeSec, brightness = 1.0) {
    const i = nextSparkleIdx;
    nextSparkleIdx = (nextSparkleIdx + 1) % sparkleCount;

    sparklePos[i * 3] = pos.x;
    sparklePos[i * 3 + 1] = pos.y;
    sparklePos[i * 3 + 2] = pos.z;

    sparkleVel[i].copy(vel);
    sparkleBaseColors[i].setHex(colorHex).multiplyScalar(brightness);
    sparkleMaxLife[i] = maxLifeSec;
    sparkleLife[i] = maxLifeSec;
  }

  function triggerCatchBurst(pos, colorHex) {
    const burstCount = isMobile ? 14 : 18;
    const tempVel = new THREE.Vector3();
    for (let i = 0; i < burstCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.3) * Math.PI;
      const speed = 0.8 + Math.random() * 1.9;
      tempVel.set(
        Math.cos(theta) * Math.cos(phi) * speed,
        Math.sin(phi) * speed + 0.35,
        Math.sin(theta) * Math.cos(phi) * speed
      );
      emitSparkle(pos, tempVel, colorHex, 0.65 + Math.random() * 0.55, 1.45);
    }
  }

  let wishes = [];
  let wishCursor = 0;
  let enabled = true;
  let density = 0.65;
  let intensity = 0.75;
  let spawnCooldown = 1.0;
  let nextMeteorId = 1;
  let hoveredMeteorId = null;

  const activeMeteors = [];
  const queuedSpawns = []; // { delay, wish, isHero }

  const tmpVec = new THREE.Vector3();
  const tmpForward = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpSample = new THREE.Vector3();

  function getMaxActive() {
    return Math.round(2 + density * (isMobile ? 3 : 5));
  }

  function getSpawnInterval() {
    return 7.8 - density * 6.0;
  }

  function nextWishFromPool() {
    if (wishes.length === 0) return null;
    const wish = wishes[wishCursor % wishes.length];
    wishCursor = (wishCursor + 1) % wishes.length;
    return wish;
  }

  function getCameraBasis() {
    camera.getWorldDirection(tmpForward);
    tmpForward.y = 0;
    if (tmpForward.lengthSq() < 0.0001) {
      tmpForward.set(0, 0, -1);
    } else {
      tmpForward.normalize();
    }
    tmpRight.set(-tmpForward.z, 0, tmpForward.x).normalize();
    return { forward: tmpForward, right: tmpRight };
  }

  function spawnMeteor(wish, isHero = false) {
    if (!wish) return null;

    const id = nextMeteorId++;
    const paletteEntry = isHero
      ? METEOR_PALETTE[0]
      : METEOR_PALETTE[hashString(wish.id || wish.text) % METEOR_PALETTE.length];

    const meteorGroup = new THREE.Group();

    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(
        paletteEntry.coreRgb[0],
        paletteEntry.coreRgb[1],
        paletteEntry.coreRgb[2]
      ),
      transparent: true,
      opacity: 1,
      fog: false,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);

    const haloMat = new THREE.SpriteMaterial({
      map: starburstTex,
      color: paletteEntry.hex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const haloSprite = new THREE.Sprite(haloMat);

    const tailMat = new THREE.MeshBasicMaterial({
      map: tailTex,
      color: paletteEntry.hex,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    const tailMesh = new THREE.Mesh(tailGeo, tailMat);

    meteorGroup.add(tailMesh, haloSprite, coreMesh);

    // Frame meteor across the sky around the tree relative to camera
    const { forward, right } = getCameraBasis();
    const depth = isHero ? 8.8 + Math.random() * 1.6 : 7.5 + Math.random() * 5.0;

    // Pick left or right lane cleanly so hero/normal meteors frame the viewport
    const startLateral = isHero
      ? (Math.random() < 0.5 ? -1 : 1) * (4.4 + Math.random() * 1.6)
      : (Math.random() * 2 - 1) * 7.5;
    const sweepSign = startLateral >= 0 ? -1 : 1;

    const startY = isHero ? 10.6 + Math.random() * 1.1 : 9.4 + Math.random() * 2.8;
    const startPos = new THREE.Vector3()
      .copy(forward)
      .multiplyScalar(depth)
      .addScaledVector(right, startLateral);
    startPos.y = startY;

    // Diagonal descent (~32-44 deg) sweeping visibly across screen
    const lateralSpeed = isHero ? 1.55 + Math.random() * 0.25 : 1.15 + Math.random() * 0.65;
    const fallSpeed = isHero ? 1.18 + Math.random() * 0.16 : 0.96 + Math.random() * 0.34;
    const depthDrift = (Math.random() - 0.5) * 0.18;

    const velocity = new THREE.Vector3()
      .copy(right)
      .multiplyScalar(sweepSign * lateralSpeed)
      .addScaledVector(forward, depthDrift);
    velocity.y = -fallSpeed;

    meteorGroup.position.copy(startPos);
    group.add(meteorGroup);

    const glideDuration = isHero ? 6.6 : 5.4 + Math.random() * 1.8;
    const lingerDuration = isHero ? 2.1 : 1.9;

    const record = {
      id,
      wish,
      isHero,
      colorHex: paletteEntry.hex,
      group: meteorGroup,
      coreMesh,
      coreMat,
      haloSprite,
      haloMat,
      tailMesh,
      tailMat,
      velocity,
      elapsed: 0,
      glideDuration,
      lingerDuration,
      trailTimer: 0,
      forcedFade: false,
      fadeAlpha: 1,
      sizeBias: isHero ? 1.24 : 0.92 + Math.random() * 0.18,
    };

    activeMeteors.push(record);
    return record;
  }

  function removeMeteorAt(index) {
    const m = activeMeteors[index];
    if (hoveredMeteorId === m.id) {
      hoveredMeteorId = null;
    }
    group.remove(m.group);
    m.coreMat.dispose();
    m.haloMat.dispose();
    m.tailMat.dispose();
    activeMeteors.splice(index, 1);
  }

  function setWishes(list) {
    const wasEmpty = wishes.length === 0;
    wishes = Array.isArray(list) ? list.filter((w) => w && typeof w.text === 'string' && w.text.trim()) : [];
    if (wishCursor >= wishes.length) {
      wishCursor = 0;
    }

    // As soon as wishes load on startup, launch 2 staggered intro meteors so users see them right away
    if (wasEmpty && wishes.length > 0 && enabled && activeMeteors.length === 0) {
      queuedSpawns.push({ delay: 0.4, wish: nextWishFromPool(), isHero: false });
      if (wishes.length > 1) {
        queuedSpawns.push({ delay: 1.7, wish: nextWishFromPool(), isHero: false });
      }
      spawnCooldown = 2.6;
    }
  }

  function spawnHeroWish(wish) {
    if (!wish || !wish.text) return;
    // Allow hero meteor on explicit wish submission even if regular shower is paused
    spawnMeteor(wish, true);
  }

  function triggerShower(count = 3) {
    if (wishes.length === 0) return false;
    const total = Math.max(1, Math.min(count, 5));
    for (let i = 0; i < total; i++) {
      const wish = nextWishFromPool();
      if (i === 0) {
        spawnMeteor(wish, true);
      } else {
        queuedSpawns.push({ delay: i * 0.55, wish, isHero: i === 1 });
      }
    }
    return true;
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    if (!enabled) {
      queuedSpawns.length = 0;
      activeMeteors.forEach((m) => {
        m.forcedFade = true;
      });
    } else if (wishes.length > 0 && activeMeteors.length === 0) {
      spawnMeteor(nextWishFromPool(), false);
      spawnCooldown = getSpawnInterval();
    }
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  function setDensity(value01) {
    density = clamp01(value01);
    spawnCooldown = Math.min(spawnCooldown, getSpawnInterval());
  }

  function getDensity() {
    return density;
  }

  function setIntensity(value01) {
    intensity = clamp01(value01);
  }

  function getIntensity() {
    return intensity;
  }

  function pickAtClientPos(clientX, clientY, hitRadiusPx) {
    if (activeMeteors.length === 0) return null;
    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    let bestMatch = null;
    let bestDist = hitRadiusPx;

    for (const m of activeMeteors) {
      if (m.forcedFade && m.fadeAlpha < 0.2) continue;

      tmpDir.copy(m.velocity).normalize();
      const tailSpan = 0.7;

      // Test star head + 2 points along the glowing tail for generous forgiving picking
      for (let s = 0; s < 3; s++) {
        tmpSample.copy(m.group.position).addScaledVector(tmpDir, -s * tailSpan);
        tmpSample.project(camera);
        if (tmpSample.z > 1 || tmpSample.z < -1) continue;

        const sx = rect.left + (tmpSample.x * 0.5 + 0.5) * rect.width;
        const sy = rect.top + (-tmpSample.y * 0.5 + 0.5) * rect.height;
        const dist = Math.hypot(clientX - sx, clientY - sy);

        if (dist < bestDist) {
          bestDist = dist;
          bestMatch = {
            wish: m.wish,
            screenX: sx,
            screenY: sy,
            meteor: m,
          };
        }
      }
    }

    return bestMatch;
  }

  function updateHover(clientX, clientY) {
    const match = pickAtClientPos(clientX, clientY, 36);
    hoveredMeteorId = match ? match.meteor.id : null;
    return match ? { wish: match.wish, screenX: match.screenX, screenY: match.screenY } : null;
  }

  function clearHover() {
    hoveredMeteorId = null;
  }

  function handleTap(clientX, clientY, isTouch = false) {
    const radius = isTouch ? 50 : 36;
    const match = pickAtClientPos(clientX, clientY, radius);
    if (!match) return null;

    triggerCatchBurst(match.meteor.group.position, match.meteor.colorHex);
    match.meteor.coreMesh.scale.multiplyScalar(1.45);
    return match.wish;
  }

  function update(dt, elapsed) {
    // Process queued staggered spawns
    for (let i = queuedSpawns.length - 1; i >= 0; i--) {
      queuedSpawns[i].delay -= dt;
      if (queuedSpawns[i].delay <= 0) {
        const item = queuedSpawns.splice(i, 1)[0];
        spawnMeteor(item.wish, item.isHero);
      }
    }

    // Automatic ambient wish meteor spawning
    if (enabled && wishes.length > 0) {
      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        if (activeMeteors.length < getMaxActive()) {
          spawnMeteor(nextWishFromPool(), false);
        }
        spawnCooldown = getSpawnInterval() * (0.8 + Math.random() * 0.4);
      }
    }

    const tailLenMult = 0.65 + intensity * 0.8;
    const scaleMult = 0.72 + intensity * 0.66;
    const opacityMult = 0.55 + intensity * 0.45;

    // Update active falling wish meteors
    for (let i = activeMeteors.length - 1; i >= 0; i--) {
      const m = activeMeteors[i];
      m.elapsed += dt;
      const totalLife = m.glideDuration + m.lingerDuration;

      if (m.forcedFade) {
        m.fadeAlpha -= dt * 2.4;
      }

      if (m.elapsed >= totalLife || m.fadeAlpha <= 0.01) {
        removeMeteorAt(i);
        continue;
      }

      let motionFactor = 1;
      let tailFactor = 1;
      let alpha = 1;

      if (m.elapsed < 0.45) {
        // Smooth fade-in
        alpha = m.elapsed / 0.45;
      } else if (m.elapsed <= m.glideDuration) {
        // Gentle gravitational arc
        const t = (m.elapsed - 0.45) / Math.max(0.01, m.glideDuration - 0.45);
        motionFactor = 1.0 - t * 0.22;
        alpha = 1;
      } else {
        // Phase 2: soft linger & dissolve near lower sky
        const lingerT = (m.elapsed - m.glideDuration) / m.lingerDuration;
        motionFactor = Math.max(0.14, 0.78 * (1 - lingerT * 0.85));
        tailFactor = Math.max(0.05, 1 - lingerT * 1.15);
        alpha = Math.pow(1 - lingerT, 1.35);
      }

      alpha *= m.fadeAlpha;

      // Advance position
      m.group.position.addScaledVector(m.velocity, dt * motionFactor);

      // Gentle core rotation & hover boost
      const isHovered = m.id === hoveredMeteorId;
      const hoverBoost = isHovered ? 1.32 : 1.0;
      const pulse = 1 + Math.sin(elapsed * 4.8 + m.id * 1.7) * 0.1;

      m.coreMesh.rotation.y += dt * 1.6;
      m.coreMesh.rotation.x += dt * 0.9;
      m.coreMesh.scale.setScalar(m.sizeBias * scaleMult * hoverBoost * pulse);

      m.haloSprite.scale.setScalar(1.38 * m.sizeBias * scaleMult * hoverBoost * pulse);

      // Orient tapered cone tail directly along velocity so base stays locked to head
      tmpDir.copy(m.velocity).normalize();
      m.tailMesh.quaternion.setFromUnitVectors(UP_AXIS, tmpDir);
      const tailLength = 3.8 * m.sizeBias * tailLenMult * tailFactor;
      const tailWidth = 1.05 * m.sizeBias * scaleMult;
      m.tailMesh.scale.set(tailWidth, Math.max(0.1, tailLength), tailWidth);

      m.coreMat.opacity = alpha * opacityMult;
      m.haloMat.opacity = alpha * opacityMult * (isHovered ? 1.0 : 0.88);
      m.tailMat.opacity = alpha * opacityMult * tailFactor * 0.82;

      // Emit trailing stardust sparkles
      m.trailTimer += dt;
      const emitInterval = isMobile ? 0.068 : 0.045;
      if (m.trailTimer >= emitInterval && m.elapsed < m.glideDuration + m.lingerDuration * 0.45) {
        m.trailTimer = 0;
        tmpVec
          .copy(m.group.position)
          .addScaledVector(tmpDir, -0.18 - Math.random() * 0.5)
          .add(
            tmpSample.set(
              (Math.random() - 0.5) * 0.16,
              (Math.random() - 0.5) * 0.16,
              (Math.random() - 0.5) * 0.16
            )
          );
        const driftVel = new THREE.Vector3(
          (Math.random() - 0.5) * 0.35,
          -0.22 - Math.random() * 0.28,
          (Math.random() - 0.5) * 0.35
        );
        emitSparkle(
          tmpVec,
          driftVel,
          m.colorHex,
          0.85 + Math.random() * 0.4,
          alpha * (0.7 + intensity * 0.45)
        );
      }
    }

    // Update stardust particle pool
    let sparklesChanged = false;
    for (let i = 0; i < sparkleCount; i++) {
      if (sparkleLife[i] <= 0) continue;
      sparklesChanged = true;
      sparkleLife[i] -= dt;
      if (sparkleLife[i] <= 0) {
        sparklePos[i * 3 + 1] = -999;
        sparkleCol[i * 3] = 0;
        sparkleCol[i * 3 + 1] = 0;
        sparkleCol[i * 3 + 2] = 0;
        continue;
      }

      sparklePos[i * 3] += sparkleVel[i].x * dt;
      sparklePos[i * 3 + 1] += sparkleVel[i].y * dt;
      sparklePos[i * 3 + 2] += sparkleVel[i].z * dt;
      sparkleVel[i].multiplyScalar(0.985);

      const t = Math.max(0, sparkleLife[i] / sparkleMaxLife[i]);
      const glow = Math.pow(t, 1.3);
      sparkleCol[i * 3] = sparkleBaseColors[i].r * glow;
      sparkleCol[i * 3 + 1] = sparkleBaseColors[i].g * glow;
      sparkleCol[i * 3 + 2] = sparkleBaseColors[i].b * glow;
    }

    if (sparklesChanged) {
      sparkleGeo.attributes.position.needsUpdate = true;
      sparkleGeo.attributes.color.needsUpdate = true;
    }
  }

  function dispose() {
    queuedSpawns.length = 0;
    while (activeMeteors.length > 0) {
      removeMeteorAt(activeMeteors.length - 1);
    }
    coreGeo.dispose();
    tailGeo.dispose();
    sparkleGeo.dispose();
    sparkleMat.dispose();
    starburstTex.dispose();
    tailTex.dispose();
    sparkleTex.dispose();
  }

  return {
    group,
    setWishes,
    spawnHeroWish,
    triggerShower,
    setEnabled,
    isEnabled,
    setDensity,
    getDensity,
    setIntensity,
    getIntensity,
    updateHover,
    clearHover,
    handleTap,
    update,
    dispose,
  };
}
