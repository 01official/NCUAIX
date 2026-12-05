import * as THREE from 'three';
import { createScene } from './scene.js';
import { createChristmasTree } from './tree.js';
import { createFairyLights } from './lights.js';
import { createSnowSystem } from './snow.js';
import { createMusicBox } from './audio.js';
import { CITY_PRESETS, formatCoordLabel } from './starCatalog.js';
import { encodeTreeShareUrl, decodeTreeShareHash } from './share.js';
import { ORNAMENT_CATALOG } from './ornaments.js';
import { setupOrnamentInteraction } from './interaction.js';

const DARKNESS_STORAGE_KEY = 'ncuaix_sky_darkness_v1';

const appContainer = document.getElementById('app');
const pickerEl = document.getElementById('ornament-picker');
const countEl = document.getElementById('ornament-count');
const mobileCountEl = document.getElementById('ornament-count-mobile');
const removeModeBtn = document.getElementById('btn-remove-mode');
const undoBtn = document.getElementById('btn-undo');
const clearBtn = document.getElementById('btn-clear');
const resetViewBtn = document.getElementById('btn-reset-view');

const lightModeBtn = document.getElementById('btn-light-mode');
const snowBtn = document.getElementById('btn-snow');
const autoRotateBtn = document.getElementById('btn-autorotate');
const musicBtn = document.getElementById('btn-music');
const shareBtn = document.getElementById('btn-share');
const screenshotBtn = document.getElementById('btn-screenshot');
const hideUiBtn = document.getElementById('btn-hide-ui');
const showUiBtn = document.getElementById('btn-show-ui');

const skyPanelEl = document.getElementById('sky-panel');
const hudTopRightEl = document.querySelector('.hud-top-right');
const mobileSkyBtn = document.getElementById('btn-mobile-sky');
const mobileAtmoBtn = document.getElementById('btn-mobile-atmo');
const mobileCleanBtn = document.getElementById('btn-mobile-clean');
const skyCollapseBtn = document.getElementById('btn-sky-collapse');
const skyDarknessSlider = document.getElementById('sky-darkness-slider');
const skyDarknessVal = document.getElementById('sky-darkness-val');
const skyLocationInfo = document.getElementById('sky-location-info');
const geolocateBtn = document.getElementById('btn-geolocate');
const cityPresetSelect = document.getElementById('city-preset');
const constellationsBtn = document.getElementById('btn-constellations');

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
const sharedData = decodeTreeShareHash(window.location.hash);

function updateCountUI(count) {
  const text = String(count);
  countEl.textContent = text;
  if (mobileCountEl) {
    mobileCountEl.textContent = text;
  }
  undoBtn.disabled = count === 0;
  clearBtn.disabled = count === 0;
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
});

// Restore saved sky darkness unless overridden by a shared URL
let initialDarkness = 0.72;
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
  showToast('已加载分享的圣诞树装扮 🎄');
}

setSkyDarkness(initialDarkness);

function syncSkyPanelUI() {
  const pct = Math.round(getSkyDarkness() * 100);
  skyDarknessSlider.value = String(pct);
  skyDarknessVal.textContent = `${pct}%`;

  const loc = getSkyLocation();
  skyLocationInfo.textContent = `📍 ${loc.name} · ${formatCoordLabel(loc.lat, loc.lon)}`;

  const showLines = areConstellationsVisible();
  constellationsBtn.textContent = showLines ? '✦ 星座连线：开' : '✦ 星座连线：关';
  constellationsBtn.classList.toggle('is-on', showLines);
}

function initCityPresets() {
  CITY_PRESETS.forEach((city) => {
    const option = document.createElement('option');
    option.value = city.id;
    option.textContent = city.name;
    cityPresetSelect.appendChild(option);
  });
  cityPresetSelect.value = CITY_PRESETS[0].id;
}

initCityPresets();
syncSkyPanelUI();

function closeMobileDrawers() {
  skyPanelEl.classList.remove('is-mobile-open');
  hudTopRightEl?.classList.remove('is-mobile-open');
  mobileSkyBtn?.classList.remove('is-active');
  mobileAtmoBtn?.classList.remove('is-active');
  mobileSkyBtn?.setAttribute('aria-expanded', 'false');
  mobileAtmoBtn?.setAttribute('aria-expanded', 'false');
}

mobileSkyBtn?.addEventListener('click', () => {
  const willOpen = !skyPanelEl.classList.contains('is-mobile-open');
  closeMobileDrawers();
  if (willOpen) {
    skyPanelEl.classList.add('is-mobile-open');
    mobileSkyBtn.classList.add('is-active');
    mobileSkyBtn.setAttribute('aria-expanded', 'true');
  }
});

mobileAtmoBtn?.addEventListener('click', () => {
  const willOpen = !hudTopRightEl?.classList.contains('is-mobile-open');
  closeMobileDrawers();
  if (willOpen && hudTopRightEl) {
    hudTopRightEl.classList.add('is-mobile-open');
    mobileAtmoBtn.classList.add('is-active');
    mobileAtmoBtn.setAttribute('aria-expanded', 'true');
  }
});

mobileCleanBtn?.addEventListener('click', () => {
  closeMobileDrawers();
  toggleCleanMode(true);
});

// Close any open mobile drawer when tapping/interacting with the 3D canvas
renderer.domElement.addEventListener('pointerdown', closeMobileDrawers);

skyCollapseBtn.addEventListener('click', () => {
  const collapsed = skyPanelEl.classList.toggle('is-collapsed');
  skyCollapseBtn.textContent = collapsed ? '展开' : '收起';
  skyCollapseBtn.setAttribute('aria-expanded', String(!collapsed));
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

cityPresetSelect.addEventListener('change', () => {
  const chosen = CITY_PRESETS.find((c) => c.id === cityPresetSelect.value);
  if (!chosen) return;
  setSkyLocation(chosen);
  syncSkyPanelUI();
  showToast(`已切换至「${chosen.name}」此刻真实星空 ✨`);
});

geolocateBtn.addEventListener('click', () => {
  if (!navigator.geolocation) {
    showToast('当前浏览器不支持定位，可在下拉框切换城市观星');
    return;
  }

  geolocateBtn.disabled = true;
  geolocateBtn.textContent = '📍 定位中…';

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      // Round coordinates to 1 decimal place (~11 km) for user privacy
      const lat = Math.round(pos.coords.latitude * 10) / 10;
      const lon = Math.round(pos.coords.longitude * 10) / 10;

      setSkyLocation({ lat, lon, name: '当前位置' });

      let customOption = cityPresetSelect.querySelector('option[value="custom-gps"]');
      if (!customOption) {
        customOption = document.createElement('option');
        customOption.value = 'custom-gps';
        customOption.textContent = '当前定位';
        cityPresetSelect.prepend(customOption);
      }
      cityPresetSelect.value = 'custom-gps';
      syncSkyPanelUI();

      geolocateBtn.disabled = false;
      geolocateBtn.textContent = '📍 定位我的星空';
      showToast('已根据你的位置同步此刻真实星空 ✨');
    },
    () => {
      geolocateBtn.disabled = false;
      geolocateBtn.textContent = '📍 定位我的星空';
      showToast('未获取到定位权限，可在下拉框切换城市观星');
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

function syncRemoveModeButton() {
  const active = interaction.isRemoveMode();
  removeModeBtn.classList.toggle('is-remove-active', active);
  removeModeBtn.textContent = active ? '移除中…' : '移除模式';
}

// Dynamically build the ornament picker from ORNAMENT_CATALOG
function renderOrnamentPicker() {
  const buttons = [];

  ORNAMENT_CATALOG.forEach((item, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ornament-btn';
    btn.setAttribute('role', 'radio');
    btn.dataset.ornamentId = item.id;

    const isSelected = index === 0;
    btn.classList.toggle('is-active', isSelected);
    btn.setAttribute('aria-checked', String(isSelected));

    const swatch = document.createElement('span');
    swatch.className = 'ornament-swatch';
    swatch.style.backgroundColor = item.swatch;
    swatch.style.color = item.swatch;

    const icon = document.createElement('span');
    icon.className = 'ornament-icon';
    icon.textContent = item.icon;

    const label = document.createElement('span');
    label.textContent = item.name;

    btn.append(swatch, icon, label);

    btn.addEventListener('click', () => {
      interaction.setSelectedType(item.id);
      if (interaction.isRemoveMode()) {
        interaction.setRemoveMode(false);
        syncRemoveModeButton();
      }
      buttons.forEach((other) => {
        const active = other === btn;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-checked', String(active));
      });
    });

    buttons.push(btn);
    pickerEl.appendChild(btn);
  });
}

renderOrnamentPicker();
syncRemoveModeButton();

function syncAtmosphereButtons() {
  const lightMode = fairyLights.getMode();
  const lightLabel = fairyLights.getModeLabel();
  lightModeBtn.textContent = lightMode === 'off' ? `💡 ${lightLabel}` : `✨ ${lightLabel}`;
  lightModeBtn.classList.toggle('is-on', lightMode !== 'off');

  const snowOn = snow.isEnabled();
  snowBtn.textContent = snowOn ? '❄️ 飘雪：开' : '❄️ 飘雪：关';
  snowBtn.classList.toggle('is-on', snowOn);

  const rotateOn = isAutoRotate();
  autoRotateBtn.textContent = rotateOn ? '🔄 自动旋转：开' : '🔄 自动旋转：关';
  autoRotateBtn.classList.toggle('is-on', rotateOn);

  const musicOn = musicBox.isEnabled();
  musicBtn.textContent = musicOn ? '🎵 八音盒：开' : '🎵 八音盒：关';
  musicBtn.classList.toggle('is-on', musicOn);
}

syncAtmosphereButtons();

lightModeBtn.addEventListener('click', () => {
  const next = fairyLights.cycleMode();
  syncAtmosphereButtons();
  showToast(`灯串切换为：${next.label}`);
});

snowBtn.addEventListener('click', () => {
  const next = !snow.isEnabled();
  snow.setEnabled(next);
  syncAtmosphereButtons();
  showToast(next ? '已开启漫天飘雪' : '已暂停飘雪');
});

autoRotateBtn.addEventListener('click', () => {
  const next = !isAutoRotate();
  setAutoRotate(next);
  syncAtmosphereButtons();
  showToast(next ? '已开启自动旋转' : '已关闭自动旋转');
});

musicBtn.addEventListener('click', async () => {
  const next = await musicBox.toggle();
  syncAtmosphereButtons();
  showToast(next ? '已开启圣诞八音盒 🎵' : '已暂停八音盒');
});

shareBtn.addEventListener('click', async () => {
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
      showToast('专属分享链接已复制，发给朋友即可看到你的圣诞树！');
      return;
    }
  } catch {
    // Fallback below if clipboard permission is unavailable
  }
  showToast('链接已更新至地址栏，可直接复制分享');
});

screenshotBtn.addEventListener('click', () => {
  captureScreenshot();
  showToast('已保存圣诞树高清截图');
});

function toggleCleanMode(forceHidden) {
  const next =
    typeof forceHidden === 'boolean'
      ? forceHidden
      : !document.body.classList.contains('ui-hidden');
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
  syncRemoveModeButton();
  showToast(next ? '点击树上任意挂件即可取下' : '已切回贴挂件模式');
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
  } else if (
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    event.key.toLowerCase() === 'h'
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

  topStar.rotation.y += dt * 0.6;
  updateScene(dt, elapsed);
  fairyLights.update(elapsed);
  snow.update(dt, elapsed);
  interaction.update(dt);
  controls.update();
  renderFrame();
}

animate();
