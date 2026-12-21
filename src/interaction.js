import * as THREE from 'three';
import {
  ORNAMENT_CATALOG,
  getOrnamentConfig,
  createOrnamentMesh,
} from './ornaments.js';

const STORAGE_KEY = 'ncuaix_christmas_tree_ornaments_v1';
const CLICK_MOVE_THRESHOLD_MOUSE_PX = 6;
const CLICK_MOVE_THRESHOLD_TOUCH_PX = 12;
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Set up Raycaster-based ornament interaction on tree foliage & placed ornaments:
 * - Left-click foliage: place ornament aligned to surface normal
 * - Right-click ornament OR Remove Mode click: remove a single ornament
 * - Drag-vs-click disambiguation (< 6px)
 * - Elastic pop-in animation, localStorage persistence, and shared tree import/export
 */
export function setupOrnamentInteraction({
  renderer,
  camera,
  treeGroup,
  foliageMeshes,
  skipInitialRestore = false,
  onCountChange,
  onNotify,
  onPlace,
  onCheckCustomHover,
  onCustomTap,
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
  let removeMode = false;
  let hoveredRemoveRecord = null;

  const placedRecords = []; // { type, position, normal, spin, targetScale, mesh }
  const activePopAnimations = []; // { mesh, targetScale, elapsed, duration }

  const activePointers = new Set();
  let hadMultiTouch = false;
  let isPointerDown = false;
  let downX = 0;
  let downY = 0;
  let downButton = 0;
  let hasMovedBeyondThreshold = false;

  let activeStorageKey = STORAGE_KEY;
  let storageReadOnly = Boolean(skipInitialRestore);

  if (!skipInitialRestore) {
    restoreFromStorage();
  } else {
    notifyCount();
  }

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

  function raycastOrnaments(event) {
    if (ornamentsGroup.children.length === 0) return null;
    updatePointerCoords(event);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(ornamentsGroup.children, true);
    if (hits.length === 0) return null;

    let obj = hits[0].object;
    while (obj && obj.parent !== ornamentsGroup) {
      obj = obj.parent;
    }
    if (!obj) return null;
    return placedRecords.find((item) => item.mesh === obj) || null;
  }

  function computeLocalHit(hit) {
    const worldMatrix = new THREE.Matrix4().copy(hit.object.matrixWorld);
    if (hit.object.isInstancedMesh && typeof hit.instanceId === 'number') {
      const instanceMat = new THREE.Matrix4();
      hit.object.getMatrixAt(hit.instanceId, instanceMat);
      worldMatrix.multiply(instanceMat);
    }

    const worldNormal = hit.face.normal
      .clone()
      .transformDirection(worldMatrix)
      .normalize();

    if (worldNormal.dot(raycaster.ray.direction) > 0) {
      worldNormal.negate();
    }

    const localPos = treeGroup.worldToLocal(hit.point.clone());
    const treeWorldQuat = new THREE.Quaternion();
    treeGroup.getWorldQuaternion(treeWorldQuat);
    const faceLocalNormal = worldNormal.clone().applyQuaternion(treeWorldQuat.invert()).normalize();

    // Blend face normal with smooth radial outward tree-axis vector so ornaments
    // sit cleanly on lush overlapping pine needles without twisting sideways
    const radialHoriz = Math.hypot(localPos.x, localPos.z);
    const radialOutward = new THREE.Vector3(
      localPos.x,
      0.24 * Math.max(radialHoriz, 0.25),
      localPos.z
    ).normalize();
    const localNormal = radialOutward
      .multiplyScalar(0.75)
      .addScaledVector(faceLocalNormal, 0.25)
      .normalize();

    return { localPos, localNormal };
  }

  function clearRemoveHover() {
    if (hoveredRemoveRecord) {
      hoveredRemoveRecord.mesh.scale.setScalar(hoveredRemoveRecord.targetScale);
      hoveredRemoveRecord = null;
    }
    domElement.classList.remove('is-removing-ornament');
  }

  function hideHover() {
    hoverIndicator.visible = false;
    domElement.classList.remove('is-hovering-tree');
  }

  function updateHoverState(event) {
    if (isPointerDown && hasMovedBeyondThreshold) {
      hideHover();
      clearRemoveHover();
      domElement.classList.remove('is-hovering-wish');
      onCheckCustomHover?.(null);
      return;
    }

    if (onCheckCustomHover?.(event)) {
      hideHover();
      clearRemoveHover();
      domElement.classList.add('is-hovering-wish');
      return;
    }
    domElement.classList.remove('is-hovering-wish');

    if (removeMode) {
      hideHover();
      const targetRecord = raycastOrnaments(event);
      if (targetRecord !== hoveredRemoveRecord) {
        clearRemoveHover();
        if (targetRecord) {
          hoveredRemoveRecord = targetRecord;
          hoveredRemoveRecord.mesh.scale.setScalar(hoveredRemoveRecord.targetScale * 1.18);
          domElement.classList.add('is-removing-ornament');
        }
      }
      return;
    }

    clearRemoveHover();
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

  function removeSpecificRecord(record) {
    const index = placedRecords.indexOf(record);
    if (index === -1) return false;

    if (hoveredRemoveRecord === record) {
      hoveredRemoveRecord = null;
      domElement.classList.remove('is-removing-ornament');
    }

    for (let i = activePopAnimations.length - 1; i >= 0; i--) {
      if (activePopAnimations[i].mesh === record.mesh) {
        activePopAnimations.splice(i, 1);
      }
    }

    placedRecords.splice(index, 1);
    ornamentsGroup.remove(record.mesh);
    disposeObjectResources(record.mesh);
    saveToStorage();
    notifyCount();

    const config = getOrnamentConfig(record.type);
    onNotify?.(`已取下「${config.name}」`);
    return true;
  }

  function onPointerDown(event) {
    activePointers.add(event.pointerId);
    if (activePointers.size > 1) {
      // Multi-finger pinch/zoom: cancel any pending tap placement or removal
      hadMultiTouch = true;
      isPointerDown = false;
      hasMovedBeyondThreshold = true;
      hideHover();
      clearRemoveHover();
      return;
    }

    if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 2) return;
    hadMultiTouch = false;
    isPointerDown = true;
    downX = event.clientX;
    downY = event.clientY;
    downButton = event.button;
    hasMovedBeyondThreshold = false;
  }

  function onPointerMove(event) {
    const threshold =
      event.pointerType === 'touch'
        ? CLICK_MOVE_THRESHOLD_TOUCH_PX
        : CLICK_MOVE_THRESHOLD_MOUSE_PX;

    if (isPointerDown) {
      const dist = Math.hypot(event.clientX - downX, event.clientY - downY);
      if (dist >= threshold) {
        hasMovedBeyondThreshold = true;
      }
    }

    // Skip hover ring/highlight on touch devices so no floating indicator lingers
    if (event.pointerType === 'touch') return;
    updateHoverState(event);
  }

  function onPointerUp(event) {
    activePointers.delete(event.pointerId);

    if (hadMultiTouch || activePointers.size > 0) {
      isPointerDown = false;
      hasMovedBeyondThreshold = false;
      if (activePointers.size === 0) {
        hadMultiTouch = false;
      }
      return;
    }

    if (!isPointerDown) return;
    isPointerDown = false;

    const threshold =
      event.pointerType === 'touch'
        ? CLICK_MOVE_THRESHOLD_TOUCH_PX
        : CLICK_MOVE_THRESHOLD_MOUSE_PX;
    const dist = Math.hypot(event.clientX - downX, event.clientY - downY);
    const isGenuineClick = !hasMovedBeyondThreshold && dist < threshold;

    if (isGenuineClick) {
      const isRightClick = event.pointerType === 'mouse' && downButton === 2;
      const isPrimary = downButton === 0 || event.pointerType !== 'mouse';

      if (isPrimary && onCustomTap?.(event)) {
        hasMovedBeyondThreshold = false;
        return;
      }

      if (isRightClick || (removeMode && isPrimary)) {
        const targetRecord = raycastOrnaments(event);
        if (targetRecord) {
          removeSpecificRecord(targetRecord);
        }
      } else if (isPrimary && !removeMode) {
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
          onPlace?.(config);
        }
      }
    }

    hasMovedBeyondThreshold = false;
    if (event.pointerType !== 'touch') {
      updateHoverState(event);
    }
  }

  function onPointerCancel(event) {
    activePointers.delete(event.pointerId);
    isPointerDown = false;
    hasMovedBeyondThreshold = false;
    if (activePointers.size === 0) {
      hadMultiTouch = false;
    }
    hideHover();
    clearRemoveHover();
    domElement.classList.remove('is-hovering-wish');
    onCheckCustomHover?.(null);
  }

  function onPointerLeave() {
    isPointerDown = false;
    hasMovedBeyondThreshold = false;
    hideHover();
    clearRemoveHover();
    domElement.classList.remove('is-hovering-wish');
    onCheckCustomHover?.(null);
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointercancel', onPointerCancel);
  domElement.addEventListener('pointerleave', onPointerLeave);
  domElement.addEventListener('contextmenu', onContextMenu);

  function placeOrnamentRecord(data, animate, staggerDelay = 0) {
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
      const yaw = Math.atan2(normal.x, normal.z);
      mesh.quaternion.setFromAxisAngle(Y_AXIS, yaw + data.spin);
    }

    if (animate) {
      mesh.scale.setScalar(0.01);
      activePopAnimations.push({
        mesh,
        targetScale,
        elapsed: -staggerDelay,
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

  function clearMeshesOnly() {
    clearRemoveHover();
    while (placedRecords.length > 0) {
      const item = placedRecords.pop();
      ornamentsGroup.remove(item.mesh);
      disposeObjectResources(item.mesh);
    }
    activePopAnimations.length = 0;
  }

  function saveToStorage() {
    if (storageReadOnly) return;
    try {
      const serialized = exportOrnaments();
      localStorage.setItem(activeStorageKey, JSON.stringify(serialized));
    } catch {
      // Ignore storage quota or private-mode errors gracefully
    }
  }

  function restoreFromStorage() {
    try {
      const raw = localStorage.getItem(activeStorageKey);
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

  function exportOrnaments() {
    return placedRecords.map((item) => ({
      type: item.type,
      position: item.position,
      normal: item.normal,
      spin: item.spin,
      targetScale: item.targetScale,
    }));
  }

  function loadSharedOrnaments(list) {
    clearMeshesOnly();
    if (Array.isArray(list)) {
      list.forEach((item, index) => {
        placeOrnamentRecord(item, true, Math.min(index * 0.035, 0.8));
      });
    }
    notifyCount();
  }

  function setOwnerScope(ownerHex, { visitorOrnaments = null } = {}) {
    if (Array.isArray(visitorOrnaments)) {
      storageReadOnly = true;
      loadSharedOrnaments(visitorOrnaments);
      return;
    }

    storageReadOnly = false;
    const nextKey = ownerHex ? `ncuaix_tree_ornaments_u_${ownerHex}` : STORAGE_KEY;
    if (ownerHex) {
      try {
        if (localStorage.getItem(nextKey) === null) {
          const legacy = localStorage.getItem(STORAGE_KEY);
          if (legacy !== null) {
            localStorage.setItem(nextKey, legacy);
          }
        }
      } catch {
        // Ignore storage restrictions
      }
    }

    activeStorageKey = nextKey;
    clearMeshesOnly();
    restoreFromStorage();
  }

  function importCloudOrnamentsIfEmpty(ornamentsList) {
    if (
      storageReadOnly ||
      placedRecords.length > 0 ||
      !Array.isArray(ornamentsList) ||
      ornamentsList.length === 0
    ) {
      return false;
    }
    loadSharedOrnaments(ornamentsList);
    saveToStorage();
    return true;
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

  function setRemoveMode(enabled) {
    removeMode = Boolean(enabled);
    if (!removeMode) {
      clearRemoveHover();
    } else {
      hideHover();
    }
  }

  function isRemoveMode() {
    return removeMode;
  }

  function undo() {
    if (placedRecords.length === 0) return false;
    const removed = placedRecords.pop();
    if (hoveredRemoveRecord === removed) {
      clearRemoveHover();
    }
    for (let i = activePopAnimations.length - 1; i >= 0; i--) {
      if (activePopAnimations[i].mesh === removed.mesh) {
        activePopAnimations.splice(i, 1);
      }
    }
    ornamentsGroup.remove(removed.mesh);
    disposeObjectResources(removed.mesh);
    saveToStorage();
    notifyCount();
    onNotify?.('已撤销上一个挂件');
    return true;
  }

  function clearAll() {
    if (placedRecords.length === 0) return false;
    clearMeshesOnly();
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
      if (anim.elapsed < 0) continue;

      const t = Math.min(anim.elapsed / anim.duration, 1);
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
    domElement.removeEventListener('pointercancel', onPointerCancel);
    domElement.removeEventListener('pointerleave', onPointerLeave);
    domElement.removeEventListener('contextmenu', onContextMenu);
    hideHover();
    clearRemoveHover();
  }

  return {
    setSelectedType,
    getSelectedType,
    setRemoveMode,
    isRemoveMode,
    undo,
    clearAll,
    getCount,
    exportOrnaments,
    loadSharedOrnaments,
    setOwnerScope,
    importCloudOrnamentsIfEmpty,
    update,
    dispose,
  };
}

function createHoverIndicator() {
  const group = new THREE.Group();

  const ringGeo = new THREE.RingGeometry(0.048, 0.068, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xdfc18b,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);

  const dotGeo = new THREE.CircleGeometry(0.016, 16);
  const dotMat = new THREE.MeshBasicMaterial({
    color: 0xf5eee3,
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
