import * as THREE from 'three';
import { createScene } from './scene.js';
import { createChristmasTree } from './tree.js';
import { createFairyLights } from './lights.js';
import { createSnowSystem } from './snow.js';
import { createMusicBox } from './audio.js';
import { createWishService } from './wishes.js';
import { createWishMeteorSystem } from './wishMeteors.js';
import { CITY_PRESETS, formatCoordLabel } from './starCatalog.js';
import { encodeTreeShareUrl, decodeTreeShareHash } from './share.js';
import { ORNAMENT_CATALOG, getOrnamentConfig } from './ornaments.js';
import { renderOrnamentThumbnails } from './ornamentPreview.js';
import { setupOrnamentInteraction } from './interaction.js';

const DARKNESS_STORAGE_KEY = 'ncuaix_sky_darkness_v1';
const WISH_METEOR_PREFS_KEY = 'ncuaix_wish_meteor_prefs_v1';
const AURORA_PREFS_KEY = 'ncuaix_aurora_prefs_v1';

const POSTCARD_THEMES = [
  { id: 'crimson-tree', art: './cards/card-1.jpg', alt: '胡桃夹子与圣诞树冬夜插画' },
  { id: 'snowy-post', art: './cards/card-2.jpg', alt: '雪夜红砖邮局小屋插画' },
  { id: 'winter-window', art: './cards/card-3.jpg', alt: '霜蓝冬夜暖灯橱窗插画' },
  { id: 'polar-bear', art: './cards/card-4.jpg', alt: '雪夜北极熊与圣诞松插画' },
];

const appContainer = document.getElementById('app');
const pickerEl = document.getElementById('ornament-picker');
const activeOrnamentLabel = document.getElementById('active-ornament-label');
const countEl = document.getElementById('ornament-count');
const gestureHintEl = document.getElementById('gesture-hint');

const removeModeBtn = document.getElementById('btn-remove-mode');
const undoBtn = document.getElementById('btn-undo');
const clearBtn = document.getElementById('btn-clear');
const resetViewBtn = document.getElementById('btn-reset-view');

const musicBtn = document.getElementById('btn-music');
const wishToggleBtn = document.getElementById('btn-wish-toggle');
const wishCloseBtn = document.getElementById('btn-wish-close');
const wishDrawer = document.getElementById('wish-drawer');
const wishStatusEl = document.getElementById('wish-status');
const wishStatusTextEl = wishStatusEl?.querySelector('.wish-status-text');
const wishForm = document.getElementById('wish-form');
const wishTextInput = document.getElementById('wish-text');
const wishAuthorInput = document.getElementById('wish-author');
const wishCharCountEl = document.getElementById('wish-char-count');
const wishSubmitBtn = document.getElementById('btn-wish-submit');
const wishListEl = document.getElementById('wish-list');
const wishDrawerShowerBtn = document.getElementById('btn-wish-drawer-shower');
const wishDrawerTuneBtn = document.getElementById('btn-wish-drawer-tune');

const wishHoverTag = document.getElementById('wish-hover-tag');
const wishCardModal = document.getElementById('wish-card-modal');
const postcardMatEl = wishCardModal?.querySelector('.postcard-mat');
const wishCardArtEl = document.getElementById('wish-card-art');
const wishCardBackdrop = wishCardModal?.querySelector('.wish-card-backdrop');
const wishCardCloseBtn = document.getElementById('btn-card-close');
const wishCardIndexEl = document.getElementById('wish-card-index');
const wishCardTextEl = document.getElementById('wish-card-text');
const wishCardAuthorEl = document.getElementById('wish-card-author');
const wishCardTimeEl = document.getElementById('wish-card-time');
const wishCardPrevBtn = document.getElementById('btn-card-prev');
const wishCardNextBtn = document.getElementById('btn-card-next');
const wishCardWriteBtn = document.getElementById('btn-card-write');

const wishMeteorsBtn = document.getElementById('btn-wish-meteors');
const wishDensitySlider = document.getElementById('wish-density-slider');
const wishDensityVal = document.getElementById('wish-density-val');
const wishIntensitySlider = document.getElementById('wish-intensity-slider');
const wishIntensityVal = document.getElementById('wish-intensity-val');
const triggerShowerBtn = document.getElementById('btn-trigger-shower');

const drawerToggleBtn = document.getElementById('btn-drawer-toggle');
const drawerCloseBtn = document.getElementById('btn-drawer-close');
const controlDrawer = document.getElementById('control-drawer');
const drawerBackdrop = document.getElementById('drawer-backdrop');
const drawerHeader = document.querySelector('.drawer-header');
const drawerHandle = document.querySelector('.drawer-handle');
const shareBtn = document.getElementById('btn-share');
const screenshotBtn = document.getElementById('btn-screenshot');
const drawerShareBtn = document.getElementById('btn-drawer-share');
const drawerScreenshotBtn = document.getElementById('btn-drawer-screenshot');
const hideUiBtn = document.getElementById('btn-hide-ui');
const showUiBtn = document.getElementById('btn-show-ui');

const lightModeButtons = Array.from(document.querySelectorAll('#light-mode-group .seg-btn'));
const snowBtn = document.getElementById('btn-snow');
const autoRotateBtn = document.getElementById('btn-autorotate');
const constellationsBtn = document.getElementById('btn-constellations');
const auroraBtn = document.getElementById('btn-aurora');
const auroraIntensitySlider = document.getElementById('aurora-intensity-slider');
const auroraIntensityVal = document.getElementById('aurora-intensity-val');

const skyDarknessSlider = document.getElementById('sky-darkness-slider');
const skyDarknessVal = document.getElementById('sky-darkness-val');
const skyLocationBtn = document.getElementById('sky-location-info');
const skyLocationText = document.getElementById('sky-location-text');
const geolocateBtn = document.getElementById('btn-geolocate');
const cityGridEl = document.getElementById('city-grid');

const toastEl = document.getElementById('toast');

let toastTimer = null;
function showToast(message) {
  if (!message) return;
  toastEl.textContent = message;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-visible');
  }, 2100);
}

const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches;
if (isCoarsePointer && gestureHintEl) {
  gestureHintEl.textContent = '单指环视 · 轻点松枝挂饰 · 捕捉流星拆贺卡';
}

const {
  scene,
  camera,
  renderer,
  controls,
  resetView,
  setAutoRotate,
  isAutoRotate,
  setSkyDarkness,
  getSkyDarkness,
  setSkyLocation,
  getSkyLocation,
  setConstellationsVisible,
  areConstellationsVisible,
  setAuroraEnabled,
  isAuroraEnabled,
  setAuroraIntensity,
  getAuroraIntensity,
  triggerWishStar,
  updateScene,
  renderFrame,
  captureScreenshot,
} = createScene(appContainer);

const { treeGroup, foliageMeshes, topStar } = createChristmasTree();
scene.add(treeGroup);

const fairyLights = createFairyLights();
treeGroup.add(fairyLights.lightsGroup);

const snow = createSnowSystem();
scene.add(snow.snowPoints);

const musicBox = createMusicBox();
const wishMeteors = createWishMeteorSystem({
  camera,
  domElement: renderer.domElement,
  isMobile: isCoarsePointer || window.innerWidth <= 768,
});
scene.add(wishMeteors.group);

const sharedData = decodeTreeShareHash(window.location.hash);

let currentWishes = [];
let activeCardIndex = -1;

function isCardOpen() {
  return Boolean(wishCardModal?.classList.contains('is-open'));
}

function hideWishHoverTag() {
  wishHoverTag?.classList.remove('is-visible');
}

function updateCountUI(count) {
  countEl.textContent = String(count);
  undoBtn.disabled = count === 0;
  clearBtn.disabled = count === 0;
  gestureHintEl?.classList.toggle('is-quiet', count > 0);
}

const interaction = setupOrnamentInteraction({
  renderer,
  camera,
  treeGroup,
  foliageMeshes,
  skipInitialRestore: Boolean(sharedData),
  onCountChange: updateCountUI,
  onNotify: showToast,
  onPlace: () => musicBox.playPlaceChime(),
  onCheckCustomHover: (event) => {
    if (!event || isCardOpen()) {
      wishMeteors.clearHover();
      hideWishHoverTag();
      return false;
    }
    const hit = wishMeteors.updateHover(event.clientX, event.clientY);
    if (!hit) {
      hideWishHoverTag();
      return false;
    }
    if (wishHoverTag) {
      wishHoverTag.textContent = hit.wish
        ? `轻点拆阅 · ${hit.wish.author || '匿名旅人'}`
        : '轻点写下第一张冬夜贺卡';
      wishHoverTag.style.left = `${hit.screenX}px`;
      wishHoverTag.style.top = `${hit.screenY}px`;
      wishHoverTag.classList.add('is-visible');
    }
    return true;
  },
  onCustomTap: (event) => {
    if (isCardOpen()) return true;
    const isTouch = event.pointerType === 'touch';
    const hitWish = wishMeteors.handleTap(event.clientX, event.clientY, isTouch);
    if (!hitWish) return false;
    if (hitWish.__empty) {
      showToast('夜空尚无祝福，来写下第一张冬夜贺卡吧');
      openDrawer('wish');
      window.setTimeout(() => wishTextInput?.focus(), 220);
      return true;
    }
    openWishCard(hitWish);
    return true;
  },
});

// Restore saved sky darkness unless overridden by a shared URL
let initialDarkness = 0.78;
try {
  const savedDarkness = localStorage.getItem(DARKNESS_STORAGE_KEY);
  if (savedDarkness !== null) {
    const num = Number(savedDarkness);
    if (Number.isFinite(num)) {
      initialDarkness = Math.max(0, Math.min(1, num));
    }
  }
} catch {
  // Ignore storage restrictions
}

if (sharedData) {
  fairyLights.setMode(sharedData.lightMode);
  snow.setEnabled(sharedData.snowEnabled);
  initialDarkness = sharedData.skyDarkness;
  interaction.loadSharedOrnaments(sharedData.ornaments);
  showToast('已加载分享的圣诞树装扮');
}

setSkyDarkness(initialDarkness);

let activeCityId = CITY_PRESETS[0].id;
const cityButtons = [];

function renderCityGrid() {
  CITY_PRESETS.forEach((city) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'city-btn';
    btn.dataset.cityId = city.id;
    btn.textContent = city.name;
    btn.classList.toggle('is-active', city.id === activeCityId);

    btn.addEventListener('click', () => {
      activeCityId = city.id;
      setSkyLocation(city);
      syncSkyPanelUI();
      showToast(`已切换至「${city.name}」此刻星空`);
    });

    cityButtons.push(btn);
    cityGridEl.appendChild(btn);
  });
}

function syncSkyPanelUI() {
  const pct = Math.round(getSkyDarkness() * 100);
  skyDarknessSlider.value = String(pct);
  skyDarknessVal.textContent = `${pct}%`;

  const loc = getSkyLocation();
  const shortName = loc.name.replace('（默认）', '');
  skyLocationText.textContent = `${shortName} · ${formatCoordLabel(loc.lat, loc.lon)}`;

  const showLines = areConstellationsVisible();
  syncToggleRow(constellationsBtn, showLines);

  cityButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.cityId === activeCityId);
  });
}

function syncToggleRow(btn, isOn) {
  btn.classList.toggle('is-on', isOn);
  const stateEl = btn.querySelector('.toggle-state');
  if (stateEl) {
    stateEl.textContent = isOn ? '开' : '关';
  }
}

renderCityGrid();
syncSkyPanelUI();

let activeDrawerName = null; // 'control' | 'wish' | null

function openDrawer(name) {
  activeDrawerName = name;
  const controlOpen = name === 'control';
  const wishOpen = name === 'wish';
  const anyOpen = controlOpen || wishOpen;

  controlDrawer.classList.toggle('is-open', controlOpen);
  controlDrawer.setAttribute('aria-hidden', String(!controlOpen));
  drawerToggleBtn.classList.toggle('is-open', controlOpen);
  drawerToggleBtn.setAttribute('aria-expanded', String(controlOpen));

  wishDrawer.classList.toggle('is-open', wishOpen);
  wishDrawer.setAttribute('aria-hidden', String(!wishOpen));
  wishToggleBtn.classList.toggle('is-open', wishOpen);
  wishToggleBtn.setAttribute('aria-expanded', String(wishOpen));

  drawerBackdrop?.classList.toggle('is-open', anyOpen);
  drawerBackdrop?.setAttribute('aria-hidden', String(!anyOpen));
}

function setDrawerOpen(open) {
  openDrawer(open ? 'control' : null);
}

drawerToggleBtn.addEventListener('click', () => {
  openDrawer(activeDrawerName === 'control' ? null : 'control');
});

drawerCloseBtn.addEventListener('click', () => {
  openDrawer(null);
});

wishToggleBtn.addEventListener('click', () => {
  openDrawer(activeDrawerName === 'wish' ? null : 'wish');
});

wishCloseBtn.addEventListener('click', () => {
  openDrawer(null);
});

drawerBackdrop?.addEventListener('pointerdown', (event) => {
  event.stopPropagation();
});

drawerBackdrop?.addEventListener('click', () => {
  openDrawer(null);
});

// Smooth swipe-down gesture to dismiss mobile bottom sheets
function bindDrawerSwipe(drawerEl) {
  let swipeStartY = null;
  let swipeDeltaY = 0;
  const handle = drawerEl.querySelector('.drawer-handle');
  const header = drawerEl.querySelector('.drawer-header');

  function onStart(event) {
    if (!drawerEl.classList.contains('is-open')) return;
    if (window.innerWidth > 768) return;
    swipeStartY = event.touches[0].clientY;
    swipeDeltaY = 0;
    drawerEl.style.transition = 'none';
  }

  function onMove(event) {
    if (swipeStartY === null) return;
    const dy = event.touches[0].clientY - swipeStartY;
    if (dy > 0) {
      swipeDeltaY = dy;
      drawerEl.style.transform = `translateY(${dy}px)`;
      event.preventDefault();
    }
  }

  function onEnd() {
    if (swipeStartY === null) return;
    drawerEl.style.transition = '';
    drawerEl.style.transform = '';
    if (swipeDeltaY > 55) {
      openDrawer(null);
    }
    swipeStartY = null;
    swipeDeltaY = 0;
  }

  [handle, header].forEach((el) => {
    el?.addEventListener('touchstart', onStart, { passive: true });
    el?.addEventListener('touchmove', onMove, { passive: false });
    el?.addEventListener('touchend', onEnd);
    el?.addEventListener('touchcancel', onEnd);
  });
}

bindDrawerSwipe(controlDrawer);
bindDrawerSwipe(wishDrawer);

skyLocationBtn.addEventListener('click', () => {
  openDrawer('control');
});

// Close any open drawer when tapping/interacting directly with the 3D scene
renderer.domElement.addEventListener('pointerdown', () => {
  if (activeDrawerName !== null) {
    openDrawer(null);
  }
});

// ============================================================================
// Wish Wall & Greeting Card Modal
// ============================================================================
function formatWishTime(ms) {
  const diff = Math.max(0, Date.now() - ms);
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatCardDate(ms) {
  const d = new Date(ms || Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function padTwo(num) {
  return String(num).padStart(2, '0');
}

function hashThemeIndex(seedText) {
  let h = 0;
  const s = String(seedText || '');
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % POSTCARD_THEMES.length;
}

function openWishCard(wishOrIndex) {
  if (!wishCardModal) return;

  let wish = null;
  let index = -1;

  if (typeof wishOrIndex === 'number') {
    index = wishOrIndex;
    wish = currentWishes[index] || null;
  } else if (wishOrIndex && typeof wishOrIndex === 'object') {
    wish = wishOrIndex;
    index = currentWishes.findIndex(
      (item) => item.id === wish.id || (item.text === wish.text && item.createdAtMs === wish.createdAtMs)
    );
  }

  if (!wish) return;

  activeCardIndex = index;
  openDrawer(null);
  hideWishHoverTag();
  wishMeteors.clearHover();

  const theme = POSTCARD_THEMES[hashThemeIndex(wish.id || wish.text)];
  if (postcardMatEl) {
    postcardMatEl.dataset.theme = theme.id;
  }
  if (wishCardArtEl) {
    wishCardArtEl.src = theme.art;
    wishCardArtEl.alt = theme.alt;
  }

  if (wishCardTextEl) {
    wishCardTextEl.textContent = wish.text;
  }
  if (wishCardAuthorEl) {
    wishCardAuthorEl.textContent = wish.author || '匿名旅人';
  }
  if (wishCardTimeEl) {
    wishCardTimeEl.textContent = formatCardDate(wish.createdAtMs);
  }

  const total = Math.max(1, currentWishes.length);
  const displayIdx = index >= 0 ? index + 1 : 1;
  if (wishCardIndexEl) {
    wishCardIndexEl.textContent = `No. ${padTwo(displayIdx)} / ${padTwo(total)}`;
  }

  if (wishCardPrevBtn) {
    wishCardPrevBtn.disabled = total <= 1 || index <= 0;
  }
  if (wishCardNextBtn) {
    wishCardNextBtn.disabled = total <= 1 || index < 0 || index >= currentWishes.length - 1;
  }

  wishCardModal.classList.add('is-open');
  wishCardModal.setAttribute('aria-hidden', 'false');
  musicBox.playCardChime();
}

function closeWishCard() {
  if (!wishCardModal) return;
  wishCardModal.classList.remove('is-open');
  wishCardModal.setAttribute('aria-hidden', 'true');
  activeCardIndex = -1;
}

wishCardBackdrop?.addEventListener('click', closeWishCard);
wishCardCloseBtn?.addEventListener('click', closeWishCard);

wishCardPrevBtn?.addEventListener('click', () => {
  if (activeCardIndex > 0) {
    openWishCard(activeCardIndex - 1);
  }
});

wishCardNextBtn?.addEventListener('click', () => {
  if (activeCardIndex >= 0 && activeCardIndex < currentWishes.length - 1) {
    openWishCard(activeCardIndex + 1);
  }
});

wishCardWriteBtn?.addEventListener('click', () => {
  closeWishCard();
  openDrawer('wish');
  window.setTimeout(() => {
    wishTextInput?.focus();
  }, 240);
});

function renderWishList(wishes) {
  if (!wishListEl) return;
  wishListEl.textContent = '';

  if (!wishes || wishes.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'wish-empty';
    empty.textContent = '夜空还很安静，写下第一句冬夜愿望吧。';
    wishListEl.appendChild(empty);
    return;
  }

  for (const item of wishes) {
    const row = document.createElement('article');
    row.className = 'wish-item';
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.setAttribute('aria-label', `展开 ${item.author || '匿名旅人'} 的冬夜贺卡`);

    const textEl = document.createElement('p');
    textEl.className = 'wish-item-text';
    textEl.textContent = item.text;

    const metaEl = document.createElement('div');
    metaEl.className = 'wish-item-meta';

    const authorSpan = document.createElement('span');
    authorSpan.textContent = item.author || '匿名旅人';

    const timeSpan = document.createElement('span');
    timeSpan.textContent = formatWishTime(item.createdAtMs);

    metaEl.append(authorSpan, timeSpan);
    row.append(textEl, metaEl);
    row.addEventListener('click', () => openWishCard(item));
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openWishCard(item);
      }
    });
    wishListEl.appendChild(row);
  }
}

const wishService = createWishService({
  onStatusChange: ({ online, text }) => {
    wishStatusEl?.classList.toggle('is-online', Boolean(online));
    if (wishStatusTextEl) {
      wishStatusTextEl.textContent = text;
    }
  },
  onWishesChange: (wishes) => {
    currentWishes = Array.isArray(wishes) ? wishes : [];
    renderWishList(currentWishes);
    wishMeteors.setWishes(currentWishes);
  },
  onNewRemoteWish: (wish) => {
    wishMeteors.spawnHeroWish(wish);
    triggerWishStar();
  },
});

wishTextInput?.addEventListener('input', () => {
  const len = wishTextInput.value.length;
  if (wishCharCountEl) {
    wishCharCountEl.textContent = `${len} / 80`;
  }
});

wishForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!wishTextInput || !wishSubmitBtn) return;

  wishSubmitBtn.disabled = true;
  wishSubmitBtn.textContent = '放飞中…';

  const result = await wishService.submitWish({
    text: wishTextInput.value,
    author: wishAuthorInput?.value || '',
  });

  wishSubmitBtn.disabled = false;
  wishSubmitBtn.textContent = '放飞愿望';

  if (!result.ok) {
    showToast(result.error || '愿望提交失败');
    return;
  }

  wishTextInput.value = '';
  if (wishCharCountEl) {
    wishCharCountEl.textContent = '0 / 80';
  }

  triggerWishStar();
  if (result.wish) {
    wishMeteors.spawnHeroWish(result.wish);
  }

  if (window.innerWidth <= 768) {
    openDrawer(null);
  }

  showToast(
    result.mode === 'cloud'
      ? '愿望已同步至云端，轻点夜空流星可展开贺卡'
      : '愿望已留存，轻点夜空流星可展开贺卡'
  );
});

// ============================================================================
// Adjustable Wish Meteor Controls
// ============================================================================
function loadWishMeteorPrefs() {
  const defaults = { enabled: true, density: 0.65, intensity: 0.75 };
  try {
    const raw = localStorage.getItem(WISH_METEOR_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : defaults.enabled,
      density: Number.isFinite(parsed.density)
        ? Math.max(0, Math.min(1, parsed.density))
        : defaults.density,
      intensity: Number.isFinite(parsed.intensity)
        ? Math.max(0, Math.min(1, parsed.intensity))
        : defaults.intensity,
    };
  } catch {
    return defaults;
  }
}

function saveWishMeteorPrefs() {
  try {
    localStorage.setItem(
      WISH_METEOR_PREFS_KEY,
      JSON.stringify({
        enabled: wishMeteors.isEnabled(),
        density: wishMeteors.getDensity(),
        intensity: wishMeteors.getIntensity(),
      })
    );
  } catch {
    // Ignore storage restrictions
  }
}

function syncWishMeteorUI() {
  const on = wishMeteors.isEnabled();
  syncToggleRow(wishMeteorsBtn, on);

  const densityPct = Math.round(wishMeteors.getDensity() * 100);
  if (wishDensitySlider) wishDensitySlider.value = String(densityPct);
  if (wishDensityVal) wishDensityVal.textContent = `${densityPct}%`;

  const intensityPct = Math.round(wishMeteors.getIntensity() * 100);
  if (wishIntensitySlider) wishIntensitySlider.value = String(intensityPct);
  if (wishIntensityVal) wishIntensityVal.textContent = `${intensityPct}%`;
}

const initialMeteorPrefs = loadWishMeteorPrefs();
wishMeteors.setEnabled(initialMeteorPrefs.enabled);
wishMeteors.setDensity(initialMeteorPrefs.density);
wishMeteors.setIntensity(initialMeteorPrefs.intensity);
syncWishMeteorUI();

wishMeteorsBtn?.addEventListener('click', () => {
  const next = !wishMeteors.isEnabled();
  wishMeteors.setEnabled(next);
  saveWishMeteorPrefs();
  syncWishMeteorUI();
  showToast(next ? '已开启心愿流星雨' : '已暂停心愿流星雨');
});

wishDensitySlider?.addEventListener('input', () => {
  const val01 = Number(wishDensitySlider.value) / 100;
  wishMeteors.setDensity(val01);
  if (wishDensityVal) wishDensityVal.textContent = `${wishDensitySlider.value}%`;
  saveWishMeteorPrefs();
});

wishIntensitySlider?.addEventListener('input', () => {
  const val01 = Number(wishIntensitySlider.value) / 100;
  wishMeteors.setIntensity(val01);
  if (wishIntensityVal) wishIntensityVal.textContent = `${wishIntensitySlider.value}%`;
  saveWishMeteorPrefs();
});

function handleTriggerShower() {
  if (!wishMeteors.isEnabled()) {
    wishMeteors.setEnabled(true);
    saveWishMeteorPrefs();
    syncWishMeteorUI();
  }
  const ok = wishMeteors.triggerShower(3);
  if (!ok) {
    showToast('夜空还没有祝福，先写下第一句冬夜愿望吧');
    openDrawer('wish');
    window.setTimeout(() => wishTextInput?.focus(), 220);
    return;
  }
  if (window.innerWidth <= 768 || activeDrawerName === 'wish') {
    openDrawer(null);
  }
  showToast('心愿流星雨正在坠落，轻点流星可拆阅贺卡');
}

triggerShowerBtn?.addEventListener('click', handleTriggerShower);
wishDrawerShowerBtn?.addEventListener('click', handleTriggerShower);
wishDrawerTuneBtn?.addEventListener('click', () => {
  openDrawer('control');
});

lightModeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.mode;
    const next = fairyLights.setMode(mode);
    syncAtmosphereUI();
    showToast(`灯串切换为：${next.label}`);
  });
});

skyDarknessSlider.addEventListener('input', () => {
  const value01 = Number(skyDarknessSlider.value) / 100;
  setSkyDarkness(value01);
  skyDarknessVal.textContent = `${skyDarknessSlider.value}%`;
  try {
    localStorage.setItem(DARKNESS_STORAGE_KEY, String(value01));
  } catch {
    // Ignore storage errors
  }
});

geolocateBtn.addEventListener('click', () => {
  if (!navigator.geolocation) {
    showToast('当前浏览器不支持定位，可在下方选择城市');
    return;
  }

  geolocateBtn.disabled = true;
  geolocateBtn.textContent = '正在获取坐标…';

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      // Round coordinates to 1 decimal place (~11 km) for user privacy
      const lat = Math.round(pos.coords.latitude * 10) / 10;
      const lon = Math.round(pos.coords.longitude * 10) / 10;

      activeCityId = 'custom-gps';
      setSkyLocation({ lat, lon, name: '当前位置' });
      syncSkyPanelUI();

      geolocateBtn.disabled = false;
      geolocateBtn.textContent = '定位此刻头顶星空';
      showToast('已同步你此刻头顶的真实星空');
    },
    () => {
      geolocateBtn.disabled = false;
      geolocateBtn.textContent = '定位此刻头顶星空';
      showToast('未获取到定位权限，可在下方选择城市观星');
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
  );
});

constellationsBtn.addEventListener('click', () => {
  const next = !areConstellationsVisible();
  setConstellationsVisible(next);
  syncSkyPanelUI();
  showToast(next ? '已显示真实星座连线与方位标' : '已隐藏星座连线');
});

// ============================================================================
// Polar Aurora Controls
// ============================================================================
function loadAuroraPrefs() {
  const defaults = { enabled: true, intensity: 0.75 };
  try {
    const raw = localStorage.getItem(AURORA_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : defaults.enabled,
      intensity: Number.isFinite(parsed.intensity)
        ? Math.max(0, Math.min(1, parsed.intensity))
        : defaults.intensity,
    };
  } catch {
    return defaults;
  }
}

function saveAuroraPrefs() {
  try {
    localStorage.setItem(
      AURORA_PREFS_KEY,
      JSON.stringify({
        enabled: isAuroraEnabled(),
        intensity: getAuroraIntensity(),
      })
    );
  } catch {
    // Ignore storage restrictions
  }
}

function syncAuroraUI() {
  syncToggleRow(auroraBtn, isAuroraEnabled());
  const pct = Math.round(getAuroraIntensity() * 100);
  if (auroraIntensitySlider) auroraIntensitySlider.value = String(pct);
  if (auroraIntensityVal) auroraIntensityVal.textContent = `${pct}%`;
}

const initialAuroraPrefs = loadAuroraPrefs();
setAuroraEnabled(initialAuroraPrefs.enabled);
setAuroraIntensity(initialAuroraPrefs.intensity);
syncAuroraUI();

auroraBtn?.addEventListener('click', () => {
  const next = setAuroraEnabled(!isAuroraEnabled());
  saveAuroraPrefs();
  syncAuroraUI();
  showToast(next ? '已开启极光天幕' : '已收起极光天幕');
});

auroraIntensitySlider?.addEventListener('input', () => {
  const val01 = Number(auroraIntensitySlider.value) / 100;
  setAuroraIntensity(val01);
  if (auroraIntensityVal) auroraIntensityVal.textContent = `${auroraIntensitySlider.value}%`;
  saveAuroraPrefs();
});

function syncRemoveModeUI() {
  const active = interaction.isRemoveMode();
  removeModeBtn.classList.toggle('is-remove-active', active);
  removeModeBtn.textContent = active ? '完成取下' : '取下';

  if (active) {
    activeOrnamentLabel.textContent = '取下模式 · 轻点树上挂件';
    activeOrnamentLabel.classList.add('is-remove-caption');
  } else {
    const config = getOrnamentConfig(interaction.getSelectedType());
    activeOrnamentLabel.textContent = config.name;
    activeOrnamentLabel.classList.remove('is-remove-caption');
  }
}

// Render boxless 3D miniature ornament picker from ORNAMENT_CATALOG
function renderOrnamentPicker() {
  const buttons = [];
  const thumbnails = renderOrnamentThumbnails(ORNAMENT_CATALOG);

  ORNAMENT_CATALOG.forEach((item, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ornament-obj-btn';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-label', item.name);
    btn.title = item.name;
    btn.dataset.ornamentId = item.id;

    const thumbUrl = thumbnails.get(item.id);
    if (thumbUrl) {
      const img = document.createElement('img');
      img.className = 'ornament-thumb';
      img.src = thumbUrl;
      img.alt = '';
      img.draggable = false;
      btn.appendChild(img);
    } else {
      const fallback = document.createElement('span');
      fallback.className = 'bead-fallback';
      fallback.style.setProperty('--bead-color', item.swatch);
      btn.appendChild(fallback);
    }

    const isSelected = index === 0;
    btn.classList.toggle('is-active', isSelected);
    btn.setAttribute('aria-checked', String(isSelected));

    btn.addEventListener('click', () => {
      interaction.setSelectedType(item.id);
      if (interaction.isRemoveMode()) {
        interaction.setRemoveMode(false);
      }
      buttons.forEach((other) => {
        const active = other === btn;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-checked', String(active));
      });
      syncRemoveModeUI();
    });

    buttons.push(btn);
    pickerEl.appendChild(btn);
  });
}

renderOrnamentPicker();
syncRemoveModeUI();

function syncAtmosphereUI() {
  const lightMode = fairyLights.getMode();
  lightModeButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.mode === lightMode);
  });

  syncToggleRow(snowBtn, snow.isEnabled());
  syncToggleRow(autoRotateBtn, isAutoRotate());
  musicBtn.classList.toggle('is-on', musicBox.isEnabled());
}

syncAtmosphereUI();

snowBtn.addEventListener('click', () => {
  const next = !snow.isEnabled();
  snow.setEnabled(next);
  syncAtmosphereUI();
  showToast(next ? '已开启漫天飘雪' : '已暂停飘雪');
});

autoRotateBtn.addEventListener('click', () => {
  const next = !isAutoRotate();
  setAutoRotate(next);
  syncAtmosphereUI();
  showToast(next ? '已开启自动环视' : '已关闭自动环视');
});

musicBtn.addEventListener('click', async () => {
  const next = await musicBox.toggle();
  syncAtmosphereUI();
  showToast(next ? '已开启圣诞八音盒' : '已暂停八音盒');
});

async function handleShare() {
  const shareUrl = encodeTreeShareUrl({
    lightMode: fairyLights.getMode(),
    snowEnabled: snow.isEnabled(),
    skyDarkness: getSkyDarkness(),
    ornaments: interaction.exportOrnaments(),
  });
  window.history.replaceState(null, '', shareUrl);

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      showToast('专属分享链接已复制，发给朋友即可看到你的圣诞树');
      return;
    }
  } catch {
    // Fallback below if clipboard permission is unavailable
  }
  showToast('链接已更新至地址栏，可直接复制分享');
}

function handleScreenshot() {
  captureScreenshot();
  showToast('已保存当前画面留影');
}

shareBtn?.addEventListener('click', handleShare);
drawerShareBtn?.addEventListener('click', handleShare);
screenshotBtn?.addEventListener('click', handleScreenshot);
drawerScreenshotBtn?.addEventListener('click', handleScreenshot);

function toggleCleanMode(forceHidden) {
  const next =
    typeof forceHidden === 'boolean'
      ? forceHidden
      : !document.body.classList.contains('ui-hidden');
  if (next) {
    setDrawerOpen(false);
    closeWishCard();
    hideWishHoverTag();
  }
  document.body.classList.toggle('ui-hidden', next);
}

hideUiBtn.addEventListener('click', () => {
  toggleCleanMode(true);
});

showUiBtn.addEventListener('click', () => {
  toggleCleanMode(false);
});

removeModeBtn.addEventListener('click', () => {
  const next = !interaction.isRemoveMode();
  interaction.setRemoveMode(next);
  syncRemoveModeUI();
  showToast(next ? '轻点树上挂件即可取下' : '已切回装扮模式');
});

undoBtn.addEventListener('click', () => {
  interaction.undo();
});

clearBtn.addEventListener('click', () => {
  interaction.clearAll();
});

resetViewBtn.addEventListener('click', () => {
  resetView();
  showToast('已回到初始视角');
});

window.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    interaction.undo();
  } else if (event.key === 'Escape') {
    if (isCardOpen()) {
      closeWishCard();
    } else if (activeDrawerName !== null) {
      openDrawer(null);
    }
  } else if (isCardOpen() && event.key === 'ArrowLeft') {
    if (activeCardIndex > 0) {
      openWishCard(activeCardIndex - 1);
    }
  } else if (isCardOpen() && event.key === 'ArrowRight') {
    if (activeCardIndex >= 0 && activeCardIndex < currentWishes.length - 1) {
      openWishCard(activeCardIndex + 1);
    }
  } else if (
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    event.key.toLowerCase() === 'h' &&
    document.activeElement?.tagName !== 'TEXTAREA' &&
    document.activeElement?.tagName !== 'INPUT'
  ) {
    toggleCleanMode();
  }
});

// Main animation loop
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  topStar.rotation.y += dt * 0.45;
  updateScene(dt, elapsed);
  wishMeteors.update(dt, elapsed);
  fairyLights.update(elapsed);
  snow.update(dt, elapsed);
  interaction.update(dt);
  controls.update();
  renderFrame();
}

animate();
