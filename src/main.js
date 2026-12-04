import * as THREE from 'three';
import { createScene } from './scene.js';
import { createChristmasTree } from './tree.js';
import { createFairyLights } from './lights.js';
import { createSnowSystem } from './snow.js';
import { ORNAMENT_CATALOG } from './ornaments.js';
import { setupOrnamentInteraction } from './interaction.js';

const appContainer = document.getElementById('app');
const pickerEl = document.getElementById('ornament-picker');
const countEl = document.getElementById('ornament-count');
const undoBtn = document.getElementById('btn-undo');
const clearBtn = document.getElementById('btn-clear');
const resetViewBtn = document.getElementById('btn-reset-view');

const lightModeBtn = document.getElementById('btn-light-mode');
const snowBtn = document.getElementById('btn-snow');
const autoRotateBtn = document.getElementById('btn-autorotate');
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
  }, 1800);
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
  onCountChange: updateCountUI,
  onNotify: showToast,
});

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
