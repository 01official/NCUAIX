import { createScene as createCard3DScene } from './card3d/scene.js';
import { getEditionById, getNextEditionId, resolveEditionForWish } from './card3d/editions.js';

const ORBIT_PER_PX = { yaw: 0.0065, pitch: 0.005 };
const TAP_MAX_MS = 600;

function formatCardDate(ms) {
  const d = new Date(ms || Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function padTwo(num) {
  return String(num).padStart(2, '0');
}

function toCardPayload(wish, editionId) {
  const edition = getEditionById(editionId);
  const greeting = wish.toName ? `致 ${wish.toName}：` : '致冬夜里的你：';
  const signature =
    wish.direction === 'sent'
      ? `${wish.author || '我'}（我寄出的心愿）`
      : wish.author || '匿名旅人';
  return {
    title: '冬夜星邮',
    greeting,
    message: wish.text || '',
    signature,
    dateText: formatCardDate(wish.createdAtMs),
    font: 'hand-zh',
    ink: 'black',
    inkHex: edition.inkHex,
    editionId: edition.id,
  };
}

function signatureOf(payload) {
  return `${payload.greeting}|${payload.message}|${payload.signature}|${payload.dateText}|${payload.editionId}`;
}

/**
 * Interactive 3D Winter Greeting Card host:
 * - Supports 7 collectible outer covers (6 vintage Christmas postcards + paper-cut Moonlight)
 * - Sculpted 3D Wax Seal clasp (tap to unseal) & inside-left miniature medallion
 * - Full two-page symmetrical framing on mobile & desktop + pinch/wheel zoom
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
      prewarm: () => {},
      dispose: () => {},
    };
  }

  const backdropEl = modalEl.querySelector('.wish-card-backdrop');
  const stageEl = modalEl.querySelector('#card3d-stage');
  const canvasEl = modalEl.querySelector('#card3d-canvas');
  const loadingEl = modalEl.querySelector('#card3d-loading');
  const hintEl = modalEl.querySelector('#card3d-hint');

  const fallbackEl = modalEl.querySelector('#gcard-flat-fallback');
  const textEl = modalEl.querySelector('#wish-card-text');
  const authorEl = modalEl.querySelector('#wish-card-author');
  const timeEl = modalEl.querySelector('#wish-card-time');

  const indexEl = modalEl.querySelector('#wish-card-index');
  const prevBtn = modalEl.querySelector('#btn-card-prev');
  const nextBtn = modalEl.querySelector('#btn-card-next');
  const styleBtn = modalEl.querySelector('#btn-card-style');
  const foldBtn = modalEl.querySelector('#btn-card-fold');
  const writeBtn = modalEl.querySelector('#btn-card-write');
  const closeBtn = modalEl.querySelector('#btn-card-close');

  const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const coarsePointerQuery = window.matchMedia?.('(pointer: coarse)');

  let wishes = [];
  let activeIndex = -1;
  let currentWish = null;
  let selectedEditionId = 'nutcracker';
  let isOpenState = false;
  let isFoldOpen = false;
  let openedAtMs = 0;

  let cardScene = null;
  let sceneInitPromise = null;
  let sceneFailed = false;
  let sceneBuildSeq = 0;
  let lastRenderedSignature = '';
  let loadTimer = 0;
  let loadSeq = 0;

  function isWithinOpenGuard() {
    return performance.now() - openedAtMs < 320;
  }

  function clearLoadingState() {
    loadSeq += 1;
    if (loadTimer) {
      clearTimeout(loadTimer);
      loadTimer = 0;
    }
    if (loadingEl) loadingEl.hidden = true;
  }

  async function withDelayedStatus(label, { useCenterOverlay = false } = {}, fn) {
    const seq = ++loadSeq;
    if (loadTimer) {
      clearTimeout(loadTimer);
      loadTimer = 0;
    }
    let usedHint = false;
    loadTimer = window.setTimeout(() => {
      if (seq !== loadSeq || !isOpenState) return;
      if (useCenterOverlay && loadingEl && canvasEl?.classList.contains('is-concealed')) {
        loadingEl.textContent = label;
        loadingEl.hidden = false;
      } else if (hintEl) {
        usedHint = true;
        hintEl.textContent = label;
      }
    }, 220);
    try {
      return await fn();
    } finally {
      if (seq === loadSeq) {
        if (loadTimer) {
          clearTimeout(loadTimer);
          loadTimer = 0;
        }
        if (loadingEl) loadingEl.hidden = true;
        if (usedHint) syncFoldUI();
      }
    }
  }

  function syncStyleUI() {
    if (!styleBtn) return;
    const edition = getEditionById(selectedEditionId);
    styleBtn.textContent = `封面 · ${edition.label}`;
  }

  function syncFoldUI() {
    if (foldBtn) {
      foldBtn.textContent = isFoldOpen ? '合上封面' : '拆封翻开';
    }
    if (fallbackEl) {
      fallbackEl.dataset.open = String(isFoldOpen);
    }
    if (hintEl) {
      const isTouch = Boolean(coarsePointerQuery?.matches) || window.innerWidth <= 768;
      if (isFoldOpen) {
        hintEl.textContent = isTouch
          ? '双指捏合可放大细看 · 单指拖拽欣赏立体折页与火漆'
          : '滚轮可放大细看内页 · 拖拽赏析立体折页与内页火漆';
      } else {
        hintEl.textContent = isTouch
          ? '轻点火漆或卡片拆封 · 单指拖拽赏析立体烫金与火漆质感'
          : '轻点火漆或卡片拆封 · 拖拽 360° 赏析烫金与立体火漆';
      }
    }
  }

  function updateMetadata(wish, index) {
    currentWish = wish;
    const authorName = wish.author || '匿名旅人';
    const dateLabel = formatCardDate(wish.createdAtMs);

    if (textEl) textEl.textContent = wish.text || '';
    if (authorEl) authorEl.textContent = `— ${authorName}`;
    if (timeEl) timeEl.textContent = dateLabel;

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

  async function ensureScene(initialCardData, { silent = false } = {}) {
    if (cardScene) {
      return cardScene;
    }
    if (sceneFailed || !canvasEl) {
      if (!silent) {
        clearLoadingState();
        if (fallbackEl) fallbackEl.hidden = false;
      }
      return null;
    }
    if (!sceneInitPromise) {
      if (!silent && loadingEl && isOpenState && canvasEl.classList.contains('is-concealed')) {
        loadingEl.textContent = '正在展开冬夜贺卡…';
        loadingEl.hidden = false;
      }
      const sig = signatureOf(initialCardData);
      sceneInitPromise = createCard3DScene(canvasEl, initialCardData)
        .then((instance) => {
          cardScene = instance;
          lastRenderedSignature = sig;
          if (loadingEl) loadingEl.hidden = true;
          if (fallbackEl) fallbackEl.hidden = true;
          if (!isOpenState) {
            cardScene.setActive(false);
          }
          return instance;
        })
        .catch((err) => {
          console.warn('[GreetingCard3D]', err);
          sceneFailed = true;
          lastRenderedSignature = '';
          if (loadingEl) loadingEl.hidden = true;
          if (fallbackEl) fallbackEl.hidden = false;
          return null;
        })
        .finally(() => {
          sceneInitPromise = null;
        });
    } else if (!silent && loadingEl && isOpenState && canvasEl.classList.contains('is-concealed')) {
      loadingEl.textContent = '正在展开冬夜贺卡…';
      loadingEl.hidden = false;
    }
    return sceneInitPromise;
  }

  async function open(wishOrIndex) {
    let wish = null;
    let index = -1;

    if (typeof wishOrIndex === 'number') {
      index = wishOrIndex;
      wish = wishes[index] || null;
    } else if (wishOrIndex && typeof wishOrIndex === 'object') {
      wish = wishOrIndex;
      index = wishes.findIndex(
        (item) =>
          item.id === wish.id || (item.text === wish.text && item.createdAtMs === wish.createdAtMs),
      );
    }

    if (!wish) return;

    const wasClosed = !isOpenState;
    activeIndex = index;
    isOpenState = true;
    selectedEditionId = resolveEditionForWish(wish, index).id;
    const mySeq = ++sceneBuildSeq;

    if (wasClosed) {
      openedAtMs = performance.now();
      isFoldOpen = false;
    }

    updateMetadata(wish, index);
    syncStyleUI();
    syncFoldUI();

    const payload = toCardPayload(wish, selectedEditionId);
    const targetSig = signatureOf(payload);
    const needsRender = !cardScene || targetSig !== lastRenderedSignature;

    if (wasClosed && needsRender && !sceneFailed) {
      canvasEl?.classList.add('is-concealed');
    }

    if (wasClosed) {
      modalEl.classList.add('is-open');
      modalEl.setAttribute('aria-hidden', 'false');
      onOpenChange?.(true);
      onChime?.();
    }

    try {
      const instance = await ensureScene(payload, { silent: false });
      if (!instance || mySeq !== sceneBuildSeq || !isOpenState) return;

      if (currentWish && currentWish !== wish) return;
      if (targetSig !== lastRenderedSignature) {
        const edition = getEditionById(selectedEditionId);
        const label = edition.mode === 'papercut' ? '正在载入纸雕封面…' : '正在绘制冬夜贺卡…';
        await withDelayedStatus(label, { useCenterOverlay: wasClosed }, () =>
          instance.updateCard(payload),
        );
        if (mySeq !== sceneBuildSeq || !isOpenState) return;
        lastRenderedSignature = targetSig;
      }
      clearLoadingState();
      if (wasClosed) {
        instance.resetView();
      }
      instance.setActive(true);
      instance.setOpen(isFoldOpen);
    } finally {
      if (mySeq === sceneBuildSeq || !isOpenState) {
        canvasEl?.classList.remove('is-concealed');
      }
    }
  }

  function toggleFold(forceState) {
    if (!isOpenState) return;
    const next = typeof forceState === 'boolean' ? forceState : !isFoldOpen;
    if (next === isFoldOpen) return;
    isFoldOpen = next;
    syncFoldUI();
    cardScene?.setOpen(isFoldOpen);
    if (isFoldOpen) {
      onChime?.();
    }
  }

  function cycleEdition() {
    if (!isOpenState || !currentWish) return;
    selectedEditionId = getNextEditionId(selectedEditionId);
    syncStyleUI();
    onChime?.();
    if (!cardScene) return;
    const payload = toCardPayload(currentWish, selectedEditionId);
    const sig = signatureOf(payload);
    const edition = getEditionById(selectedEditionId);
    const label = edition.mode === 'papercut' ? '正在载入纸雕封面…' : '正在切换封面…';
    withDelayedStatus(label, { useCenterOverlay: false }, async () => {
      await cardScene.updateCard(payload);
      if (isOpenState && sig === signatureOf(toCardPayload(currentWish, selectedEditionId))) {
        lastRenderedSignature = sig;
      }
    });
  }

  function prewarm(sampleWish) {
    if (isOpenState || cardScene || sceneInitPromise || sceneFailed || !canvasEl) return;
    const wish =
      sampleWish && typeof sampleWish === 'object' && sampleWish.text
        ? sampleWish
        : {
            id: 'prewarm',
            text: '',
            author: '冬夜旅人',
            createdAtMs: Date.now(),
          };
    const ed = resolveEditionForWish(wish, wishes.length > 0 ? 0 : -1);
    const payload = toCardPayload(wish, ed.id);
    ensureScene(payload, { silent: true });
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
    clearLoadingState();
    canvasEl?.classList.remove('is-concealed');
    syncFoldUI();
    cardScene?.setOpen(false);
    cardScene?.setPointer(0, 0, false, 0, 0);
    cardScene?.setActive(false);
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    onOpenChange?.(false);
  }

  // Interactive 3D orbit, pinch/wheel zoom, pointer lamp & wax-seal tap handling
  const activePointers = new Map();
  let pinchState = null;
  let wasPinching = false;
  let dragState = null;
  let lastX = 0;
  let lastY = 0;
  let lastT = 0;
  let vx = 0;
  let vy = 0;

  function twoPointerDistance() {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }

  function onStagePointerDown(event) {
    if (!isOpenState) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    stageEl?.setPointerCapture?.(event.pointerId);

    if (activePointers.size === 2) {
      dragState = null;
      wasPinching = true;
      pinchState = {
        startDist: Math.max(12, twoPointerDistance()),
        startZoom: cardScene?.getZoom?.() || 1,
      };
      return;
    }

    if (!event.isPrimary || activePointers.size > 1) return;

    wasPinching = false;
    const base = cardScene?.getOrbit ? cardScene.getOrbit() : { x: 0, y: 0 };
    dragState = {
      pointerType: event.pointerType,
      x0: event.clientX,
      y0: event.clientY,
      t0: performance.now(),
      moved: 0,
      baseX: base.x,
      baseY: base.y,
    };
    lastX = event.clientX;
    lastY = event.clientY;
    lastT = dragState.t0;
    vx = 0;
    vy = 0;
  }

  function onStagePointerMove(event) {
    if (!isOpenState) return;
    if (activePointers.has(event.pointerId)) {
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }

    if (pinchState && activePointers.size >= 2) {
      const dist = twoPointerDistance();
      if (dist > 0) {
        cardScene?.setZoom?.(pinchState.startZoom * (dist / pinchState.startDist));
      }
      return;
    }

    const now = performance.now();
    const dt = Math.max(0.004, (now - lastT) / 1000);
    const dxStep = event.clientX - lastX;
    const dyStep = event.clientY - lastY;
    vx = vx * 0.4 + (dxStep / dt) * 0.6;
    vy = vy * 0.4 + (dyStep / dt) * 0.6;
    lastX = event.clientX;
    lastY = event.clientY;
    lastT = now;

    if (dragState) {
      dragState.moved = Math.max(
        dragState.moved,
        Math.hypot(event.clientX - dragState.x0, event.clientY - dragState.y0),
      );
      const tapPx = dragState.pointerType === 'touch' ? 9 : 7;
      if (!reducedMotionQuery?.matches && dragState.moved >= tapPx) {
        const dx = event.clientX - dragState.x0;
        const dy = event.clientY - dragState.y0;
        cardScene?.setOrbit(
          dragState.baseX + dy * ORBIT_PER_PX.pitch,
          dragState.baseY + dx * ORBIT_PER_PX.yaw,
          true,
        );
      }
      if (!reducedMotionQuery?.matches && !isFoldOpen) {
        cardScene?.setPointer(event.clientX, event.clientY, true, vx, vy);
      }
      return;
    }

    if (event.pointerType !== 'mouse' || reducedMotionQuery?.matches || isFoldOpen) return;
    cardScene?.setPointer(event.clientX, event.clientY, true, vx, vy);
  }

  function onStagePointerUp(event) {
    activePointers.delete(event.pointerId);
    if (activePointers.size < 2) {
      pinchState = null;
    }
    if (activePointers.size === 0 && wasPinching) {
      wasPinching = false;
      dragState = null;
      return;
    }

    if (!dragState) return;
    const heldMs = performance.now() - dragState.t0;
    const tapPx = dragState.pointerType === 'touch' ? 9 : 7;
    const isTap = dragState.moved < tapPx && heldMs < TAP_MAX_MS;
    dragState = null;

    if (event.pointerType !== 'mouse' || isFoldOpen) {
      cardScene?.setPointer(0, 0, false, 0, 0);
    }

    if (isTap) {
      if (isWithinOpenGuard()) return;
      if (!cardScene || sceneFailed) {
        toggleFold();
        return;
      }
      if (!isFoldOpen && cardScene.hitWaxSeal?.(event.clientX, event.clientY)) {
        toggleFold(true);
        return;
      }
      if (!isFoldOpen && cardScene.tapAt?.(event.clientX, event.clientY)) {
        onChime?.();
        return;
      }
      const onCard = cardScene.hitCard ? cardScene.hitCard(event.clientX, event.clientY) : true;
      if (onCard) {
        toggleFold();
      } else {
        close();
      }
    } else if (!reducedMotionQuery?.matches) {
      cardScene?.releaseOrbit(vx, vy);
    }
  }

  function onStagePointerCancel(event) {
    activePointers.delete(event.pointerId);
    if (activePointers.size < 2) pinchState = null;
    if (activePointers.size === 0) wasPinching = false;
    dragState = null;
    cardScene?.releaseOrbit(0, 0);
    cardScene?.setPointer(0, 0, false, 0, 0);
  }

  function onStagePointerLeave() {
    if (!dragState) {
      cardScene?.setPointer(0, 0, false, 0, 0);
    }
  }

  function onStageWheel(event) {
    if (!isOpenState || !cardScene?.getZoom || !cardScene?.setZoom) return;
    event.preventDefault();
    const cur = cardScene.getZoom();
    cardScene.setZoom(cur - event.deltaY * 0.0014);
  }

  stageEl?.addEventListener('pointerdown', onStagePointerDown);
  stageEl?.addEventListener('pointermove', onStagePointerMove);
  stageEl?.addEventListener('pointerup', onStagePointerUp);
  stageEl?.addEventListener('pointercancel', onStagePointerCancel);
  stageEl?.addEventListener('pointerleave', onStagePointerLeave);
  stageEl?.addEventListener('wheel', onStageWheel, { passive: false });

  backdropEl?.addEventListener('click', () => {
    if (isWithinOpenGuard()) return;
    close();
  });

  closeBtn?.addEventListener('click', () => {
    if (isWithinOpenGuard()) return;
    close();
  });

  styleBtn?.addEventListener('click', () => {
    if (isWithinOpenGuard()) return;
    cycleEdition();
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
      const nextWish = wishes[activeIndex];
      updateMetadata(nextWish, activeIndex);
      const nextPayload = toCardPayload(nextWish, selectedEditionId);
      const nextSig = signatureOf(nextPayload);
      if (cardScene && nextSig !== lastRenderedSignature) {
        lastRenderedSignature = nextSig;
        cardScene.updateCard(nextPayload);
      }
    }
  }

  function dispose() {
    clearLoadingState();
    canvasEl?.classList.remove('is-concealed');
    stageEl?.removeEventListener('pointerdown', onStagePointerDown);
    stageEl?.removeEventListener('pointermove', onStagePointerMove);
    stageEl?.removeEventListener('pointerup', onStagePointerUp);
    stageEl?.removeEventListener('pointercancel', onStagePointerCancel);
    stageEl?.removeEventListener('pointerleave', onStagePointerLeave);
    stageEl?.removeEventListener('wheel', onStageWheel);
    cardScene?.dispose();
    cardScene = null;
  }

  return {
    setWishes,
    isOpen: () => isOpenState,
    open,
    close,
    step,
    toggleFold,
    prewarm,
    dispose,
  };
}
