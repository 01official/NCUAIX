import * as THREE from 'three';

const UP_AXIS = new THREE.Vector3(0, 1, 0);

// Warm incandescent white-gold, honey-amber, and cool silver-white shower palette
const METEOR_TIERS = [
  {
    coreRgb: [2.45, 2.15, 1.55],
    innerHex: 0xfff8e6,
    outerHex: 0xffa63a,
    emberHex: 0xffc46b,
  },
  {
    coreRgb: [2.35, 1.98, 1.35],
    innerHex: 0xfff2d2,
    outerHex: 0xff922e,
    emberHex: 0xffb154,
  },
  {
    coreRgb: [2.2, 1.85, 1.3],
    innerHex: 0xffeacc,
    outerHex: 0xffb347,
    emberHex: 0xffcf7d,
  },
  {
    coreRgb: [2.25, 2.3, 2.45],
    innerHex: 0xffffff,
    outerHex: 0xdde7fb,
    emberHex: 0xf7e3be,
  },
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

function createPinpointGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;

  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.1, 'rgba(255, 245, 214, 0.85)');
  grad.addColorStop(0.24, 'rgba(255, 182, 74, 0.38)');
  grad.addColorStop(0.48, 'rgba(255, 136, 40, 0.06)');
  grad.addColorStop(1, 'rgba(255, 120, 30, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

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

  // Bright hot head tapering into a fine golden needle tail
  const vGrad = ctx.createLinearGradient(0, 0, 0, height);
  vGrad.addColorStop(0.0, 'rgba(255, 253, 244, 1.0)');
  vGrad.addColorStop(0.15, 'rgba(255, 224, 148, 0.86)');
  vGrad.addColorStop(0.45, 'rgba(255, 168, 66, 0.44)');
  vGrad.addColorStop(0.78, 'rgba(255, 132, 38, 0.12)');
  vGrad.addColorStop(1.0, 'rgba(255, 118, 30, 0.0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, width, 0);
  hGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.08)');
  hGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
  hGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.08)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEmberTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;

  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 212, 128, 0.88)');
  grad.addColorStop(0.65, 'rgba(255, 152, 58, 0.25)');
  grad.addColorStop(1, 'rgba(255, 130, 35, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Interactive 3D Golden Ember Meteor Shower system:
 * - Unified parallel upper-right to lower-left radiant across the winter sky
 * - Razor-sharp white-hot core + golden needle tail shedding dense glowing ember wake
 * - Generous head + streak screen-space picking to catch wishes and open postcards
 */
export function createWishMeteorSystem({ camera, domElement, isMobile = false }) {
  const group = new THREE.Group();
  group.name = 'wish-meteors';

  const glowTex = createPinpointGlowTexture();
  const tailTex = createTailGradientTexture();
  const emberTex = createEmberTexture();

  // Fine pinpoint core + slender tapered needle cones (inner white-hot + outer amber halo)
  const headGeo = new THREE.SphereGeometry(0.022, 8, 8);
  const innerTailGeo = new THREE.ConeGeometry(0.013, 1.0, 6, 1, true);
  innerTailGeo.rotateX(Math.PI);
  innerTailGeo.translate(0, -0.5, 0);

  const outerTailGeo = new THREE.ConeGeometry(0.032, 1.0, 6, 1, true);
  outerTailGeo.rotateX(Math.PI);
  outerTailGeo.translate(0, -0.5, 0);

  // Fine sparkling golden ember particle pool for wakes and catch bursts
  const sparkleCount = isMobile ? 220 : 420;
  const sparklePos = new Float32Array(sparkleCount * 3);
  const sparkleCol = new Float32Array(sparkleCount * 3);
  const sparkleLife = new Float32Array(sparkleCount);
  const sparkleMaxLife = new Float32Array(sparkleCount);
  const sparkleVel = Array.from({ length: sparkleCount }, () => new THREE.Vector3());
  const sparkleBaseColors = Array.from({ length: sparkleCount }, () => new THREE.Color(0xffc46b));

  for (let i = 0; i < sparkleCount; i++) {
    sparklePos[i * 3 + 1] = -999;
    sparkleLife[i] = 0;
    sparkleMaxLife[i] = 1;
  }

  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparklePos, 3));
  sparkleGeo.setAttribute('color', new THREE.BufferAttribute(sparkleCol, 3));

  const sparkleMat = new THREE.PointsMaterial({
    size: isMobile ? 0.13 : 0.105,
    map: emberTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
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
    const burstCount = isMobile ? 16 : 22;
    const tempVel = new THREE.Vector3();
    for (let i = 0; i < burstCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.3) * Math.PI;
      const speed = 0.8 + Math.random() * 2.1;
      tempVel.set(
        Math.cos(theta) * Math.cos(phi) * speed,
        Math.sin(phi) * speed + 0.35,
        Math.sin(theta) * Math.cos(phi) * speed
      );
      emitSparkle(pos, tempVel, colorHex, 0.7 + Math.random() * 0.55, 1.7);
    }
  }

  let wishes = [];
  let wishCursor = 0;
  let enabled = true;
  let density = 0.65;
  let intensity = 0.75;
  let spawnCooldown = 0.45;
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
    return Math.round(7 + density * (isMobile ? 7 : 13));
  }

  function getSpawnInterval() {
    return 2.3 - density * 1.85;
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
    const id = nextMeteorId++;
    const hasWish = Boolean(wish && wish.text);
    const isMainCascade = isHero || Math.random() < 0.65;
    const tierIndex = isHero
      ? 0
      : isMainCascade
        ? hasWish
          ? hashString(wish.id || wish.text) % 3
          : id % 3
        : Math.random() < 0.6
          ? 3
          : 2;
    const tier = METEOR_TIERS[tierIndex];

    const meteorGroup = new THREE.Group();

    const headMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(tier.coreRgb[0], tier.coreRgb[1], tier.coreRgb[2]),
      transparent: true,
      opacity: 1,
      fog: false,
    });
    const headMesh = new THREE.Mesh(headGeo, headMat);

    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: tier.emberHex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const haloSprite = new THREE.Sprite(haloMat);

    const innerTailMat = new THREE.MeshBasicMaterial({
      map: tailTex,
      color: tier.innerHex,
      transparent: true,
      opacity: isMainCascade ? 0.95 : 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    const innerTailMesh = new THREE.Mesh(innerTailGeo, innerTailMat);

    const outerTailMat = new THREE.MeshBasicMaterial({
      map: tailTex,
      color: tier.outerHex,
      transparent: true,
      opacity: isMainCascade ? 0.78 : 0.45,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    const outerTailMesh = new THREE.Mesh(outerTailGeo, outerTailMat);

    meteorGroup.add(outerTailMesh, innerTailMesh, haloSprite, headMesh);

    // Reference composition: dense golden firefall stream + delicate silver-white upper sky streaks
    const { forward, right } = getCameraBasis();
    const depth = isHero
      ? 8.5 + Math.random() * 1.8
      : isMainCascade
        ? 8.0 + Math.random() * 5.5
        : 10.5 + Math.random() * 6.0;
    const startLateral = isHero
      ? 3.8 + Math.random() * 2.5
      : isMainCascade
        ? 2.0 + Math.random() * 7.5
        : -5.5 + Math.random() * 18.0;
    const startY = isHero
      ? 11.5 + Math.random() * 1.4
      : isMainCascade
        ? 10.5 + Math.random() * 4.5
        : 11.5 + Math.random() * 4.5;

    const startPos = new THREE.Vector3()
      .copy(forward)
      .multiplyScalar(depth)
      .addScaledVector(right, startLateral);
    startPos.y = startY;

    // Unified upper-right to lower-left shower radiant
    const jitterRight = (Math.random() - 0.5) * 0.03;
    const jitterDepth = (Math.random() - 0.5) * 0.035;
    const radiantDir = new THREE.Vector3()
      .copy(right)
      .multiplyScalar(-0.56 + jitterRight)
      .addScaledVector(UP_AXIS, -0.83)
      .addScaledVector(forward, jitterDepth)
      .normalize();

    const speed = isHero ? 2.15 : isMainCascade ? 1.85 + Math.random() * 0.65 : 1.55 + Math.random() * 0.55;
    const velocity = radiantDir.multiplyScalar(speed);

    meteorGroup.position.copy(startPos);
    group.add(meteorGroup);

    const glideDuration = isHero ? 6.2 : 4.8 + Math.random() * 2.0;
    const lingerDuration = isHero ? 1.8 : 1.3;
    const isBlazing = isHero || (isMainCascade && tierIndex <= 1);

    const record = {
      id,
      wish: hasWish ? wish : null,
      isHero,
      isBlazing,
      emberHex: tier.emberHex,
      group: meteorGroup,
      headMesh,
      headMat,
      haloSprite,
      haloMat,
      innerTailMesh,
      innerTailMat,
      outerTailMesh,
      outerTailMat,
      velocity,
      elapsed: 0,
      glideDuration,
      lingerDuration,
      trailTimer: 0,
      forcedFade: false,
      fadeAlpha: 1,
      lengthTier: isHero
        ? 1.38
        : isMainCascade
          ? 0.92 + Math.random() * 0.38
          : 0.55 + Math.random() * 0.25,
      sizeBias: isHero ? 1.15 : isMainCascade ? 0.78 + Math.random() * 0.24 : 0.58 + Math.random() * 0.16,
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
    m.headMat.dispose();
    m.haloMat.dispose();
    m.innerTailMat.dispose();
    m.outerTailMat.dispose();
    activeMeteors.splice(index, 1);
  }

  function seedInitialShower(count) {
    for (let i = 0; i < count; i++) {
      queuedSpawns.push({
        delay: i * 0.42,
        wish: nextWishFromPool(),
        isHero: i === 0 && wishes.length > 0,
      });
    }
  }

  // Launch slender golden cascade shower immediately on startup
  seedInitialShower(isMobile ? 5 : 8);

  function setWishes(list) {
    const wasEmpty = wishes.length === 0;
    wishes = Array.isArray(list)
      ? list.filter((w) => w && typeof w.text === 'string' && w.text.trim())
      : [];
    if (wishCursor >= wishes.length) {
      wishCursor = 0;
    }

    // Bind loaded wishes onto existing ambient meteors so every streak is immediately clickable
    if (wasEmpty && wishes.length > 0) {
      activeMeteors.forEach((m) => {
        if (!m.wish) {
          m.wish = nextWishFromPool();
        }
      });
      queuedSpawns.forEach((q) => {
        if (!q.wish) {
          q.wish = nextWishFromPool();
        }
      });
      if (enabled && activeMeteors.length < 3) {
        queuedSpawns.push({ delay: 0.3, wish: nextWishFromPool(), isHero: false });
      }
    }
  }

  function spawnHeroWish(wish) {
    if (!wish || !wish.text) return;
    spawnMeteor(wish, true);
  }

  function triggerShower(count = 4) {
    const total = Math.max(2, Math.min(count + 2, 7));
    for (let i = 0; i < total; i++) {
      const wish = nextWishFromPool();
      if (i === 0) {
        spawnMeteor(wish, true);
      } else {
        queuedSpawns.push({ delay: i * 0.38, wish, isHero: i === 1 });
      }
    }
    return wishes.length > 0;
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    if (!enabled) {
      queuedSpawns.length = 0;
      activeMeteors.forEach((m) => {
        m.forcedFade = true;
      });
    } else if (activeMeteors.length < 2) {
      seedInitialShower(2);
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

      // Sample 6 points from bright meteor head back along the slender streak
      const offsets = [0, 0.85, 1.7, 2.6, 3.5, 4.4];
      for (const backOffset of offsets) {
        tmpSample.copy(m.group.position).addScaledVector(tmpDir, -backOffset);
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
    const match = pickAtClientPos(clientX, clientY, 34);
    hoveredMeteorId = match ? match.meteor.id : null;
    return match ? { wish: match.wish, screenX: match.screenX, screenY: match.screenY } : null;
  }

  function clearHover() {
    hoveredMeteorId = null;
  }

  function handleTap(clientX, clientY, isTouch = false) {
    const radius = isTouch ? 48 : 34;
    const match = pickAtClientPos(clientX, clientY, radius);
    if (!match) return null;

    triggerCatchBurst(match.meteor.group.position, match.meteor.emberHex);
    match.meteor.headMesh.scale.multiplyScalar(1.55);
    return match.wish || { __empty: true };
  }

  function update(dt, elapsed) {
    // Queued staggered spawns
    for (let i = queuedSpawns.length - 1; i >= 0; i--) {
      queuedSpawns[i].delay -= dt;
      if (queuedSpawns[i].delay <= 0) {
        const item = queuedSpawns.splice(i, 1)[0];
        spawnMeteor(item.wish, item.isHero);
      }
    }

    // Lush automatic golden shower spawning
    if (enabled) {
      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        if (activeMeteors.length < getMaxActive()) {
          spawnMeteor(nextWishFromPool(), false);
        }
        spawnCooldown = getSpawnInterval() * (0.72 + Math.random() * 0.5);
      }
    }

    const tailLenMult = 0.72 + intensity * 0.78;
    const scaleMult = 0.75 + intensity * 0.6;
    const opacityMult = 0.62 + intensity * 0.38;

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

      if (m.elapsed < 0.35) {
        alpha = m.elapsed / 0.35;
      } else if (m.elapsed <= m.glideDuration) {
        const t = (m.elapsed - 0.35) / Math.max(0.01, m.glideDuration - 0.35);
        motionFactor = 1.0 - t * 0.14;
        alpha = 1;
      } else {
        const lingerT = (m.elapsed - m.glideDuration) / m.lingerDuration;
        motionFactor = Math.max(0.24, 0.86 * (1 - lingerT * 0.72));
        tailFactor = Math.max(0.08, 1 - lingerT * 1.05);
        alpha = Math.pow(1 - lingerT, 1.35);
      }

      alpha *= m.fadeAlpha;
      m.group.position.addScaledVector(m.velocity, dt * motionFactor);

      const headScaleMult = 0.65 + intensity * 0.45;
      const isHovered = m.id === hoveredMeteorId;
      const hoverBoost = isHovered ? 1.36 : 1.0;
      const pulse = 1 + Math.sin(elapsed * 5.2 + m.id * 1.9) * 0.08;

      m.headMesh.scale.setScalar(0.85 * m.sizeBias * headScaleMult * hoverBoost * pulse);
      m.haloSprite.scale.setScalar(0.28 * m.sizeBias * headScaleMult * hoverBoost * pulse);

      tmpDir.copy(m.velocity).normalize();
      m.innerTailMesh.quaternion.setFromUnitVectors(UP_AXIS, tmpDir);
      m.outerTailMesh.quaternion.copy(m.innerTailMesh.quaternion);

      const tailLen = 9.4 * m.lengthTier * tailLenMult * tailFactor;
      const tailWidth = 0.88 * m.sizeBias * scaleMult * hoverBoost;
      m.innerTailMesh.scale.set(tailWidth, Math.max(0.2, tailLen * 0.76), tailWidth);
      m.outerTailMesh.scale.set(tailWidth * 1.2, Math.max(0.25, tailLen), tailWidth * 1.2);

      m.headMat.opacity = alpha * opacityMult;
      m.haloMat.opacity = alpha * opacityMult * (isHovered ? 0.95 : 0.78);
      m.innerTailMat.opacity = alpha * opacityMult * tailFactor * 0.96;
      m.outerTailMat.opacity = alpha * opacityMult * tailFactor * 0.72;

      // Shed fine ember particles tightly hugging the slender streak
      m.trailTimer += dt;
      const emitInterval = isMobile ? 0.055 : m.isBlazing ? 0.032 : 0.06;
      if (m.trailTimer >= emitInterval && m.elapsed < m.glideDuration + m.lingerDuration * 0.35) {
        m.trailTimer = 0;
        const burst = !isMobile && m.isBlazing ? 2 : 1;
        for (let k = 0; k < burst; k++) {
          const backAlongTail = 0.12 + Math.random() * Math.min(3.8, tailLen * 0.4);
          tmpVec
            .copy(m.group.position)
            .addScaledVector(tmpDir, -backAlongTail)
            .add(
              tmpSample.set(
                (Math.random() - 0.5) * 0.1,
                (Math.random() - 0.5) * 0.1,
                (Math.random() - 0.5) * 0.1
              )
            );
          const emberVel = new THREE.Vector3(
            (Math.random() - 0.5) * 0.18 + tmpDir.x * 0.16,
            -0.12 - Math.random() * 0.2,
            (Math.random() - 0.5) * 0.18 + tmpDir.z * 0.16
          );
          emitSparkle(
            tmpVec,
            emberVel,
            m.emberHex,
            0.8 + Math.random() * 0.7,
            alpha * (0.75 + intensity * 0.45)
          );
        }
      }
    }

    // Update sparkling ember particle pool with subtle shimmer flicker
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
      sparkleVel[i].multiplyScalar(0.986);

      const t = Math.max(0, sparkleLife[i] / sparkleMaxLife[i]);
      const twinkle = 0.72 + 0.28 * Math.sin(elapsed * 14.0 + i * 2.3);
      const glow = Math.pow(t, 1.25) * twinkle;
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
    headGeo.dispose();
    innerTailGeo.dispose();
    outerTailGeo.dispose();
    sparkleGeo.dispose();
    sparkleMat.dispose();
    glowTex.dispose();
    tailTex.dispose();
    emberTex.dispose();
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
