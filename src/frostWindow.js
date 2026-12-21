/**
 * Tactile Frosted Cottage Window Mode:
 * Overlays procedural dendritic frost crystals and icy ferns over the live 3D
 * Christmas tree. Users wipe/draw with finger or mouse to melt warm openings
 * revealing the glowing tree & aurora behind, breathe fresh frost, or save a PNG.
 */

function makeRng(seedStart = 20261224) {
  let s = seedStart;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

let cachedIceGrain = null;
function getIceGrainTile() {
  if (cachedIceGrain) return cachedIceGrain;
  const size = 256;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const ctx = tile.getContext('2d');
  if (ctx) {
    const rand = makeRng(7719);
    for (let i = 0; i < 1800; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.5 + rand() * 1.4;
      ctx.fillStyle =
        rand() > 0.3
          ? `rgba(235, 246, 255, ${(0.08 + rand() * 0.22).toFixed(2)})`
          : `rgba(148, 178, 212, ${(0.05 + rand() * 0.14).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine scratchy frost needles
    ctx.strokeStyle = 'rgba(244, 250, 255, 0.16)';
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 110; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 3 + rand() * 11;
      const a = rand() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
  }
  cachedIceGrain = tile;
  return tile;
}

function drawFrostFern(ctx, x, y, angle, length, depth, rand) {
  if (depth <= 0 || length < 5) return;
  const ex = x + Math.cos(angle) * length;
  const ey = y + Math.sin(angle) * length;

  ctx.strokeStyle = `rgba(238, 247, 255, ${(0.16 + depth * 0.08).toFixed(2)})`;
  ctx.lineWidth = Math.max(0.6, depth * 0.65);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(ex, ey);
  ctx.stroke();

  const branches = depth >= 3 ? 3 : 2;
  for (let i = 1; i <= branches; i += 1) {
    const t = i / (branches + 0.6);
    const bx = x + (ex - x) * t;
    const by = y + (ey - y) * t;
    const spread = 0.48 + rand() * 0.25;
    const subLen = length * (0.42 + rand() * 0.16);
    drawFrostFern(ctx, bx, by, angle + spread, subLen, depth - 1, rand);
    drawFrostFern(ctx, bx, by, angle - spread, subLen, depth - 1, rand);
  }
}

function drawSixRayIceStar(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(245, 251, 255, 0.56)';
  ctx.lineWidth = 1.05;
  for (let i = 0; i < 6; i += 1) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.58);
    ctx.lineTo(-r * 0.24, -r * 0.8);
    ctx.moveTo(0, -r * 0.58);
    ctx.lineTo(r * 0.24, -r * 0.8);
    ctx.stroke();
  }
  ctx.restore();
}

export function createFrostWindow({
  canvasEl,
  barEl,
  captureSceneCanvas,
  onOpenChange,
  onNotify,
}) {
  if (!canvasEl) {
    return {
      isEnabled: () => false,
      setEnabled: () => false,
      toggle: () => false,
      breatheFrost: () => {},
      saveSnapshot: () => {},
      dispose: () => {},
    };
  }

  const displayCtx = canvasEl.getContext('2d');
  const frostCanvas = document.createElement('canvas');
  const frostCtx = frostCanvas.getContext('2d');

  const breatheBtn = document.getElementById('btn-frost-breathe');
  const saveBtn = document.getElementById('btn-frost-save');
  const closeBtn = document.getElementById('btn-frost-close');

  let enabled = false;
  let dpr = 1;
  let width = 0;
  let height = 0;
  let isWiping = false;
  let lastPt = null;
  let droplets = [];
  let regenRaf = 0;

  function resizeCanvases({ preserve = false } = {}) {
    let snapshot = null;
    if (preserve && frostCanvas.width > 0 && frostCanvas.height > 0) {
      snapshot = document.createElement('canvas');
      snapshot.width = frostCanvas.width;
      snapshot.height = frostCanvas.height;
      snapshot.getContext('2d')?.drawImage(frostCanvas, 0, 0);
    }

    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    canvasEl.width = Math.max(1, Math.round(width * dpr));
    canvasEl.height = Math.max(1, Math.round(height * dpr));
    frostCanvas.width = canvasEl.width;
    frostCanvas.height = canvasEl.height;

    if (snapshot) {
      frostCtx.drawImage(snapshot, 0, 0, frostCanvas.width, frostCanvas.height);
      compositeDisplay();
    } else {
      generateFrostLayer();
    }
  }

  function generateFrostLayer() {
    if (!frostCtx) return;
    const w = frostCanvas.width;
    const h = frostCanvas.height;
    droplets = [];

    frostCtx.save();
    frostCtx.globalCompositeOperation = 'source-over';
    frostCtx.clearRect(0, 0, w, h);

    // Translucent frost mist: denser near window frame, clearer over central tree
    const grad = frostCtx.createRadialGradient(
      w * 0.5,
      h * 0.46,
      Math.min(w, h) * 0.14,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72
    );
    grad.addColorStop(0, 'rgba(202, 222, 244, 0.44)');
    grad.addColorStop(0.55, 'rgba(209, 228, 246, 0.56)');
    grad.addColorStop(1, 'rgba(215, 232, 248, 0.72)');
    frostCtx.fillStyle = grad;
    frostCtx.fillRect(0, 0, w, h);

    // Micro-ice crystal grain tile
    const pattern = frostCtx.createPattern(getIceGrainTile(), 'repeat');
    if (pattern) {
      frostCtx.fillStyle = pattern;
      frostCtx.fillRect(0, 0, w, h);
    }

    // 36 procedural branching ice fern dendrites growing inward from borders & corners
    const rand = makeRng(202612 + w + h);
    const minDim = Math.min(w, h);
    for (let i = 0; i < 36; i += 1) {
      const edge = i % 4;
      let sx = 0;
      let sy = 0;
      let baseAngle = 0;
      if (edge === 0) {
        // Left edge
        sx = rand() * 8 * dpr;
        sy = rand() * h;
        baseAngle = (rand() - 0.5) * 0.9;
      } else if (edge === 1) {
        // Right edge
        sx = w - rand() * 8 * dpr;
        sy = rand() * h;
        baseAngle = Math.PI + (rand() - 0.5) * 0.9;
      } else if (edge === 2) {
        // Top edge
        sx = rand() * w;
        sy = rand() * 8 * dpr;
        baseAngle = Math.PI * 0.5 + (rand() - 0.5) * 0.9;
      } else {
        // Bottom edge
        sx = rand() * w;
        sy = h - rand() * 8 * dpr;
        baseAngle = -Math.PI * 0.5 + (rand() - 0.5) * 0.9;
      }
      const isCorner = sx < w * 0.22 || sx > w * 0.78 || sy < h * 0.2 || sy > h * 0.8;
      const len = minDim * (isCorner ? 0.14 + rand() * 0.11 : 0.08 + rand() * 0.08);
      drawFrostFern(frostCtx, sx, sy, baseAngle, len, 3, rand);
    }

    // Delicate 6-rayed ice stars clustered gently around perimeter
    for (let i = 0; i < 20; i += 1) {
      const angle = (i / 20) * Math.PI * 2 + rand() * 0.25;
      const rx = w * (0.32 + rand() * 0.16);
      const ry = h * (0.32 + rand() * 0.16);
      drawSixRayIceStar(
        frostCtx,
        w * 0.5 + Math.cos(angle) * rx,
        h * 0.5 + Math.sin(angle) * ry,
        (7 + rand() * 10) * dpr
      );
    }

    frostCtx.restore();
    compositeDisplay();
  }

  function compositeDisplay() {
    if (!displayCtx) return;
    const w = canvasEl.width;
    const h = canvasEl.height;
    displayCtx.clearRect(0, 0, w, h);

    // Draw remaining frost mask
    displayCtx.drawImage(frostCanvas, 0, 0);

    // Subtle glistening melted droplets along wiped rims
    for (const d of droplets) {
      displayCtx.fillStyle = `rgba(255, 250, 238, ${d.alpha})`;
      displayCtx.beginPath();
      displayCtx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      displayCtx.fill();
    }

    // Subtle warm interior walnut-frame edge vignette (no central crossbar blocking the tree)
    const rim = Math.round(18 * dpr);
    const leftGrad = displayCtx.createLinearGradient(0, 0, rim * 2.2, 0);
    leftGrad.addColorStop(0, 'rgba(38, 22, 14, 0.72)');
    leftGrad.addColorStop(0.42, 'rgba(58, 34, 20, 0.28)');
    leftGrad.addColorStop(1, 'rgba(58, 34, 20, 0)');
    displayCtx.fillStyle = leftGrad;
    displayCtx.fillRect(0, 0, rim * 2.2, h);

    const rightGrad = displayCtx.createLinearGradient(w, 0, w - rim * 2.2, 0);
    rightGrad.addColorStop(0, 'rgba(38, 22, 14, 0.72)');
    rightGrad.addColorStop(0.42, 'rgba(58, 34, 20, 0.28)');
    rightGrad.addColorStop(1, 'rgba(58, 34, 20, 0)');
    displayCtx.fillStyle = rightGrad;
    displayCtx.fillRect(w - rim * 2.2, 0, rim * 2.2, h);

    const topGrad = displayCtx.createLinearGradient(0, 0, 0, rim * 2.2);
    topGrad.addColorStop(0, 'rgba(38, 22, 14, 0.68)');
    topGrad.addColorStop(0.42, 'rgba(58, 34, 20, 0.24)');
    topGrad.addColorStop(1, 'rgba(58, 34, 20, 0)');
    displayCtx.fillStyle = topGrad;
    displayCtx.fillRect(0, 0, w, rim * 2.2);

    const botGrad = displayCtx.createLinearGradient(0, h, 0, h - rim * 2.4);
    botGrad.addColorStop(0, 'rgba(32, 19, 12, 0.78)');
    botGrad.addColorStop(0.45, 'rgba(52, 30, 18, 0.26)');
    botGrad.addColorStop(1, 'rgba(52, 30, 18, 0)');
    displayCtx.fillStyle = botGrad;
    displayCtx.fillRect(0, h - rim * 2.4, w, rim * 2.4);
  }

  function stampMeltPoint(x, y, radiusPx) {
    if (!frostCtx) return;
    frostCtx.save();
    frostCtx.globalCompositeOperation = 'destination-out';

    const stampCircle = (cx, cy, r, strength = 0.85) => {
      const grad = frostCtx.createRadialGradient(cx, cy, r * 0.14, cx, cy, r);
      grad.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
      grad.addColorStop(0.62, `rgba(0, 0, 0, ${strength * 0.64})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      frostCtx.fillStyle = grad;
      frostCtx.beginPath();
      frostCtx.arc(cx, cy, r, 0, Math.PI * 2);
      frostCtx.fill();
    };

    stampCircle(x, y, radiusPx, 0.92);

    // 3–4 tiny random satellite lobes for organic warm-finger melt shape
    const lobes = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < lobes; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const dist = radiusPx * (0.42 + Math.random() * 0.36);
      stampCircle(
        x + Math.cos(a) * dist,
        y + Math.sin(a) * dist,
        radiusPx * (0.34 + Math.random() * 0.22),
        0.58
      );
    }
    frostCtx.restore();

    // Occasional glistening edge droplet
    if (droplets.length < 480 && Math.random() < 0.22) {
      const a = Math.random() * Math.PI * 2;
      const dist = radiusPx * (0.78 + Math.random() * 0.24);
      droplets.push({
        x: x + Math.cos(a) * dist,
        y: y + Math.sin(a) * dist,
        r: (1.0 + Math.random() * 1.9) * dpr,
        alpha: (0.28 + Math.random() * 0.32).toFixed(2),
      });
    }
  }

  function wipeSegment(ax, ay, bx, by, isTouch) {
    const baseRadius = (isTouch ? 30 : 26) * dpr;
    const dist = Math.hypot(bx - ax, by - ay);
    const step = Math.max(4, baseRadius * 0.28);
    const steps = Math.max(1, Math.ceil(dist / step));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      stampMeltPoint(ax + (bx - ax) * t, ay + (by - ay) * t, baseRadius);
    }
    compositeDisplay();
  }

  function toCanvasPos(event) {
    const rect = canvasEl.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * dpr,
      y: (event.clientY - rect.top) * dpr,
    };
  }

  function onPointerDown(event) {
    if (!enabled) return;
    isWiping = true;
    canvasEl.setPointerCapture?.(event.pointerId);
    const pt = toCanvasPos(event);
    lastPt = pt;
    wipeSegment(pt.x, pt.y, pt.x, pt.y, event.pointerType === 'touch');
  }

  function onPointerMove(event) {
    if (!enabled || !isWiping || !lastPt) return;
    const pt = toCanvasPos(event);
    wipeSegment(lastPt.x, lastPt.y, pt.x, pt.y, event.pointerType === 'touch');
    lastPt = pt;
  }

  function onPointerUp() {
    isWiping = false;
    lastPt = null;
  }

  function breatheFrost() {
    if (!enabled) return;
    if (regenRaf) cancelAnimationFrame(regenRaf);

    const startMs = performance.now();
    const durationMs = 380;
    const prevCanvas = document.createElement('canvas');
    prevCanvas.width = frostCanvas.width;
    prevCanvas.height = frostCanvas.height;
    prevCanvas.getContext('2d')?.drawImage(frostCanvas, 0, 0);

    generateFrostLayer();
    const freshCanvas = document.createElement('canvas');
    freshCanvas.width = frostCanvas.width;
    freshCanvas.height = frostCanvas.height;
    freshCanvas.getContext('2d')?.drawImage(frostCanvas, 0, 0);

    const step = (now) => {
      const t = Math.min(1, (now - startMs) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      frostCtx.clearRect(0, 0, frostCanvas.width, frostCanvas.height);
      frostCtx.globalAlpha = 1 - eased;
      frostCtx.drawImage(prevCanvas, 0, 0);
      frostCtx.globalAlpha = eased;
      frostCtx.drawImage(freshCanvas, 0, 0);
      frostCtx.globalAlpha = 1;
      compositeDisplay();
      if (t < 1) {
        regenRaf = requestAnimationFrame(step);
      } else {
        regenRaf = 0;
      }
    };
    regenRaf = requestAnimationFrame(step);
    onNotify?.('寒窗已重新凝结霜花');
  }

  function saveSnapshot() {
    try {
      const sceneCanvas = captureSceneCanvas?.();
      if (!sceneCanvas) {
        onNotify?.('暂无法生成窗景截图');
        return;
      }
      const out = document.createElement('canvas');
      out.width = canvasEl.width;
      out.height = canvasEl.height;
      const outCtx = out.getContext('2d');
      if (!outCtx) return;

      outCtx.drawImage(sceneCanvas, 0, 0, out.width, out.height);
      outCtx.drawImage(canvasEl, 0, 0, out.width, out.height);

      // Subtle bottom-right calligraphy signature
      outCtx.save();
      outCtx.font = `500 ${Math.round(18 * dpr)}px "LXGW WenKai Screen", "Noto Serif SC", serif`;
      outCtx.fillStyle = 'rgba(244, 234, 214, 0.86)';
      outCtx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      outCtx.shadowBlur = 8 * dpr;
      outCtx.textAlign = 'right';
      outCtx.textBaseline = 'bottom';
      outCtx.fillText('冬夜圣诞树 · Winter Pine', out.width - 24 * dpr, out.height - 20 * dpr);
      outCtx.restore();

      const link = document.createElement('a');
      link.download = 'winter-pine-frost-window.png';
      link.href = out.toDataURL('image/png');
      link.click();
      onNotify?.('已保存冬窗凝霜留影');
    } catch {
      onNotify?.('窗景保存失败，请重试');
    }
  }

  function setEnabled(nextEnabled) {
    const target = Boolean(nextEnabled);
    if (target === enabled) return enabled;
    enabled = target;

    if (enabled) {
      canvasEl.hidden = false;
      if (barEl) {
        barEl.hidden = false;
        barEl.setAttribute('aria-hidden', 'false');
      }
      resizeCanvases({ preserve: false });
      requestAnimationFrame(() => {
        if (enabled) {
          canvasEl.classList.add('is-active');
          barEl?.classList.add('is-active');
        }
      });
    } else {
      isWiping = false;
      lastPt = null;
      if (regenRaf) {
        cancelAnimationFrame(regenRaf);
        regenRaf = 0;
      }
      canvasEl.classList.remove('is-active');
      barEl?.classList.remove('is-active');
      if (barEl) barEl.setAttribute('aria-hidden', 'true');
      window.setTimeout(() => {
        if (!enabled) {
          canvasEl.hidden = true;
          if (barEl) barEl.hidden = true;
        }
      }, 280);
    }

    onOpenChange?.(enabled);
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function onResize() {
    if (enabled) resizeCanvases({ preserve: true });
  }

  canvasEl.addEventListener('pointerdown', onPointerDown);
  canvasEl.addEventListener('pointermove', onPointerMove);
  canvasEl.addEventListener('pointerup', onPointerUp);
  canvasEl.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('resize', onResize);

  breatheBtn?.addEventListener('click', breatheFrost);
  saveBtn?.addEventListener('click', saveSnapshot);
  closeBtn?.addEventListener('click', () => setEnabled(false));

  function dispose() {
    if (regenRaf) cancelAnimationFrame(regenRaf);
    canvasEl.removeEventListener('pointerdown', onPointerDown);
    canvasEl.removeEventListener('pointermove', onPointerMove);
    canvasEl.removeEventListener('pointerup', onPointerUp);
    canvasEl.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('resize', onResize);
  }

  return {
    isEnabled: () => enabled,
    setEnabled,
    toggle,
    breatheFrost,
    saveSnapshot,
    dispose,
  };
}
