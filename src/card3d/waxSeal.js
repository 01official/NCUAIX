/**
 * Sculpted 3D poured-wax seal & woven satin ribbon clasp module.
 *
 * Builds an organic irregular wax blob geometry (recessed stamped medallion +
 * plump rolled rim + rounded outer skirt), paired with 512x512 Sobel normal maps,
 * metallic antique-gold embossed crest ridges, glossy physical clearcoat wired
 * into LampGate, satin ribbon tails, and exact bend.js tracking so both the
 * front cover clasp and the inside-left miniature seal bend cleanly with the card.
 */
import * as THREE from 'three';
import { CARD_W, CARD_H, CARD_THICKNESS } from './layout.js';

const DIE_TEX_SIZE = 512;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Build a solid sculpted organic poured-wax blob mesh with planar radial UVs
 * (inner 70% maps to the crisp stamped medallion).
 */
function buildWaxBlobGeometry(radius, height, seed = 1.7) {
  const radialSegs = 84;
  const rings = 22;
  const positions = [];
  const uvs = [];
  const indices = [];

  const rimProfile = (theta) =>
    1 +
    0.068 * Math.sin(3 * theta + seed) +
    0.048 * Math.cos(5 * theta - seed * 1.3) +
    0.026 * Math.sin(7 * theta + seed * 2.1) +
    0.014 * Math.cos(9 * theta + seed * 0.7);

  // Vertex 0: top center of stamped medallion
  positions.push(0, 0, height * 0.48);
  uvs.push(0.5, 0.5);

  for (let ir = 1; ir <= rings; ir += 1) {
    const u = ir / rings;
    for (let ia = 0; ia <= radialSegs; ia += 1) {
      const theta = (ia / radialSegs) * Math.PI * 2;
      const rScale = rimProfile(theta);
      const r = u * radius * rScale;
      const x = Math.cos(theta) * r;
      const y = Math.sin(theta) * r;

      let z = 0;
      if (u <= 0.64) {
        // Slightly dished inner stamped wax plateau
        const dish = 0.04 * (u / 0.64) * (u / 0.64);
        z = height * (0.48 + dish);
      } else if (u <= 0.72) {
        // Sharp pressed die shoulder rising into the squeezed molten rim
        const t = smoothstep(0.64, 0.72, u);
        z = height * (0.52 + t * 0.42);
      } else if (u <= 0.87) {
        // Plump beaded rolled-wax rim with subtle natural squeeze variation
        const arc = Math.sin(((u - 0.72) / 0.15) * Math.PI * 0.68 + Math.PI * 0.16);
        const bulge = 1 + 0.08 * Math.sin(4 * theta + seed * 0.9);
        z = height * (0.88 + 0.14 * arc) * bulge;
      } else {
        // Smooth rounded glossy outer lip settling onto the cardstock
        const t = (u - 0.87) / 0.13;
        z = height * 0.92 * Math.sqrt(Math.max(0, 1 - t * t));
      }

      positions.push(x, y, z);
      const uvScale = 0.46 * clamp(u, 0, 1);
      uvs.push(0.5 + Math.cos(theta) * uvScale, 0.5 + Math.sin(theta) * uvScale);
    }
  }

  const stride = radialSegs + 1;
  // Center fan -> ring 1
  for (let ia = 0; ia < radialSegs; ia += 1) {
    indices.push(0, 1 + ia, 1 + ia + 1);
  }
  // Ring quads
  for (let ir = 1; ir < rings; ir += 1) {
    const r0 = 1 + (ir - 1) * stride;
    const r1 = 1 + ir * stride;
    for (let ia = 0; ia < radialSegs; ia += 1) {
      const a = r0 + ia;
      const b = r0 + ia + 1;
      const c = r1 + ia;
      const d = r1 + ia + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Flat underside cap so drag-orbit reveals no hollow backfaces
  const bottomCenterIdx = positions.length / 3;
  positions.push(0, 0, 0);
  uvs.push(0.5, 0.5);
  const outerRingStart = 1 + (rings - 1) * stride;
  for (let ia = 0; ia < radialSegs; ia += 1) {
    indices.push(bottomCenterIdx, outerRingStart + ia + 1, outerRingStart + ia);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Draw sharp holiday crest emblem onto a greyscale heightfield canvas (0..255). */
function drawEmblemHeight(ctx, emblem, cx, cy, R) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#efefef';
  ctx.strokeStyle = '#efefef';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (emblem === 'star') {
    // 8-point North Star with delicate secondary spikes & center pearl
    const drawStar = (outerR, innerR, pts, rot = 0) => {
      ctx.beginPath();
      for (let i = 0; i < pts * 2; i += 1) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const a = (i * Math.PI) / pts - Math.PI / 2 + rot;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    };
    drawStar(R * 0.72, R * 0.14, 4, 0);
    ctx.fillStyle = '#cfcfcf';
    drawStar(R * 0.44, R * 0.1, 4, Math.PI / 4);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.11, 0, Math.PI * 2);
    ctx.fill();
    // 4 tiny accent dots
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * R * 0.56, Math.sin(a) * R * 0.56, R * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (emblem === 'pine') {
    // Tiered festive pine silhouette + star + trunk
    const tiers = [
      [-R * 0.56, R * 0.24, -R * 0.24],
      [-R * 0.34, R * 0.38, R * 0.04],
      [-R * 0.08, R * 0.52, R * 0.34],
    ];
    for (const [yTop, halfW, yBot] of tiers) {
      ctx.beginPath();
      ctx.moveTo(0, yTop);
      ctx.quadraticCurveTo(halfW * 0.55, (yTop + yBot) * 0.55, halfW, yBot);
      ctx.quadraticCurveTo(0, yBot - R * 0.07, -halfW, yBot);
      ctx.quadraticCurveTo(-halfW * 0.55, (yTop + yBot) * 0.55, 0, yTop);
      ctx.closePath();
      ctx.fill();
    }
    // Trunk
    ctx.fillRect(-R * 0.07, R * 0.32, R * 0.14, R * 0.28);
    // Tiny top star
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const rad = i % 2 === 0 ? R * 0.14 : R * 0.045;
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, -R * 0.66 + Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, -R * 0.66 + Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  } else if (emblem === 'holly') {
    // Two scalloped holly leaves + cluster of 3 crisp winter berries
    const drawLeaf = (angle) => {
      ctx.save();
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(R * 0.28, -R * 0.24, R * 0.22, -R * 0.44);
      ctx.quadraticCurveTo(R * 0.34, -R * 0.56, R * 0.06, -R * 0.72);
      ctx.quadraticCurveTo(0, -R * 0.78, -R * 0.06, -R * 0.72);
      ctx.quadraticCurveTo(-R * 0.34, -R * 0.56, -R * 0.22, -R * 0.44);
      ctx.quadraticCurveTo(-R * 0.28, -R * 0.24, 0, 0);
      ctx.fill();
      ctx.strokeStyle = '#686868';
      ctx.lineWidth = R * 0.035;
      ctx.beginPath();
      ctx.moveTo(0, -R * 0.05);
      ctx.lineTo(0, -R * 0.62);
      ctx.stroke();
      ctx.restore();
    };
    drawLeaf(-0.78);
    drawLeaf(0.78);
    drawLeaf(Math.PI);
    ctx.fillStyle = '#ffffff';
    for (const [bx, by] of [
      [-R * 0.11, -R * 0.04],
      [R * 0.11, -R * 0.04],
      [0, R * 0.13],
    ]) {
      ctx.beginPath();
      ctx.arc(bx, by, R * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (emblem === 'bell') {
    // Festive bow + embossed brass bell + clapper
    ctx.beginPath();
    ctx.moveTo(-R * 0.28, -R * 0.34);
    ctx.quadraticCurveTo(-R * 0.36, R * 0.16, -R * 0.5, R * 0.34);
    ctx.lineTo(R * 0.5, R * 0.34);
    ctx.quadraticCurveTo(R * 0.36, R * 0.16, R * 0.28, -R * 0.34);
    ctx.quadraticCurveTo(0, -R * 0.58, -R * 0.28, -R * 0.34);
    ctx.closePath();
    ctx.fill();
    // Clapper
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, R * 0.44, R * 0.12, 0, Math.PI * 2);
    ctx.fill();
    // Top ribbon bow
    ctx.lineWidth = R * 0.08;
    ctx.beginPath();
    ctx.ellipse(-R * 0.22, -R * 0.5, R * 0.18, R * 0.09, -0.35, 0, Math.PI * 2);
    ctx.ellipse(R * 0.22, -R * 0.5, R * 0.18, R * 0.09, 0.35, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 'snowflake': crisp 6-armed crystal relief
    ctx.lineWidth = R * 0.068;
    for (let k = 0; k < 6; k += 1) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -R * 0.68);
      ctx.moveTo(0, -R * 0.36);
      ctx.lineTo(R * 0.16, -R * 0.52);
      ctx.moveTo(0, -R * 0.36);
      ctx.lineTo(-R * 0.16, -R * 0.52);
      ctx.moveTo(0, -R * 0.54);
      ctx.lineTo(R * 0.1, -R * 0.64);
      ctx.moveTo(0, -R * 0.54);
      ctx.lineTo(-R * 0.1, -R * 0.64);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function buildWaxDieTextures(edition, maxAnisotropy) {
  const size = DIE_TEX_SIZE;
  const cx = size * 0.5;
  const cy = size * 0.5;

  // 1) Crisp greyscale relief heightfield (0.0 base -> 1.0 peak gold ridges)
  const hRaw = document.createElement('canvas');
  hRaw.width = size;
  hRaw.height = size;
  const rCtx = hRaw.getContext('2d');
  rCtx.fillStyle = '#242424';
  rCtx.fillRect(0, 0, size, size);

  // Subtle organic molten wax swirl on base heightfield
  for (let i = 0; i < 6; i += 1) {
    const ringR = size * (0.34 + i * 0.025);
    rCtx.strokeStyle = 'rgba(255,255,255,0.06)';
    rCtx.lineWidth = 4;
    rCtx.beginPath();
    rCtx.arc(cx, cy, ringR, 0, Math.PI * 2);
    rCtx.stroke();
  }

  // Brass die outer ring (maps cleanly onto medallion plateau r <= 0.305 * size)
  rCtx.strokeStyle = '#d4d4d4';
  rCtx.lineWidth = size * 0.024;
  rCtx.beginPath();
  rCtx.arc(cx, cy, size * 0.275, 0, Math.PI * 2);
  rCtx.stroke();

  // Inner fine ring
  rCtx.strokeStyle = '#9c9c9c';
  rCtx.lineWidth = size * 0.008;
  rCtx.beginPath();
  rCtx.arc(cx, cy, size * 0.228, 0, Math.PI * 2);
  rCtx.stroke();

  // 28 embossed pearls around the border ring
  rCtx.fillStyle = '#eaeaea';
  const pearlR = size * 0.252;
  for (let i = 0; i < 28; i += 1) {
    const a = (i / 28) * Math.PI * 2;
    rCtx.beginPath();
    rCtx.arc(cx + Math.cos(a) * pearlR, cy + Math.sin(a) * pearlR, size * 0.008, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Central holiday crest relief
  drawEmblemHeight(rCtx, edition.wax.emblem, cx, cy, size * 0.19);

  // Soft melt bevel
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d');
  hCtx.filter = 'blur(1.4px)';
  hCtx.drawImage(hRaw, 0, 0);
  hCtx.filter = 'none';

  const hData = hCtx.getImageData(0, 0, size, size).data;

  // 2) Convert heightfield -> Sobel normal map, gilded wax albedo, and PBR surface map
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d');
  const nImg = nCtx.createImageData(size, size);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');
  const aImg = aCtx.createImageData(size, size);

  const surfaceCanvas = document.createElement('canvas');
  surfaceCanvas.width = size;
  surfaceCanvas.height = size;
  const sCtx = surfaceCanvas.getContext('2d');
  const sImg = sCtx.createImageData(size, size);

  const baseCol = new THREE.Color(edition.wax.colorHex);
  const deepCol = new THREE.Color(edition.wax.deepHex);
  const goldCol = new THREE.Color(edition.wax.goldHex);
  const tmpCol = new THREE.Color();

  const heightAt = (x, y) => {
    const px = clamp(x, 0, size - 1);
    const py = clamp(y, 0, size - 1);
    return hData[(py * size + px) * 4] / 255;
  };

  const strength = 3.2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const h = heightAt(x, y);
      const dx = (heightAt(x + 1, y) - heightAt(x - 1, y)) * strength;
      const dy = (heightAt(x, y + 1) - heightAt(x, y - 1)) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      nImg.data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      // Distance from seal center in UV units (0..0.5)
      const dist = Math.hypot(x / size - 0.5, y / size - 0.5);
      const inMedallion = dist <= 0.31;

      // Rich mottled molten wax + crevice darkening + rubbed antique gold on highest crest ridges
      const mottle = 0.5 + 0.5 * Math.sin(x * 0.045 + Math.cos(y * 0.038) * 2.2);
      tmpCol.copy(deepCol).lerp(baseCol, 0.48 + mottle * 0.5);
      const goldRub = inMedallion ? smoothstep(0.64, 0.84, h) : 0;
      tmpCol.lerp(goldCol, goldRub * 0.94);

      // Subtle darker translucent rim edge on molten wax skirt
      if (!inMedallion && dist > 0.36) {
        tmpCol.lerp(deepCol, 0.25);
      }

      aImg.data[idx] = Math.round(clamp(tmpCol.r, 0, 1) * 255);
      aImg.data[idx + 1] = Math.round(clamp(tmpCol.g, 0, 1) * 255);
      aImg.data[idx + 2] = Math.round(clamp(tmpCol.b, 0, 1) * 255);
      aImg.data[idx + 3] = 255;

      // Surface: G = roughness (0.38 glossy colored wax .. 0.26 brushed gold), B = metalness (0.0 wax .. 0.88 gold)
      const rough = 0.38 * (1 - goldRub) + 0.26 * goldRub;
      const metal = 0.88 * goldRub;
      sImg.data[idx] = 0;
      sImg.data[idx + 1] = Math.round(rough * 255);
      sImg.data[idx + 2] = Math.round(metal * 255);
      sImg.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);
  sCtx.putImageData(sImg, 0, 0);

  const makeTex = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    albedo: makeTex(albedoCanvas, true),
    normal: makeTex(normalCanvas, false),
    surface: makeTex(surfaceCanvas, false),
  };
}

function createRibbonTexture() {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Subtle woven silk grosgrain ribs + faint golden selvedge edges
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, y, w, 1.5);
  }
  ctx.fillStyle = 'rgba(235, 206, 134, 0.55)';
  ctx.fillRect(5, 0, 4, h);
  ctx.fillRect(w - 9, 0, 4, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSealShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.49);
  g.addColorStop(0, 'rgba(32, 18, 12, 0.56)');
  g.addColorStop(0.58, 'rgba(38, 22, 16, 0.24)');
  g.addColorStop(1, 'rgba(38, 22, 16, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildDovetailRibbonGeo(width, length) {
  const hw = width * 0.5;
  const notch = width * 0.36;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, -length);
  shape.lineTo(0, -length + notch);
  shape.lineTo(-hw, -length);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  // Normalize UVs smoothly
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    uvs[i * 2] = (pos.getX(i) + hw) / width;
    uvs[i * 2 + 1] = clamp(-pos.getY(i) / length, 0, 1);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

/** Place a local seal group cleanly onto the bowed Paper box coordinates from bend.js. */
function poseSealOnBentPanel(group, x0, y0, z0, bend, facingBack) {
  if (Math.abs(bend) < 5e-4) {
    group.position.set(x0, y0, z0);
    group.rotation.set(0, facingBack ? Math.PI : 0, 0);
    return;
  }
  const k = bend / CARD_W;
  const th = k * (x0 + CARD_W / 2);
  const s = Math.sin(th);
  const c = Math.cos(th);
  group.position.set(s / k - s * z0 - CARD_W / 2, y0, (1 - c) / k + c * z0);
  group.rotation.set(0, (facingBack ? Math.PI : 0) - th, 0);
}

/**
 * Create the dual tactile 3D Wax Seal system bound to `coverMesh`.
 */
export function createWaxSealSystem({ envMap, lampGate, maxAnisotropy, coverMesh }) {
  const dieCache = new Map();
  const ribbonTex = createRibbonTexture();
  const shadowTex = createSealShadowTexture();

  const waxMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 1,
    metalness: 1,
    normalScale: new THREE.Vector2(1.9, 1.9),
    clearcoat: 0.42,
    clearcoatRoughness: 0.24,
    reflectivity: 0.65,
    envMap: envMap || null,
    envMapIntensity: 0.52,
  });
  lampGate?.install(waxMat, 0.65);

  const ribbonMat = new THREE.MeshStandardMaterial({
    map: ribbonTex,
    color: 0x9e242c,
    roughness: 0.56,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  lampGate?.install(ribbonMat, 0.35);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.44,
  });

  // 1) Front clasp wax seal (bottom-right of closed cover)
  const frontAnchor = {
    x0: CARD_W * 0.30,
    y0: -CARD_H * 0.335,
    z0: CARD_THICKNESS * 0.5 + 0.008,
  };
  const frontGroup = new THREE.Group();
  const frontShadowGeo = new THREE.CircleGeometry(0.32, 32);
  const frontShadowMesh = new THREE.Mesh(frontShadowGeo, shadowMat);
  frontShadowMesh.position.z = 0.001;
  frontGroup.add(frontShadowMesh);

  const frontRibbonGeo = buildDovetailRibbonGeo(0.115, 0.46);
  const frontTailA = new THREE.Mesh(frontRibbonGeo, ribbonMat);
  frontTailA.position.set(-0.025, 0.02, 0.004);
  frontTailA.rotation.z = -0.34;
  frontGroup.add(frontTailA);

  const frontTailB = new THREE.Mesh(frontRibbonGeo, ribbonMat);
  frontTailB.position.set(0.03, 0.02, 0.006);
  frontTailB.rotation.z = 0.24;
  frontGroup.add(frontTailB);

  const frontBandGeo = new THREE.PlaneGeometry(0.105, 0.44);
  const frontBandMesh = new THREE.Mesh(frontBandGeo, ribbonMat);
  frontBandMesh.position.set(0.15, 0, 0.003);
  frontBandMesh.rotation.z = Math.PI / 2;
  frontGroup.add(frontBandMesh);

  const frontBlobGeo = buildWaxBlobGeometry(0.265, 0.066, 1.7);
  const frontWaxMesh = new THREE.Mesh(frontBlobGeo, waxMat);
  frontWaxMesh.position.z = 0.007;
  frontWaxMesh.castShadow = true;
  frontWaxMesh.receiveShadow = true;
  frontGroup.add(frontWaxMesh);

  // 2) Inside-left miniature wax medallion (bottom-left of opened left page)
  const insideAnchor = {
    x0: CARD_W * 0.305,
    y0: -CARD_H * 0.365,
    z0: -(CARD_THICKNESS * 0.5 + 0.004),
  };
  const insideGroup = new THREE.Group();
  insideGroup.visible = false;

  const insideShadowGeo = new THREE.CircleGeometry(0.2, 28);
  const insideShadowMesh = new THREE.Mesh(insideShadowGeo, shadowMat);
  insideShadowMesh.position.z = 0.001;
  insideGroup.add(insideShadowMesh);

  const insideRibbonGeo = buildDovetailRibbonGeo(0.072, 0.28);
  const insideTail = new THREE.Mesh(insideRibbonGeo, ribbonMat);
  insideTail.position.set(0.01, 0.01, 0.003);
  insideTail.rotation.z = 0.26;
  insideGroup.add(insideTail);

  const insideBlobGeo = buildWaxBlobGeometry(0.162, 0.042, 4.1);
  const insideWaxMesh = new THREE.Mesh(insideBlobGeo, waxMat);
  insideWaxMesh.position.z = 0.005;
  insideWaxMesh.castShadow = true;
  insideWaxMesh.receiveShadow = true;
  insideGroup.add(insideWaxMesh);

  coverMesh.add(frontGroup);
  coverMesh.add(insideGroup);

  let unsealTimer = 0;

  function setEdition(edition) {
    if (!edition || !edition.wax) return;
    let pack = dieCache.get(edition.id);
    if (!pack) {
      pack = buildWaxDieTextures(edition, maxAnisotropy);
      dieCache.set(edition.id, pack);
    }
    waxMat.map = pack.albedo;
    waxMat.normalMap = pack.normal;
    waxMat.roughnessMap = pack.surface;
    waxMat.metalnessMap = pack.surface;
    waxMat.needsUpdate = true;

    ribbonMat.color.set(edition.wax.ribbonHex || edition.wax.colorHex);
    ribbonMat.needsUpdate = true;
  }

  function triggerUnseal() {
    unsealTimer = 0.58;
  }

  function updateBow(bend, progress, dt = 0) {
    let popZ = 0;
    let popScale = 1;
    if (unsealTimer > 0) {
      unsealTimer = Math.max(0, unsealTimer - dt);
      const t = 1 - unsealTimer / 0.58;
      const env = Math.sin(t * Math.PI) * Math.exp(-t * 2.2);
      popZ = 0.048 * env;
      popScale = 1 + 0.12 * env;
    }

    poseSealOnBentPanel(
      frontGroup,
      frontAnchor.x0,
      frontAnchor.y0,
      frontAnchor.z0 + popZ,
      bend,
      false,
    );
    frontGroup.scale.setScalar(popScale);
    frontGroup.visible = progress < 0.72;

    // Strictly hide and crush inside medallion z while closed so it never clips sheetMesh
    const showInside = progress > 0.05;
    insideGroup.visible = showInside;
    if (showInside) {
      const revealZ = smoothstep(0.05, 0.28, progress);
      poseSealOnBentPanel(
        insideGroup,
        insideAnchor.x0,
        insideAnchor.y0,
        insideAnchor.z0,
        bend,
        true,
      );
      insideGroup.scale.set(1, 1, Math.max(0.05, revealZ));
    }
  }

  function getFrontWorldPosition(outVec = new THREE.Vector3()) {
    frontWaxMesh.updateWorldMatrix(true, false);
    return frontWaxMesh.getWorldPosition(outVec);
  }

  function hitTest(raycaster) {
    if (!frontGroup.visible) return false;
    return raycaster.intersectObjects([frontWaxMesh, frontTailA, frontTailB], false).length > 0;
  }

  function dispose() {
    frontGroup.removeFromParent();
    insideGroup.removeFromParent();
    frontShadowGeo.dispose();
    frontRibbonGeo.dispose();
    frontBandGeo.dispose();
    frontBlobGeo.dispose();
    insideShadowGeo.dispose();
    insideRibbonGeo.dispose();
    insideBlobGeo.dispose();
    waxMat.dispose();
    ribbonMat.dispose();
    shadowMat.dispose();
    ribbonTex.dispose();
    shadowTex.dispose();
    for (const pack of dieCache.values()) {
      pack.albedo.dispose();
      pack.normal.dispose();
      pack.surface.dispose();
    }
    dieCache.clear();
  }

  return {
    setEdition,
    triggerUnseal,
    updateBow,
    getFrontWorldPosition,
    hitTest,
    dispose,
  };
}
