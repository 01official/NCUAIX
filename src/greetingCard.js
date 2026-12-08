const POSTCARD_THEMES = [
  { id: 'crimson-tree', art: './cards/card-1.jpg', alt: '胡桃夹子与圣诞树冬夜插画' },
  { id: 'snowy-post', art: './cards/card-2.jpg', alt: '雪夜红砖邮局小屋插画' },
  { id: 'winter-window', art: './cards/card-3.jpg', alt: '霜蓝冬夜暖灯橱窗插画' },
  { id: 'polar-bear', art: './cards/card-4.jpg', alt: '雪夜北极熊与圣诞松插画' },
];

function hashThemeIndex(seedText) {
  let h = 0;
  const s = String(seedText || '');
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % POSTCARD_THEMES.length;
}

function formatCardDate(ms) {
  const d = new Date(ms || Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function padTwo(num) {
  return String(num).padStart(2, '0');
}

/**
 * Interactive 3D folded Christmas greeting card (inspired by interactive-greeting-card-skill):
 * - Instant preloading of postcard artworks to eliminate switching flashes
 * - 320ms ghost-click protection after meteor tap opening
 * - Pointer-reactive 3D tilt + dynamic metallic gold-foil specular sheen
 * - Desktop bi-fold swing open & mobile 3D card flip
 * - Subtle ambient snow + gold sparkle particles on the stage canvas
 */
export function createGreetingCard({ modalEl, onOpenChange, onRequestWrite, onChime }) {
  if (!modalEl) {
    return {
      setWishes: () => {},
      isOpen: () => false,
      open: () => {},
      close: () => {},
      step: () => {},
      toggleFold: () => {},
      dispose: () => {},
    };
  }

  // Preload all 4 postcard artworks immediately so switching cards never flashes stale frames
  POSTCARD_THEMES.forEach((theme) => {
    const pre = new Image();
    pre.src = theme.art;
  });

  const backdropEl = modalEl.querySelector('.wish-card-backdrop');
  const stageEl = modalEl.querySelector('.gcard-stage');
  const bookEl = modalEl.querySelector('.gcard-book');
  const coverFrontEl = modalEl.querySelector('.gcard-cover-front');
  const fxCanvas = modalEl.querySelector('#card-fx-canvas');
  const fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;

  const coverArtEl = modalEl.querySelector('#wish-card-cover-art');
  const insideArtEl = modalEl.querySelector('#wish-card-inside-art');
  const coverFromEl = modalEl.querySelector('#wish-card-cover-from');
  const textEl = modalEl.querySelector('#wish-card-text');
  const authorEl = modalEl.querySelector('#wish-card-author');
  const timeEl = modalEl.querySelector('#wish-card-time');
  const mobileAuthorEl = modalEl.querySelector('#wish-card-mobile-author');
  const mobileTimeEl = modalEl.querySelector('#wish-card-mobile-time');

  const indexEl = modalEl.querySelector('#wish-card-index');
  const prevBtn = modalEl.querySelector('#btn-card-prev');
  const nextBtn = modalEl.querySelector('#btn-card-next');
  const foldBtn = modalEl.querySelector('#btn-card-fold');
  const writeBtn = modalEl.querySelector('#btn-card-write');
  const closeBtn = modalEl.querySelector('#btn-card-close');

  const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const coarsePointerQuery = window.matchMedia?.('(pointer: coarse)');

  let wishes = [];
  let activeIndex = -1;
  let isOpenState = false;
  let isFoldOpen = false;
  let openedAtMs = 0;

  let rafId = null;
  let lastFrameMs = 0;
  let currentRx = 0;
  let currentRy = 0;
  let targetRx = 0;
  let targetRy = 0;
  let foilX = 50;
  let foilY = 40;
  let foilOpacity = 0.22;
  let targetFoilOpacity = 0.22;
  let isPointerActive = false;
  let isTouchDragging = false;
  let touchDownX = 0;
  let touchDownY = 0;
  let touchDragMoved = false;
  let suppressNextCoverClick = false;

  // Lightweight snow + sparkle particle list inside .gcard-stage
  const particles = [];
  function ensureFxCanvasSize() {
    if (!fxCanvas || !stageEl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, stageEl.clientWidth);
    const h = Math.max(1, stageEl.clientHeight);
    if (fxCanvas.width !== Math.round(w * dpr) || fxCanvas.height !== Math.round(h * dpr)) {
      fxCanvas.width = Math.round(w * dpr);
      fxCanvas.height = Math.round(h * dpr);
    }
    if (particles.length === 0) {
      for (let i = 0; i < 28; i++) {
        particles.push({
          kind: i % 3 === 0 ? 'gold' : 'snow',
          x: Math.random(),
          y: Math.random(),
          r: 1.1 + Math.random() * 1.9,
          vx: (Math.random() - 0.5) * 0.015,
          vy: 0.02 + Math.random() * 0.032,
          phase: Math.random() * Math.PI * 2,
          life: -1,
        });
      }
    }
  }

  function burstSparkles() {
    if (!fxCanvas || reducedMotionQuery?.matches) return;
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
      const speed = 0.08 + Math.random() * 0.16;
      particles.push({
        kind: 'burst',
        x: 0.5,
        y: 0.48,
        r: 1.5 + Math.random() * 2.1,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.03,
        phase: Math.random() * Math.PI * 2,
        life: 0.85 + Math.random() * 0.45,
        maxLife: 1.3,
      });
    }
  }

  function tickAnimation(nowMs) {
    if (!isOpenState) {
      rafId = null;
      return;
    }
    const dt = Math.min(0.05, lastFrameMs ? (nowMs - lastFrameMs) / 1000 : 0.016);
    lastFrameMs = nowMs;

    const reduceMotion = Boolean(reducedMotionQuery?.matches);
    const isTouchDevice = Boolean(coarsePointerQuery?.matches) || window.innerWidth <= 768;
    const t = nowMs * 0.001;

    let desiredRx = targetRx;
    let desiredRy = targetRy;
    let desiredFoilX = foilX;
    let desiredFoilY = foilY;
    let desiredFoilOp = targetFoilOpacity;

    if (!isPointerActive && isTouchDevice && !reduceMotion) {
      desiredRx = Math.sin(t * 0.95) * 3.6;
      desiredRy = Math.cos(t * 0.72) * 5.2;
      desiredFoilX = 50 + Math.cos(t * 0.85) * 24;
      desiredFoilY = 44 + Math.sin(t * 0.65) * 18;
      desiredFoilOp = 0.38;
    }

    const lerpRate = isTouchDragging ? 0.35 : Math.min(1, dt * 10);
    currentRx += (desiredRx - currentRx) * lerpRate;
    currentRy += (desiredRy - currentRy) * lerpRate;
    foilX += (desiredFoilX - foilX) * lerpRate;
    foilY += (desiredFoilY - foilY) * lerpRate;
    foilOpacity += (desiredFoilOp - foilOpacity) * lerpRate;

    if (bookEl) {
      if (reduceMotion) {
        bookEl.style.setProperty('--tilt-x', '0deg');
        bookEl.style.setProperty('--tilt-y', '0deg');
      } else {
        bookEl.style.setProperty('--tilt-x', `${currentRx.toFixed(2)}deg`);
        bookEl.style.setProperty('--tilt-y', `${currentRy.toFixed(2)}deg`);
      }
      bookEl.style.setProperty('--foil-x', `${foilX.toFixed(1)}%`);
      bookEl.style.setProperty('--foil-y', `${foilY.toFixed(1)}%`);
      bookEl.style.setProperty('--foil-angle', `${Math.round(118 + currentRy * 2.2)}deg`);
      bookEl.style.setProperty('--foil-opacity', foilOpacity.toFixed(2));
    }

    if (fxCtx && fxCanvas) {
      ensureFxCanvasSize();
      const cw = fxCanvas.width;
      const ch = fxCanvas.height;
      fxCtx.clearRect(0, 0, cw, ch);

      if (!reduceMotion) {
        const dpr = cw / Math.max(1, stageEl?.clientWidth || cw);
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          if (p.kind === 'burst') {
            p.life -= dt;
            if (p.life <= 0) {
              particles.splice(i, 1);
              continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 0.08 * dt;
            const alpha = Math.max(0, p.life / (p.maxLife || 1));
            fxCtx.fillStyle = `rgba(255, 224, 152, ${(alpha * 0.92).toFixed(2)})`;
            fxCtx.beginPath();
            fxCtx.arc(p.x * cw, p.y * ch, p.r * dpr, 0, Math.PI * 2);
            fxCtx.fill();
            continue;
          }

          p.x += (p.vx + Math.sin(nowMs * 0.001 + p.phase) * 0.008) * dt;
          p.y += p.vy * dt;
          if (p.y > 1.04) {
            p.y = -0.04;
            p.x = Math.random();
          }
          if (p.x < -0.04) p.x = 1.04;
          if (p.x > 1.04) p.x = -0.04;

          const twinkle = 0.45 + 0.4 * Math.sin(nowMs * 0.003 + p.phase);
          fxCtx.fillStyle =
            p.kind === 'gold'
              ? `rgba(246, 212, 138, ${twinkle.toFixed(2)})`
              : `rgba(255, 250, 242, ${(twinkle * 0.72).toFixed(2)})`;
          fxCtx.beginPath();
          fxCtx.arc(p.x * cw, p.y * ch, p.r * dpr, 0, Math.PI * 2);
          fxCtx.fill();
        }
      }
    }

    rafId = window.requestAnimationFrame(tickAnimation);
  }

  function startAnimation() {
    if (rafId !== null) return;
    lastFrameMs = performance.now();
    ensureFxCanvasSize();
    rafId = window.requestAnimationFrame(tickAnimation);
  }

  function stopAnimation() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    targetRx = 0;
    targetRy = 0;
    currentRx = 0;
    currentRy = 0;
  }

  function isWithinOpenGuard() {
    return performance.now() - openedAtMs < 320;
  }

  function syncFoldUI() {
    bookEl?.classList.toggle('is-unfolded', isFoldOpen);
    if (foldBtn) {
      foldBtn.textContent = isFoldOpen ? '合上封面' : '拆开贺卡';
    }
  }

  function renderWish(wish, index) {
    const theme = POSTCARD_THEMES[hashThemeIndex(wish.id || wish.text)];
    if (bookEl) {
      bookEl.dataset.theme = theme.id;
    }
    if (coverArtEl) {
      coverArtEl.src = theme.art;
      coverArtEl.alt = theme.alt;
    }
    if (insideArtEl) {
      insideArtEl.src = theme.art;
      insideArtEl.alt = theme.alt;
    }

    const authorName = wish.author || '匿名旅人';
    const dateLabel = formatCardDate(wish.createdAtMs);

    if (coverFromEl) coverFromEl.textContent = `From ${authorName}`;
    if (textEl) textEl.textContent = wish.text;
    if (authorEl) authorEl.textContent = authorName;
    if (timeEl) timeEl.textContent = dateLabel;
    if (mobileAuthorEl) mobileAuthorEl.textContent = authorName;
    if (mobileTimeEl) mobileTimeEl.textContent = dateLabel;

    const total = Math.max(1, wishes.length);
    const displayIdx = index >= 0 ? index + 1 : 1;
    if (indexEl) {
      indexEl.textContent = `No. ${padTwo(displayIdx)} / ${padTwo(total)}`;
    }
    if (prevBtn) {
      prevBtn.disabled = total <= 1 || index <= 0;
    }
    if (nextBtn) {
      nextBtn.disabled = total <= 1 || index < 0 || index >= wishes.length - 1;
    }
  }

  function open(wishOrIndex) {
    let wish = null;
    let index = -1;

    if (typeof wishOrIndex === 'number') {
      index = wishOrIndex;
      wish = wishes[index] || null;
    } else if (wishOrIndex && typeof wishOrIndex === 'object') {
      wish = wishOrIndex;
      index = wishes.findIndex(
        (item) =>
          item.id === wish.id || (item.text === wish.text && item.createdAtMs === wish.createdAtMs)
      );
    }

    if (!wish) return;

    const wasClosed = !isOpenState;
    activeIndex = index;
    isOpenState = true;

    if (wasClosed) {
      openedAtMs = performance.now();
      isFoldOpen = false;
    }

    renderWish(wish, index);
    syncFoldUI();

    if (wasClosed) {
      modalEl.classList.add('is-open');
      modalEl.setAttribute('aria-hidden', 'false');
      onOpenChange?.(true);
      onChime?.();
      startAnimation();
    }
  }

  function toggleFold(forceState) {
    if (!isOpenState) return;
    const next = typeof forceState === 'boolean' ? forceState : !isFoldOpen;
    if (next === isFoldOpen) return;
    isFoldOpen = next;
    syncFoldUI();
    if (isFoldOpen) {
      burstSparkles();
      onChime?.();
    }
  }

  function step(delta) {
    if (!isOpenState || wishes.length <= 1) return;
    const nextIdx = activeIndex + delta;
    if (nextIdx >= 0 && nextIdx < wishes.length) {
      open(nextIdx);
    }
  }

  function close() {
    if (!isOpenState) return;
    isOpenState = false;
    isFoldOpen = false;
    activeIndex = -1;
    syncFoldUI();
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    stopAnimation();
    onOpenChange?.(false);
  }

  function applyTiltFromClientPoint(clientX, clientY, maxRx, maxRy, foilOp) {
    if (!bookEl) return;
    const rect = bookEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));

    targetRx = -ny * maxRx;
    targetRy = nx * maxRy;
    foilX = (nx * 0.5 + 0.5) * 100;
    foilY = (ny * 0.5 + 0.5) * 100;
    targetFoilOpacity = foilOp;
  }

  function handlePointerDown(event) {
    if (!isOpenState || reducedMotionQuery?.matches || event.pointerType !== 'touch') return;
    isTouchDragging = true;
    isPointerActive = true;
    touchDownX = event.clientX;
    touchDownY = event.clientY;
    touchDragMoved = false;
    suppressNextCoverClick = false;
    bookEl?.classList.add('is-dragging');
    applyTiltFromClientPoint(event.clientX, event.clientY, 12, 14, 0.62);
  }

  function handlePointerMove(event) {
    if (!isOpenState || reducedMotionQuery?.matches || !bookEl) return;

    if (event.pointerType === 'touch') {
      if (!isTouchDragging) return;
      if (Math.hypot(event.clientX - touchDownX, event.clientY - touchDownY) > 12) {
        touchDragMoved = true;
      }
      applyTiltFromClientPoint(event.clientX, event.clientY, 12, 14, 0.62);
      return;
    }

    isPointerActive = true;
    applyTiltFromClientPoint(event.clientX, event.clientY, 7.5, 9.5, 0.52);
  }

  function handlePointerUp(event) {
    if (event.pointerType === 'touch' && isTouchDragging) {
      if (touchDragMoved) {
        suppressNextCoverClick = true;
      }
      isTouchDragging = false;
      isPointerActive = false;
      bookEl?.classList.remove('is-dragging');
      targetRx = 0;
      targetRy = 0;
      targetFoilOpacity = 0.28;
    }
  }

  function handlePointerLeave() {
    if (isTouchDragging) return;
    isPointerActive = false;
    targetRx = 0;
    targetRy = 0;
    foilX = 50;
    foilY = 40;
    targetFoilOpacity = 0.22;
  }

  bookEl?.addEventListener('pointerdown', handlePointerDown);
  stageEl?.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerUp);
  stageEl?.addEventListener('pointerleave', handlePointerLeave);
  window.addEventListener('resize', ensureFxCanvasSize);

  backdropEl?.addEventListener('click', () => {
    if (isWithinOpenGuard()) return;
    close();
  });

  closeBtn?.addEventListener('click', () => {
    if (isWithinOpenGuard()) return;
    close();
  });

  coverFrontEl?.addEventListener('click', () => {
    if (suppressNextCoverClick) {
      suppressNextCoverClick = false;
      return;
    }
    if (isWithinOpenGuard()) return;
    toggleFold(true);
  });

  foldBtn?.addEventListener('click', () => {
    if (isWithinOpenGuard()) return;
    toggleFold();
  });

  prevBtn?.addEventListener('click', () => {
    if (isWithinOpenGuard()) return;
    step(-1);
  });

  nextBtn?.addEventListener('click', () => {
    if (isWithinOpenGuard()) return;
    step(1);
  });

  writeBtn?.addEventListener('click', () => {
    if (isWithinOpenGuard()) return;
    close();
    onRequestWrite?.();
  });

  function setWishes(list) {
    wishes = Array.isArray(list) ? list : [];
    if (isOpenState && activeIndex >= 0 && activeIndex < wishes.length) {
      renderWish(wishes[activeIndex], activeIndex);
    }
  }

  function dispose() {
    stopAnimation();
    bookEl?.removeEventListener('pointerdown', handlePointerDown);
    stageEl?.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerUp);
    stageEl?.removeEventListener('pointerleave', handlePointerLeave);
    window.removeEventListener('resize', ensureFxCanvasSize);
  }

  return {
    setWishes,
    isOpen: () => isOpenState,
    open,
    close,
    step,
    toggleFold,
    dispose,
  };
}
