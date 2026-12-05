import * as THREE from 'three';
import { createScene } from './scene.js';
import { createChristmasTree } from './tree.js';
import { createFairyLights } from './lights.js';
import { createSnowSystem } from './snow.js';
import { createMusicBox } from './audio.js';
import { encodeTreeShareUrl, decodeTreeShareHash } from './share.js';
import { ORNAMENT_CATALOG } from './ornaments.js';
import { setupOrnamentInteraction } from './interaction.js';

const appContainer = document.getElementById('app');
const pickerEl = document.getElementById('ornament-picker');
const countEl = document.getElementById('ornament-count');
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
const toastEl = document.getElementById('toast');

let toastTimer = null;
function showToast(message) {
  if (!message) return;
  toastEl.textContent = message;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-visible');
  }, 2000);
}

const {
  scene,
  camera,
  renderer,
  controls,
  resetView,
  setAutoRotate,
  isAutoRotate,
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
  countEl.textContent = String(count);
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

if (sharedData) {
  fairyLights.setMode(sharedData.lightMode);
  snow.setEnabled(sharedData.snowEnabled);
  interaction.loadSharedOrnaments(sharedData.ornaments);
  showToast('已加载分享的圣诞树装扮 🎄');
}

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
