import { createScene as createCard3DScene } from './card3d/scene.js';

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

function toCardPayload(wish) {
  return {
    title: '冬夜星邮',
    greeting: '致冬夜里的你：',
    message: wish.text || '',
    signature: wish.author || '匿名旅人',
    dateText: formatCardDate(wish.createdAtMs),
    font: 'hand-zh',
    ink: 'black',
  };
}

/**
 * Interactive 3D Winter Greeting Card host powered by dongliang1993/3d-card-master:
 * - Lazy-initializes the WebGL paper-cutout card on first open and pauses RAF when closed
 * - Dynamically draws any wish from Supabase/localStorage onto the cotton paper insert sheet
 * - Supports 360-degree inertia drag-orbit, pointer lamp gold-foil glint, hotspot taps,
 *   portrait mobile auto-centering when unfolded, and an accessible flat fallback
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
  const foldBtn = modalEl.querySelector('#btn-card-fold');
  const writeBtn = modalEl.querySelector('#btn-card-write');
  const closeBtn = modalEl.querySelector('#btn-card-close');

  const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const coarsePointerQuery = window.matchMedia?.('(pointer: coarse)');

  if (coarsePointerQuery?.matches && hintEl) {
    hintEl.textContent = '轻点卡片翻开 · 单指拖拽欣赏立体纸雕与烫金';
  }

  let wishes = [];
  let activeIndex = -1;
  let currentWish = null;
  let isOpenState = false;
  let isFoldOpen = false;
  let openedAtMs = 0;

  let cardScene = null;
  let sceneInitPromise = null;
  let sceneFailed = false;
  let sceneBuildSeq = 0;

  function isWithinOpenGuard() {
    return performance.now() - openedAtMs < 320;
  }

  function syncFoldUI() {
    if (foldBtn) {
      foldBtn.textContent = isFoldOpen ? '合上封面' : '翻开贺卡';
    }
    if (fallbackEl) {
      fallbackEl.dataset.open = String(isFoldOpen);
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

  async function ensureScene(initialCardData) {
    if (cardScene) {
      cardScene.setActive(true);
      await cardScene.updateCard(initialCardData);
      return cardScene;
    }
    if (sceneFailed || !canvasEl) {
      if (fallbackEl) fallbackEl.hidden = false;
      if (loadingEl) loadingEl.hidden = true;
      return null;
    }
    if (!sceneInitPromise) {
      if (loadingEl) loadingEl.hidden = false;
      sceneInitPromise = createCard3DScene(canvasEl, initialCardData)
        .then((instance) => {
          cardScene = instance;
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
          if (loadingEl) loadingEl.hidden = true;
          if (fallbackEl) fallbackEl.hidden = false;
          return null;
        })
        .finally(() => {
          sceneInitPromise = null;
        });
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
          item.id === wish.id || (item.text === wish.text && item.createdAtMs === wish.createdAtMs)
      );
    }

    if (!wish) return;

    const wasClosed = !isOpenState;
    activeIndex = index;
    isOpenState = true;
    const mySeq = ++sceneBuildSeq;

    if (wasClosed) {
      openedAtMs = performance.now();
      isFoldOpen = false;
    }

    updateMetadata(wish, index);
    syncFoldUI();

    if (wasClosed) {
      modalEl.classList.add('is-open');
      modalEl.setAttribute('aria-hidden', 'false');
      onOpenChange?.(true);
      onChime?.();
    }

    const payload = toCardPayload(wish);
    const instance = await ensureScene(payload);
    if (!instance || mySeq !== sceneBuildSeq || !isOpenState) return;

    if (currentWish && currentWish !== wish) return;
    await instance.updateCard(payload);
    if (wasClosed) {
      instance.resetView();
    }
    instance.setActive(true);
    instance.setOpen(isFoldOpen);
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
    cardScene?.setOpen(false);
    cardScene?.setPointer(0, 0, false, 0, 0);
    cardScene?.setActive(false);
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    onOpenChange?.(false);
  }

  // Interactive 3D pointer/touch orbit, pointer lamp & tap-to-open controls
  let dragState = null;
  let lastX = 0;
  let lastY = 0;
  let lastT = 0;
  let vx = 0;
  let vy = 0;

  function onStagePointerDown(event) {
    if (!isOpenState || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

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
    stageEl?.setPointerCapture?.(event.pointerId);
  }

  function onStagePointerMove(event) {
    if (!isOpenState) return;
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
        Math.hypot(event.clientX - dragState.x0, event.clientY - dragState.y0)
      );
      const tapPx = dragState.pointerType === 'touch' ? 9 : 7;
      if (!reducedMotionQuery?.matches && dragState.moved >= tapPx) {
        const dx = event.clientX - dragState.x0;
        const dy = event.clientY - dragState.y0;
        cardScene?.setOrbit(
          dragState.baseX + dy * ORBIT_PER_PX.pitch,
          dragState.baseY + dx * ORBIT_PER_PX.yaw,
          true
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

  function onStagePointerCancel() {
    dragState = null;
    cardScene?.releaseOrbit(0, 0);
    cardScene?.setPointer(0, 0, false, 0, 0);
  }

  function onStagePointerLeave() {
    if (!dragState) {
      cardScene?.setPointer(0, 0, false, 0, 0);
    }
  }

  stageEl?.addEventListener('pointerdown', onStagePointerDown);
  stageEl?.addEventListener('pointermove', onStagePointerMove);
  stageEl?.addEventListener('pointerup', onStagePointerUp);
  stageEl?.addEventListener('pointercancel', onStagePointerCancel);
  stageEl?.addEventListener('pointerleave', onStagePointerLeave);

  backdropEl?.addEventListener('click', () => {
    if (isWithinOpenGuard()) return;
    close();
  });

  closeBtn?.addEventListener('click', () => {
    if (isWithinOpenGuard()) return;
    close();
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
      cardScene?.updateCard(toCardPayload(nextWish));
    }
  }

  function dispose() {
    stageEl?.removeEventListener('pointerdown', onStagePointerDown);
    stageEl?.removeEventListener('pointermove', onStagePointerMove);
    stageEl?.removeEventListener('pointerup', onStagePointerUp);
    stageEl?.removeEventListener('pointercancel', onStagePointerCancel);
    stageEl?.removeEventListener('pointerleave', onStagePointerLeave);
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
    dispose,
  };
}
