import * as THREE from 'three';
import {
  ORNAMENT_CATALOG,
  getOrnamentConfig,
  createOrnamentMesh,
} from './ornaments.js';

const STORAGE_KEY = 'ncuaix_christmas_tree_ornaments_v1';
const CLICK_MOVE_THRESHOLD_PX = 6;
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Set up Raycaster-based click-to-place ornament interaction on tree foliage,
 * with drag-vs-click disambiguation, hover indicator, surface-normal offset,
 * elastic pop-in animation, and localStorage persistence.
 */
export function setupOrnamentInteraction({
  renderer,
  camera,
  treeGroup,
  foliageMeshes,
  onCountChange,
  onNotify,
}) {
  const domElement = renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  const ornamentsGroup = new THREE.Group();
  ornamentsGroup.name = 'placed-ornaments';
  treeGroup.add(ornamentsGroup);

  const hoverIndicator = createHoverIndicator();
  hoverIndicator.visible = false;
  treeGroup.add(hoverIndicator);

  let selectedType = ORNAMENT_CATALOG[0].id;
  const placedRecords = []; // { id, type, position, normal, spin, targetScale, mesh }
  const activePopAnimations = []; // { mesh, targetScale, elapsed, duration }

  let isPointerDown = false;
  let downX = 0;
  let downY = 0;
  let downButton = 0;
  let hasMovedBeyondThreshold = false;

  // Restore saved ornaments on startup
  restoreFromStorage();

  function updatePointerCoords(event) {
    const rect = domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function raycastFoliage(event) {
    updatePointerCoords(event);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(foliageMeshes, false);
    return hits.length > 0 ? hits[0] : null;
  }

  function computeLocalHit(hit) {
    const worldNormal = hit.face.normal
      .clone()
      .transformDirection(hit.object.matrixWorld)
      .normalize();

    // Ensure world normal faces outward relative to the ray direction
    if (worldNormal.dot(raycaster.ray.direction) > 0) {
      worldNormal.negate();
    }

    const localPos = treeGroup.worldToLocal(hit.point.clone());
    const treeWorldQuat = new THREE.Quaternion();
    treeGroup.getWorldQuaternion(treeWorldQuat);
    const localNormal = worldNormal.clone().applyQuaternion(treeWorldQuat.invert()).normalize();

    return { localPos, localNormal };
  }

  function updateHoverState(event) {
    if (isPointerDown && hasMovedBeyondThreshold) {
      hideHover();
      return;
    }

    const hit = raycastFoliage(event);
    if (!hit) {
      hideHover();
      return;
    }

    const { localPos, localNormal } = computeLocalHit(hit);
    hoverIndicator.position.copy(localPos).addScaledVector(localNormal, 0.018);
    hoverIndicator.quaternion.setFromUnitVectors(Z_AXIS, localNormal);
    hoverIndicator.visible = true;
    domElement.classList.add('is-hovering-tree');
  }

  function hideHover() {
    hoverIndicator.visible = false;
    domElement.classList.remove('is-hovering-tree');
  }

  function onPointerDown(event) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    isPointerDown = true;
    downX = event.clientX;
    downY = event.clientY;
    downButton = event.button;
    hasMovedBeyondThreshold = false;
  }

  function onPointerMove(event) {
    if (isPointerDown) {
      const dist = Math.hypot(event.clientX - downX, event.clientY - downY);
      if (dist >= CLICK_MOVE_THRESHOLD_PX) {
        hasMovedBeyondThreshold = true;
      }
    }
    updateHoverState(event);
  }

  function onPointerUp(event) {
    if (!isPointerDown) return;
    isPointerDown = false;

    const dist = Math.hypot(event.clientX - downX, event.clientY - downY);
    const isPrimary = downButton === 0 || event.pointerType !== 'mouse';

    // Only place an ornament if it was a genuine click/tap, not an orbit drag
    if (isPrimary && !hasMovedBeyondThreshold && dist < CLICK_MOVE_THRESHOLD_PX) {
      const hit = raycastFoliage(event);
      if (hit) {
        const { localPos, localNormal } = computeLocalHit(hit);
        const config = getOrnamentConfig(selectedType);
        const offsetPos = localPos.clone().addScaledVector(localNormal, config.surfaceOffset);
        const spin = (Math.random() - 0.5) * 0.7;

        placeOrnamentRecord(
          {
            type: config.id,
            position: [offsetPos.x, offsetPos.y, offsetPos.z],
            normal: [localNormal.x, localNormal.y, localNormal.z],
            spin,
            targetScale: config.defaultScale,
          },
          true
        );

        saveToStorage();
        notifyCount();
      }
    }

    hasMovedBeyondThreshold = false;
    updateHoverState(event);
  }

  function onPointerLeave() {
    isPointerDown = false;
    hasMovedBeyondThreshold = false;
    hideHover();
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointerleave', onPointerLeave);

  function placeOrnamentRecord(data, animate) {
    const config = getOrnamentConfig(data.type);
    const mesh = createOrnamentMesh(config.id);

    const pos = new THREE.Vector3().fromArray(data.position);
    const normal = new THREE.Vector3().fromArray(data.normal).normalize();
    const targetScale = data.targetScale ?? config.defaultScale;

    mesh.position.copy(pos);

    if (config.alignToNormal) {
      mesh.quaternion.setFromUnitVectors(Z_AXIS, normal);
      mesh.rotateOnAxis(Z_AXIS, data.spin * 0.45);
    } else {
      // Hanging ornaments stay upright along Y, oriented outward around Y
      const yaw = Math.atan2(normal.x, normal.z);
      mesh.quaternion.setFromAxisAngle(Y_AXIS, yaw + data.spin);
    }

    if (animate) {
      mesh.scale.setScalar(0.01);
      activePopAnimations.push({
        mesh,
        targetScale,
        elapsed: 0,
        duration: 0.34,
      });
    } else {
      mesh.scale.setScalar(targetScale);
    }

    ornamentsGroup.add(mesh);
    placedRecords.push({
      type: config.id,
      position: data.position,
      normal: data.normal,
      spin: data.spin,
      targetScale,
      mesh,
    });
  }

  function saveToStorage() {
    try {
      const serialized = placedRecords.map((item) => ({
        type: item.type,
        position: item.position,
        normal: item.normal,
        spin: item.spin,
        targetScale: item.targetScale,
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serialized));
    } catch {
      // Ignore storage quota or private-mode errors gracefully
    }
  }

  function restoreFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        notifyCount();
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        notifyCount();
        return;
      }
      parsed.forEach((item) => {
        if (
          item &&
          typeof item.type === 'string' &&
          Array.isArray(item.position) &&
          item.position.length === 3 &&
          Array.isArray(item.normal) &&
          item.normal.length === 3
        ) {
          placeOrnamentRecord(
            {
              type: item.type,
              position: item.position,
              normal: item.normal,
              spin: typeof item.spin === 'number' ? item.spin : 0,
              targetScale: typeof item.targetScale === 'number' ? item.targetScale : 1,
            },
            false
          );
        }
      });
    } catch {
      // Ignore malformed stored state
    }
    notifyCount();
  }

  function notifyCount() {
    onCountChange?.(placedRecords.length);
  }

  function setSelectedType(typeId) {
    selectedType = getOrnamentConfig(typeId).id;
  }

  function getSelectedType() {
    return selectedType;
  }

  function undo() {
    if (placedRecords.length === 0) return false;
    const removed = placedRecords.pop();
    ornamentsGroup.remove(removed.mesh);
    disposeObjectResources(removed.mesh);
    saveToStorage();
    notifyCount();
    onNotify?.('已撤销上一个挂件');
    return true;
  }

  function clearAll() {
    if (placedRecords.length === 0) return false;
    while (placedRecords.length > 0) {
      const item = placedRecords.pop();
      ornamentsGroup.remove(item.mesh);
      disposeObjectResources(item.mesh);
    }
    activePopAnimations.length = 0;
    saveToStorage();
    notifyCount();
    onNotify?.('已清空树上的全部挂件');
    return true;
  }

  function getCount() {
    return placedRecords.length;
  }

  function update(dt) {
    if (hoverIndicator.visible) {
      const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.1;
      hoverIndicator.scale.setScalar(pulse);
    }

    for (let i = activePopAnimations.length - 1; i >= 0; i--) {
      const anim = activePopAnimations[i];
      anim.elapsed += dt;
      const t = Math.min(anim.elapsed / anim.duration, 1);
      // Elastic ease-out overshoot for tactile placement feel
      const eased = easeOutBack(t);
      anim.mesh.scale.setScalar(Math.max(0.01, anim.targetScale * eased));

      if (t >= 1) {
        anim.mesh.scale.setScalar(anim.targetScale);
        activePopAnimations.splice(i, 1);
      }
    }
  }

  function dispose() {
    domElement.removeEventListener('pointerdown', onPointerDown);
    domElement.removeEventListener('pointermove', onPointerMove);
    domElement.removeEventListener('pointerup', onPointerUp);
    domElement.removeEventListener('pointerleave', onPointerLeave);
    hideHover();
  }

  return {
    setSelectedType,
    getSelectedType,
    undo,
    clearAll,
    getCount,
    update,
    dispose,
  };
}

function createHoverIndicator() {
  const group = new THREE.Group();

  const ringGeo = new THREE.RingGeometry(0.055, 0.085, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf5c451,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);

  const dotGeo = new THREE.CircleGeometry(0.022, 16);
  const dotMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const dot = new THREE.Mesh(dotGeo, dotMat);

  group.add(ring, dot);
  return group;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function disposeObjectResources(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material?.dispose();
      }
    }
  });
}
