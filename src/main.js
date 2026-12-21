import * as THREE from 'three';
import { createScene } from './scene.js';
import { createChristmasTree } from './tree.js';
import { createFairyLights } from './lights.js';
import { createSnowSystem } from './snow.js';
import { createMusicBox } from './audio.js';
import { createWishService } from './wishes.js';
import {
  getOrCreateClientHex,
  loadSavedIdentity,
  validateAndNormalizeName,
  createIdentityModal,
} from './identity.js';
import { createWishMeteorSystem } from './wishMeteors.js';
import { createGreetingCard } from './greetingCard.js';
import { createSharePosterModal } from './shareCard.js';
import { createFlipbookModal } from './flipbook3d.js';
import { createFrostWindow } from './frostWindow.js';
import { getSeasonalCountdown } from './seasonal.js';
import { CITY_PRESETS, formatCoordLabel } from './starCatalog.js';
import {
  cleanCityDisplayName,
  findKnownCityByName,
  detectLocationByGps,
  silentStartupLocate,
  loadSavedLocation,
  saveLocation,
} from './geolocation.js';
import { decodeTreeShareHash } from './share.js';
import { ORNAMENT_CATALOG, getOrnamentConfig } from './ornaments.js';
import { renderOrnamentThumbnails } from './ornamentPreview.js';
import { setupOrnamentInteraction } from './interaction.js';

const DARKNESS_STORAGE_KEY = 'ncuaix_sky_darkness_v1';
const WISH_METEOR_PREFS_KEY = 'ncuaix_wish_meteor_prefs_v1';
const AURORA_PREFS_KEY = 'ncuaix_aurora_prefs_v1';
const METEOR_GUIDE_SEEN_KEY = 'ncuaix_meteor_guide_seen_v1';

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
const wishDrawerTitleEl = document.getElementById('wish-drawer-title');
const wishStatusEl = document.getElementById('wish-status');
const wishStatusTextEl = wishStatusEl?.querySelector('.wish-status-text');
const wishFilterTabsEl = document.getElementById('wish-filter-tabs');
const wishFilterTabBtns = Array.from(document.querySelectorAll('#wish-filter-tabs .wish-tab'));
const wishPrivacyCaptionEl = document.getElementById('wish-privacy-caption');
const wishForm = document.getElementById('wish-form');
const wishTextInput = document.getElementById('wish-text');
const wishAuthorInput = document.getElementById('wish-author');
const wishCharCountEl = document.getElementById('wish-char-count');
const wishSubmitBtn = document.getElementById('btn-wish-submit');
const wishListEl = document.getElementById('wish-list');
const wishDrawerPosterBtn = document.getElementById('btn-wish-drawer-poster');
const wishDrawerBookBtn = document.getElementById('btn-wish-drawer-book');
const wishDrawerShowerBtn = document.getElementById('btn-wish-drawer-shower');
const wishDrawerTuneBtn = document.getElementById('btn-wish-drawer-tune');

const wishHoverTag = document.getElementById('wish-hover-tag');
const wishCardModal = document.getElementById('wish-card-modal');
const flipbookModal = document.getElementById('flipbook-modal');
const sharePosterModal = document.getElementById('share-poster-modal');
const flipbookBtn = document.getElementById('btn-flipbook');
const frostWindowBtn = document.getElementById('btn-frost-window');
const trayFrostBtn = document.getElementById('btn-tray-frost');
const frostCanvasEl = document.getElementById('frost-window-canvas');
const frostBarEl = document.getElementById('frost-window-bar');
const skySeasonalText = document.getElementById('sky-seasonal-text');
const identityBadgeBtn = document.getElementById('btn-identity-badge');
const identityModalEl = document.getElementById('identity-modal');
const visitorBannerEl = document.getElementById('visitor-banner');
const visitorBannerTextEl = document.getElementById('visitor-banner-text');
const visitorWriteBtn = document.getElementById('btn-visitor-write');
const visitorGoMineBtn = document.getElementById('btn-visitor-go-mine');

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
const meteorGuideEl = document.getElementById('meteor-guide');
const guideWriteBtn = document.getElementById('btn-guide-write');
const guideCloseBtn = document.getElementById('btn-guide-close');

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
  gestureHintEl.textContent = '单指环视 · 轻点松枝挂饰 · 点流星拆贺卡/许愿';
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

const { treeGroup, foliageMeshes, topStar, storybookProp } = createChristmasTree();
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

const clientHex = getOrCreateClientHex();
let myIdentity = loadSavedIdentity();
let visitingOwner = null; // { name, normName, nameHex, treeData } | null
let activeWishFilter = 'all'; // 'all' | 'received' | 'sent'
let visitorTotalWishCount = 0;

let currentWishes = [];

if (skySeasonalText) {
  skySeasonalText.textContent = getSeasonalCountdown().shortLabel;
}

const storybookRaycaster = new THREE.Raycaster();
const storybookPointer = new THREE.Vector2();

function hitTestStorybookProp(event) {
  if (!event || !storybookProp?.hitMesh) return false;
  const rect = renderer.domElement.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;
  storybookPointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  storybookPointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  storybookRaycaster.setFromCamera(storybookPointer, camera);
  return storybookRaycaster.intersectObject(storybookProp.hitMesh, false).length > 0;
}

function hideWishHoverTag() {
  wishHoverTag?.classList.remove('is-visible');
}

function syncMainControlsEnabled() {
  controls.enabled =
    !greetingCard.isOpen() &&
    !sharePoster.isOpen() &&
    !flipbook.isOpen() &&
    !frostWindow.isEnabled() &&
    !identityModal.isOpen();
}

const frostWindow = createFrostWindow({
  canvasEl: frostCanvasEl,
  barEl: frostBarEl,
  captureSceneCanvas: () => {
    renderFrame();
    return renderer.domElement;
  },
  onNotify: showToast,
  onOpenChange: (enabled) => {
    document.body.classList.toggle('frost-active', enabled);
    if (frostWindowBtn) syncToggleRow(frostWindowBtn, enabled);
    if (enabled) {
      openDrawer(null);
      greetingCard.close();
      sharePoster.close();
      flipbook.close();
      hideWishHoverTag();
      wishMeteors.clearHover();
      storybookProp?.setHighlighted(false);
    }
    syncMainControlsEnabled();
  },
});

const flipbook = createFlipbookModal({
  modalEl: flipbookModal,
  getBookContext: () => {
    const loc = getSkyLocation();
    return {
      cityName: loc.name,
      lat: loc.lat,
      lon: loc.lon,
      coordLabel: formatCoordLabel(loc.lat, loc.lon),
      ornamentCount: interaction.exportOrnaments().length,
      lightMode: fairyLights.getMode(),
      ownerTitle: visitingOwner
        ? `${visitingOwner.name} 的树`
        : myIdentity
          ? `${myIdentity.name} 的专属绘本`
          : '',
      isVisitorMode: Boolean(visitingOwner),
    };
  },
  onOpenChange: (open) => {
    if (open) {
      openDrawer(null);
      greetingCard.close();
      sharePoster.close();
      frostWindow.setEnabled(false);
      hideWishHoverTag();
      wishMeteors.clearHover();
      storybookProp?.setHighlighted(false);
    }
    syncMainControlsEnabled();
  },
  onRequestWrite: () => {
    openDrawer('wish');
    window.setTimeout(() => wishTextInput?.focus(), 240);
  },
  onPageTurnSound: () => musicBox.playPageTurn(),
});

const sharePoster = createSharePosterModal({
  modalEl: sharePosterModal,
  captureSceneCanvas: () => {
    renderFrame();
    return renderer.domElement;
  },
  getSharePayload: () => ({
    lightMode: fairyLights.getMode(),
    snowEnabled: snow.isEnabled(),
    skyDarkness: getSkyDarkness(),
    ornaments: interaction.exportOrnaments(),
  }),
  getTreeMeta: () => ({
    ownerName: myIdentity?.name || '',
    ornamentCount: interaction.exportOrnaments().length,
    cityName: getSkyLocation().name,
    latestWishAuthor: currentWishes[0]?.author || '',
  }),
  onCityChange: (typedName) => {
    userManuallyChangedLocation = true;
    const clean = cleanCityDisplayName(typedName);
    if (!clean) return;
    const known = findKnownCityByName(clean);
    if (known) {
      const matchedPreset = CITY_PRESETS.find((c) => cleanCityDisplayName(c.name) === known.name);
      activeCityId = matchedPreset ? matchedPreset.id : 'custom-manual';
      applyResolvedLocation({ ...known, source: 'manual' }, { persist: true });
    } else {
      const cur = getSkyLocation();
      activeCityId = 'custom-manual';
      applyResolvedLocation(
        { name: clean, lat: cur.lat, lon: cur.lon, source: 'manual' },
        { persist: true }
      );
    }
  },
  onRequestLocate: async () => {
    const res = await detectLocationByGps();
    if (!res.ok) {
      showToast(res.error || '未获取到定位权限，可手动输入所在地');
      return '';
    }
    userManuallyChangedLocation = true;
    const matchedPreset = CITY_PRESETS.find(
      (c) => cleanCityDisplayName(c.name) === res.location.name
    );
    activeCityId = matchedPreset ? matchedPreset.id : 'custom-gps';
    applyResolvedLocation(res.location, { persist: false });
    showToast(`已定位至「${res.location.name}」`);
    return res.location.name;
  },
  onNotify: showToast,
  onOpenChange: (open) => {
    if (open) {
      openDrawer(null);
      greetingCard.close();
      flipbook.close();
      frostWindow.setEnabled(false);
      hideWishHoverTag();
      wishMeteors.clearHover();
      storybookProp?.setHighlighted(false);
    }
    syncMainControlsEnabled();
  },
});

const greetingCard = createGreetingCard({
  modalEl: wishCardModal,
  onOpenChange: (open) => {
    if (open) {
      openDrawer(null);
      sharePoster.close();
      flipbook.close();
      frostWindow.setEnabled(false);
      hideWishHoverTag();
      wishMeteors.clearHover();
      storybookProp?.setHighlighted(false);
    }
    syncMainControlsEnabled();
  },
  onRequestWrite: () => {
    openDrawer('wish');
    window.setTimeout(() => {
      wishTextInput?.focus();
    }, 240);
  },
  onChime: () => musicBox.playCardChime(),
});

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
    if (!event || greetingCard.isOpen() || flipbook.isOpen() || frostWindow.isEnabled()) {
      wishMeteors.clearHover();
      storybookProp?.setHighlighted(false);
      hideWishHoverTag();
      return false;
    }
    const hit = wishMeteors.updateHover(event.clientX, event.clientY);
    if (hit) {
      storybookProp?.setHighlighted(false);
      if (wishHoverTag) {
        wishHoverTag.textContent = hit.wish
          ? `轻点拆阅 · ${hit.wish.author || '匿名旅人'}`
          : '轻点写下第一张冬夜贺卡';
        wishHoverTag.style.left = `${hit.screenX}px`;
        wishHoverTag.style.top = `${hit.screenY}px`;
        wishHoverTag.classList.add('is-visible');
      }
      return true;
    }
    if (hitTestStorybookProp(event)) {
      storybookProp?.setHighlighted(true);
      const anchor = storybookProp.getScreenAnchor(camera, renderer.domElement);
      if (wishHoverTag && anchor.visible) {
        wishHoverTag.textContent = '轻点翻阅 · 冬夜星愿绘本';
        wishHoverTag.style.left = `${anchor.screenX}px`;
        wishHoverTag.style.top = `${anchor.screenY}px`;
        wishHoverTag.classList.add('is-visible');
      }
      return true;
    }
    storybookProp?.setHighlighted(false);
    hideWishHoverTag();
    return false;
  },
  onCustomTap: (event) => {
    if (greetingCard.isOpen() || flipbook.isOpen() || frostWindow.isEnabled()) return true;
    const isTouch = event.pointerType === 'touch';
    const hitWish = wishMeteors.handleTap(event.clientX, event.clientY, isTouch);
    if (hitWish) {
      dismissMeteorGuide(true);
      if (hitWish.__empty) {
        showToast('夜空尚无祝福，来写下第一张冬夜贺卡吧');
        openDrawer('wish');
        window.setTimeout(() => wishTextInput?.focus(), 220);
        return true;
      }
      greetingCard.open(hitWish);
      return true;
    }
    if (hitTestStorybookProp(event)) {
      dismissMeteorGuide(true);
      flipbook.open();
      return true;
    }
    return false;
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

  if (sharedData && !sharedData.ownerName) {
  fairyLights.setMode(sharedData.lightMode);
  snow.setEnabled(sharedData.snowEnabled);
  initialDarkness = sharedData.skyDarkness;
  interaction.loadSharedOrnaments(sharedData.ornaments);
  showToast('已加载分享的圣诞树装扮');
}

setSkyDarkness(initialDarkness);

let activeCityId = CITY_PRESETS[0].id;
let userManuallyChangedLocation = false;
const cityButtons = [];

function applyResolvedLocation(loc, { persist = false } = {}) {
  if (!loc) return;
  const cleanName = cleanCityDisplayName(loc.name) || loc.name;
  const normalized = { name: cleanName, lat: loc.lat, lon: loc.lon, source: loc.source || 'manual' };
  const matchedPreset = CITY_PRESETS.find((c) => cleanCityDisplayName(c.name) === cleanName);
  if (matchedPreset) activeCityId = matchedPreset.id;
  setSkyLocation(normalized);
  if (persist) saveLocation(normalized);
  syncSkyPanelUI();
}

function renderCityGrid() {
  CITY_PRESETS.forEach((city) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'city-btn';
    btn.dataset.cityId = city.id;
    btn.textContent = city.name;
    btn.classList.toggle('is-active', city.id === activeCityId);

    btn.addEventListener('click', () => {
      userManuallyChangedLocation = true;
      activeCityId = city.id;
      const cleanName = cleanCityDisplayName(city.name);
      applyResolvedLocation(
        { name: cleanName, lat: city.lat, lon: city.lon, source: 'manual' },
        { persist: true }
      );
      showToast(`已切换至「${cleanName}」此刻星空`);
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
  const shortName = cleanCityDisplayName(loc.name) || loc.name;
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
const savedLoc = loadSavedLocation();
if (savedLoc) {
  applyResolvedLocation(savedLoc, { persist: false });
} else {
  syncSkyPanelUI();
  silentStartupLocate().then((res) => {
    if (res.ok && !userManuallyChangedLocation) {
      applyResolvedLocation(res.location, { persist: true });
    }
  });
}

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
  if (wishOpen) {
    dismissMeteorGuide(true);
  }
}

let meteorGuideShowTimer = null;
let meteorGuideHideTimer = null;

function dismissMeteorGuide(remember = true) {
  clearTimeout(meteorGuideShowTimer);
  clearTimeout(meteorGuideHideTimer);
  if (meteorGuideEl) {
    meteorGuideEl.classList.remove('is-visible');
    meteorGuideEl.setAttribute('aria-hidden', 'true');
  }
  if (remember) {
    try {
      localStorage.setItem(METEOR_GUIDE_SEEN_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
  }
}

function initMeteorGuide() {
  if (!meteorGuideEl) return;
  let alreadySeen = false;
  try {
    alreadySeen = localStorage.getItem(METEOR_GUIDE_SEEN_KEY) === '1';
  } catch {
    alreadySeen = false;
  }
  if (alreadySeen) return;

  meteorGuideShowTimer = window.setTimeout(() => {
    if (
      activeDrawerName !== null ||
      greetingCard.isOpen() ||
      document.body.classList.contains('ui-hidden')
    ) {
      return;
    }
    meteorGuideEl.classList.add('is-visible');
    meteorGuideEl.setAttribute('aria-hidden', 'false');
    meteorGuideHideTimer = window.setTimeout(() => {
      dismissMeteorGuide(true);
    }, 11000);
  }, 1200);
}

guideCloseBtn?.addEventListener('click', () => {
  dismissMeteorGuide(true);
});

guideWriteBtn?.addEventListener('click', () => {
  dismissMeteorGuide(true);
  openDrawer('wish');
  window.setTimeout(() => {
    wishTextInput?.focus();
  }, 240);
});

initMeteorGuide();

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
// Wish Wall List & Cloud Sync
// ============================================================================
function formatWishTime(ms) {
  const diff = Math.max(0, Date.now() - ms);
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getFilteredWishes(wishes) {
  if (visitingOwner) return wishes;
  if (activeWishFilter === 'received') return wishes.filter((w) => w.direction === 'received');
  if (activeWishFilter === 'sent') return wishes.filter((w) => w.direction === 'sent');
  return wishes;
}

function syncWishFilterTabs(wishes) {
  if (!wishFilterTabsEl) return;
  if (visitingOwner) {
    wishFilterTabsEl.hidden = true;
    return;
  }
  wishFilterTabsEl.hidden = false;
  const receivedCount = wishes.filter((w) => w.direction === 'received').length;
  const sentCount = wishes.filter((w) => w.direction === 'sent').length;
  wishFilterTabBtns.forEach((btn) => {
    const f = btn.dataset.filter;
    btn.classList.toggle('is-active', f === activeWishFilter);
    btn.setAttribute('aria-selected', String(f === activeWishFilter));
    if (f === 'all') btn.textContent = `全部专属 (${wishes.length})`;
    else if (f === 'received') btn.textContent = `写给我的 (${receivedCount})`;
    else if (f === 'sent') btn.textContent = `我写出的 (${sentCount})`;
  });
}

function renderWishList(wishes) {
  if (!wishListEl) return;
  wishListEl.textContent = '';

  syncWishFilterTabs(wishes);
  const filtered = getFilteredWishes(wishes);

  if (!filtered || filtered.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'wish-empty';
    if (visitingOwner) {
      empty.textContent = `你还没有给「${visitingOwner.name}」写过心愿，写下第一句只给 TA 看的祝福吧。`;
    } else if (!myIdentity) {
      empty.textContent = '先认领你的独一无二名字，即可拥有专属私密愿望墙。';
    } else if (activeWishFilter === 'received') {
      empty.textContent = '暂时还没有人给你投递心愿，点击顶栏「分享」把专属二维码发给朋友吧。';
    } else if (activeWishFilter === 'sent') {
      empty.textContent = '你还没有通过朋友的二维码给别人写过心愿。';
    } else {
      empty.textContent = '专属夜空还很安静，把二维码发给朋友收祝福，或给自己留一句冬夜心愿吧。';
    }
    wishListEl.appendChild(empty);
    return;
  }

  for (const item of filtered) {
    const row = document.createElement('article');
    row.className = 'wish-item';
    row.tabIndex = 0;
    const isSent = item.direction === 'sent';
    row.setAttribute(
      'role',
      'button'
    );
    row.setAttribute(
      'aria-label',
      isSent
        ? `展开我写给 ${item.toName || '好友'} 的冬夜贺卡`
        : `展开 ${item.author || '匿名旅人'} 写给我的冬夜贺卡`
    );

    const badgeEl = document.createElement('div');
    badgeEl.className = `wish-item-badge${isSent ? ' is-sent' : ''}`;
    badgeEl.textContent = isSent
      ? `我写给 · ${item.toName || '好友'}`
      : `来自 · ${item.author || '匿名旅人'}`;

    const textEl = document.createElement('p');
    textEl.className = 'wish-item-text';
    textEl.textContent = item.text;

    const metaEl = document.createElement('div');
    metaEl.className = 'wish-item-meta';

    const authorSpan = document.createElement('span');
    authorSpan.textContent = isSent ? `署名：${item.author || '我'}` : `写给：${item.toName || myIdentity?.name || '我'}`;

    const timeSpan = document.createElement('span');
    timeSpan.textContent = formatWishTime(item.createdAtMs);

    metaEl.append(authorSpan, timeSpan);
    row.append(badgeEl, textEl, metaEl);
    row.addEventListener('click', () => greetingCard.open(item));
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        greetingCard.open(item);
      }
    });
    wishListEl.appendChild(row);
  }
}

wishFilterTabBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    activeWishFilter = btn.dataset.filter || 'all';
    renderWishList(currentWishes);
  });
});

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
    greetingCard.setWishes(currentWishes);
    flipbook.setWishes(currentWishes);
  },
  onNewRemoteWish: (wish) => {
    wishMeteors.spawnHeroWish(wish);
    triggerWishStar();
    showToast(`收到「${wish.author || '好友'}」写给你的冬夜心愿`);
  },
  onMetaChange: ({ targetTotalCount }) => {
    if (typeof targetTotalCount === 'number') {
      visitorTotalWishCount = targetTotalCount;
      updateVisitorBannerText();
    }
  },
});

const identityModal = createIdentityModal({
  modalEl: identityModalEl,
  wishService,
  onOpenChange: (open) => {
    if (open) {
      openDrawer(null);
      greetingCard.close();
      sharePoster.close();
      flipbook.close();
      frostWindow.setEnabled(false);
      hideWishHoverTag();
      wishMeteors.clearHover();
      storybookProp?.setHighlighted(false);
    }
    syncMainControlsEnabled();
  },
  onIdentityConfirmed: (profile, mode) => {
    myIdentity = profile;
    // Clear foreign tree hash when claiming/entering own tree from direct flow
    if (window.location.hash && !visitingOwner) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    applyRouteAndIdentityState({ skipAutoModal: true });
    showToast(
      mode === 'claim'
        ? `已认领专属圣诞树「${profile.name}」`
        : `欢迎回到「${profile.name}」的专属圣诞树`
    );
  },
});

function updateVisitorBannerText() {
  if (!visitingOwner || !visitorBannerTextEl) return;
  const countSuffix =
    visitorTotalWishCount > 0 ? ` · 已有 ${visitorTotalWishCount} 份祝福封存` : '';
  visitorBannerTextEl.textContent = `正在拜访「${visitingOwner.name}」的圣诞树${countSuffix}`;
}

function clearShareHash() {
  if (window.location.hash) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  }
}

function applyRouteAndIdentityState({ skipAutoModal = false } = {}) {
  const parsedHash = decodeTreeShareHash(window.location.hash);
  let targetOwner = null;

  if (parsedHash?.ownerName) {
    const valid = validateAndNormalizeName(parsedHash.ownerName);
    if (valid.ok && (!myIdentity || valid.normName !== myIdentity.normName)) {
      targetOwner = {
        name: valid.displayName,
        normName: valid.normName,
        nameHex: valid.nameHex,
        treeData: parsedHash,
      };
    }
  }

  if (targetOwner) {
    // Visitor Mode: viewing someone else's exclusive QR link
    visitingOwner = targetOwner;
    visitorTotalWishCount = 0;
    document.body.classList.add('is-visitor-mode');
    dismissMeteorGuide(false);

    if (visitorBannerEl) visitorBannerEl.hidden = false;
    updateVisitorBannerText();
    if (visitorGoMineBtn) {
      visitorGoMineBtn.textContent = myIdentity ? `回到我的树（${myIdentity.name}）` : '创建/进入我的树';
    }
    if (identityBadgeBtn) {
      identityBadgeBtn.textContent = myIdentity ? `我的树 · ${myIdentity.name}` : '认领专属圣诞树';
    }

    fairyLights.setMode(targetOwner.treeData.lightMode);
    snow.setEnabled(targetOwner.treeData.snowEnabled);
    setSkyDarkness(targetOwner.treeData.skyDarkness);
    syncAtmosphereUI();
    syncSkyPanelUI();

    interaction.setOwnerScope(null, { visitorOrnaments: targetOwner.treeData.ornaments });
    wishToggleBtn.textContent = '送祝福';
    if (wishDrawerTitleEl) wishDrawerTitleEl.textContent = `写给「${targetOwner.name}」的心愿`;
    if (wishTextInput) {
      wishTextInput.placeholder = `写下一句只给「${targetOwner.name}」的冬夜心愿（仅你与树主可见）…`;
    }
    if (wishAuthorInput) {
      wishAuthorInput.value = myIdentity?.name || '';
    }
    if (wishPrivacyCaptionEl) {
      wishPrivacyCaptionEl.textContent = `这里仅显示你写给「${targetOwner.name}」的心愿，其他访客无法互看`;
    }

    wishService.setScope({
      mode: 'visitor',
      targetName: targetOwner.name,
      targetHex: targetOwner.nameHex,
      myIdentity,
      clientHex,
    });
    return;
  }

  // Owner Mode or Guest Mode
  visitingOwner = null;
  document.body.classList.remove('is-visitor-mode');
  if (visitorBannerEl) visitorBannerEl.hidden = true;

  if (myIdentity) {
    if (parsedHash?.ownerName) {
      clearShareHash();
    }
    if (identityBadgeBtn) identityBadgeBtn.textContent = `我的树 · ${myIdentity.name}`;
    wishToggleBtn.textContent = '许愿';
    if (wishDrawerTitleEl) wishDrawerTitleEl.textContent = `${myIdentity.name} 的愿望墙`;
    if (wishTextInput) {
      wishTextInput.placeholder = '写一句留给自己的冬夜心愿，或分享二维码收好友祝福…';
    }
    if (wishAuthorInput) {
      wishAuthorInput.value = myIdentity.name;
    }
    if (wishPrivacyCaptionEl) {
      wishPrivacyCaptionEl.textContent = '仅展示写给你的心愿与你写给他人的心愿，他人不可见';
    }

    interaction.setOwnerScope(myIdentity.nameHex);
    wishService.setScope({
      mode: 'owner',
      myIdentity,
      clientHex,
    });

    // If this device has no ornaments saved for this name, hydrate from owner's latest cloud snapshot
    wishService.fetchOwnerTreeSnapshot(myIdentity.nameHex).then((snap) => {
      if (!snap || visitingOwner || !myIdentity) return;
      if (snap.l) fairyLights.setMode(snap.l);
      if (typeof snap.s === 'number') snow.setEnabled(snap.s !== 0);
      if (typeof snap.d === 'number') setSkyDarkness(Math.max(0, Math.min(100, snap.d)) / 100);
      syncAtmosphereUI();
      syncSkyPanelUI();
      if (Array.isArray(snap.o)) {
        const mapped = snap.o
          .filter((t) => Array.isArray(t) && t.length >= 7)
          .map(([typeIdx, x, y, z, nx, ny, nz, spin = 0]) => {
            const cfg = ORNAMENT_CATALOG[typeIdx];
            if (!cfg) return null;
            return {
              type: cfg.id,
              position: [x, y, z],
              normal: [nx, ny, nz],
              spin,
              targetScale: cfg.defaultScale,
            };
          })
          .filter(Boolean);
        interaction.importCloudOrnamentsIfEmpty(mapped);
      }
    });
  } else {
    if (identityBadgeBtn) identityBadgeBtn.textContent = '认领专属圣诞树';
    wishToggleBtn.textContent = '许愿';
    if (wishDrawerTitleEl) wishDrawerTitleEl.textContent = '冬夜愿望墙';
    if (wishPrivacyCaptionEl) {
      wishPrivacyCaptionEl.textContent = '认领独一无二的名字后，拥有专属私密心愿墙';
    }

    interaction.setOwnerScope(null);
    wishService.setScope({ mode: 'guest', clientHex });

    if (!skipAutoModal && !sessionStorage.getItem('ncuaix_id_prompted_v1')) {
      sessionStorage.setItem('ncuaix_id_prompted_v1', '1');
      window.setTimeout(() => {
        if (!myIdentity && !visitingOwner && !identityModal.isOpen() && !greetingCard.isOpen()) {
          identityModal.open({
            initialMode: 'claim',
            reasonText: '先认领一个全网唯一的名字，创建只属于你的冬夜圣诞树与专属分享二维码',
          });
        }
      }, 900);
    }
  }
}

identityBadgeBtn?.addEventListener('click', () => {
  if (myIdentity) {
    identityModal.open({
      initialMode: 'enter',
      prefillName: myIdentity.name,
      reasonText: `当前正位于「${myIdentity.name}」的专属树。输入其他名字可切换，或切到「认领新名字」新建。`,
    });
  } else {
    identityModal.open({ initialMode: 'claim' });
  }
});

visitorWriteBtn?.addEventListener('click', () => {
  openDrawer('wish');
  window.setTimeout(() => wishTextInput?.focus(), 220);
});

visitorGoMineBtn?.addEventListener('click', () => {
  if (myIdentity) {
    clearShareHash();
    applyRouteAndIdentityState({ skipAutoModal: true });
    showToast(`已回到「${myIdentity.name}」的专属圣诞树`);
  } else {
    identityModal.open({
      initialMode: 'claim',
      reasonText: '创建或输入你的独一无二名字，进入属于你自己的圣诞树界面',
      onSuccess: () => {
        clearShareHash();
        applyRouteAndIdentityState({ skipAutoModal: true });
      },
    });
  }
});

window.addEventListener('hashchange', () => {
  applyRouteAndIdentityState({ skipAutoModal: true });
});

applyRouteAndIdentityState();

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
    if (result.code === 'NEED_IDENTITY') {
      openDrawer(null);
      identityModal.open({
        initialMode: 'claim',
        reasonText: '先认领你的独一无二名字，再写下专属冬夜心愿',
      });
      return;
    }
    showToast(result.error || '心愿提交失败');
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
    visitingOwner
      ? `已私密寄给「${visitingOwner.name}」，仅你与 TA 可见`
      : result.mode === 'cloud'
        ? '愿望已同步至你的专属云端'
        : '愿望已留存至你的专属空间'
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

geolocateBtn.addEventListener('click', async () => {
  geolocateBtn.disabled = true;
  geolocateBtn.textContent = '正在获取城市…';

  const res = await detectLocationByGps();
  geolocateBtn.disabled = false;
  geolocateBtn.textContent = '定位此刻头顶星空';

  if (!res.ok) {
    showToast(res.error || '未获取到定位权限，可在下方选择城市观星');
    return;
  }

  userManuallyChangedLocation = true;
  const matchedPreset = CITY_PRESETS.find(
    (c) => cleanCityDisplayName(c.name) === res.location.name
  );
  activeCityId = matchedPreset ? matchedPreset.id : 'custom-gps';
  applyResolvedLocation(res.location, { persist: false });
  showToast(`已定位至「${res.location.name}」此刻头顶星空`);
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
  syncToggleRow(musicBtn, musicBox.isEnabled());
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

function buildCompactOwnerSnapshot() {
  const typeIndexMap = new Map(ORNAMENT_CATALOG.map((item, idx) => [item.id, idx]));
  const o = interaction
    .exportOrnaments()
    .slice(0, 18)
    .map((item) => {
      const idx = typeIndexMap.get(item.type);
      if (idx === undefined) return null;
      return [
        idx,
        Math.round(item.position[0] * 100) / 100,
        Math.round(item.position[1] * 100) / 100,
        Math.round(item.position[2] * 100) / 100,
        Math.round(item.normal[0] * 100) / 100,
        Math.round(item.normal[1] * 100) / 100,
        Math.round(item.normal[2] * 100) / 100,
        Math.round((item.spin ?? 0) * 100) / 100,
      ];
    })
    .filter(Boolean);
  return {
    l: fairyLights.getMode(),
    s: snow.isEnabled() ? 1 : 0,
    d: Math.round(getSkyDarkness() * 100),
    o,
  };
}

function handleShare() {
  if (visitingOwner) {
    if (myIdentity) {
      clearShareHash();
      applyRouteAndIdentityState({ skipAutoModal: true });
      wishService.saveOwnerTreeSnapshot(myIdentity.nameHex, buildCompactOwnerSnapshot());
      sharePoster.open();
      showToast(`已切回「${myIdentity.name}」的树，正在生成你的专属分享二维码`);
    } else {
      identityModal.open({
        initialMode: 'claim',
        reasonText: '先认领你自己的独一无二名字，再生成属于你的专属分享二维码',
        onSuccess: () => {
          clearShareHash();
          applyRouteAndIdentityState({ skipAutoModal: true });
          if (myIdentity) {
            wishService.saveOwnerTreeSnapshot(myIdentity.nameHex, buildCompactOwnerSnapshot());
          }
          sharePoster.open();
        },
      });
    }
    return;
  }

  if (!myIdentity) {
    identityModal.open({
      initialMode: 'claim',
      reasonText: '先认领一个独一无二的名字，生成属于你的专属分享二维码',
      onSuccess: () => {
        if (myIdentity) {
          wishService.saveOwnerTreeSnapshot(myIdentity.nameHex, buildCompactOwnerSnapshot());
        }
        sharePoster.open();
      },
    });
    return;
  }

  wishService.saveOwnerTreeSnapshot(myIdentity.nameHex, buildCompactOwnerSnapshot());
  sharePoster.open();
}

function handleScreenshot() {
  captureScreenshot();
  showToast('已保存当前画面留影');
}

function handleToggleFrost() {
  const next = frostWindow.toggle();
  showToast(next ? '已凝结冬窗霜花，指尖滑动即可拭开' : '已推窗散去霜花');
}

shareBtn?.addEventListener('click', handleShare);
drawerShareBtn?.addEventListener('click', handleShare);
wishDrawerPosterBtn?.addEventListener('click', handleShare);
flipbookBtn?.addEventListener('click', () => flipbook.open());
wishDrawerBookBtn?.addEventListener('click', () => flipbook.open());
frostWindowBtn?.addEventListener('click', handleToggleFrost);
trayFrostBtn?.addEventListener('click', handleToggleFrost);
screenshotBtn?.addEventListener('click', handleScreenshot);
drawerScreenshotBtn?.addEventListener('click', handleScreenshot);

function toggleCleanMode(forceHidden) {
  const next =
    typeof forceHidden === 'boolean'
      ? forceHidden
      : !document.body.classList.contains('ui-hidden');
  if (next) {
    setDrawerOpen(false);
    greetingCard.close();
    sharePoster.close();
    flipbook.close();
    identityModal.close();
    hideWishHoverTag();
    dismissMeteorGuide(true);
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
    if (identityModal.isOpen()) {
      identityModal.close();
    } else if (sharePoster.isOpen()) {
      sharePoster.close();
    } else if (flipbook.isOpen()) {
      flipbook.close();
    } else if (greetingCard.isOpen()) {
      greetingCard.close();
    } else if (frostWindow.isEnabled()) {
      frostWindow.setEnabled(false);
    } else if (activeDrawerName !== null) {
      openDrawer(null);
    }
  } else if (flipbook.isOpen() && event.key === 'ArrowLeft') {
    flipbook.turnBy(-1);
  } else if (flipbook.isOpen() && event.key === 'ArrowRight') {
    flipbook.turnBy(1);
  } else if (greetingCard.isOpen() && event.key === 'ArrowLeft') {
    greetingCard.step(-1);
  } else if (greetingCard.isOpen() && event.key === 'ArrowRight') {
    greetingCard.step(1);
  } else if (
    greetingCard.isOpen() &&
    (event.key === ' ' || event.key === 'Enter') &&
    document.activeElement?.tagName !== 'BUTTON' &&
    document.activeElement?.tagName !== 'INPUT' &&
    document.activeElement?.tagName !== 'TEXTAREA'
  ) {
    event.preventDefault();
    greetingCard.toggleFold();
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
  storybookProp?.update(elapsed);
  updateScene(dt, elapsed);
  wishMeteors.update(dt, elapsed);
  fairyLights.update(elapsed);
  snow.update(dt, elapsed);
  interaction.update(dt);
  controls.update();
  renderFrame();
}

animate();

// Quietly prewarm the 3D greeting card engine while browser is idle after initial render
window.setTimeout(() => {
  const run = () => greetingCard.prewarm(currentWishes[0]);
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 2500 });
  } else {
    run();
  }
}, 2200);
