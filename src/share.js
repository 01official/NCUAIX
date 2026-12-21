import { ORNAMENT_CATALOG } from './ornaments.js';

const HASH_PREFIX = '#tree=';
const VALID_LIGHT_MODES = new Set(['warm', 'colorful', 'chase', 'off']);

function round2(n) {
  return Math.round(n * 100) / 100;
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64Url) {
  const b64 = b64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Encode current tree ornaments and atmosphere state into a compact shareable URL.
 */
export function encodeTreeShareUrl({ lightMode, snowEnabled, skyDarkness, ornaments, ownerName = '' }) {
  const typeIndexMap = new Map(ORNAMENT_CATALOG.map((item, idx) => [item.id, idx]));

  const compactOrnaments = [];
  for (const item of ornaments) {
    const typeIdx = typeIndexMap.get(item.type);
    if (typeIdx === undefined) continue;
    compactOrnaments.push([
      typeIdx,
      round3(item.position[0]),
      round3(item.position[1]),
      round3(item.position[2]),
      round3(item.normal[0]),
      round3(item.normal[1]),
      round3(item.normal[2]),
      round3(item.spin ?? 0),
    ]);
  }

  const clampedDarkness =
    typeof skyDarkness === 'number' && Number.isFinite(skyDarkness)
      ? Math.max(0, Math.min(100, Math.round(skyDarkness * 100)))
      : 72;

  const cleanOwner = String(ownerName || '').trim().slice(0, 12);
  const payload = {
    v: 1,
    l: VALID_LIGHT_MODES.has(lightMode) ? lightMode : 'warm',
    s: snowEnabled ? 1 : 0,
    d: clampedDarkness,
    o: compactOrnaments,
  };
  if (cleanOwner) {
    payload.u = cleanOwner;
  }

  const encoded = toBase64Url(JSON.stringify(payload));
  const baseUrl = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  return `${baseUrl}${HASH_PREFIX}${encoded}`;
}

/**
 * Encode a QR-friendly share URL capped <= 250 chars so Reed-Solomon QR modules
 * remain sparse, high-contrast, and reliably scannable on phone cameras / WeChat.
 * Always preserves `#tree=` when `ownerName` is provided even if ornaments are omitted.
 */
export function encodeCompactQrShareUrl({
  lightMode,
  snowEnabled,
  skyDarkness,
  ornaments = [],
  ownerName = '',
  includeOrnaments = true,
  maxOrnaments = 8,
}) {
  const baseUrl = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  const cleanOwner = String(ownerName || '').trim().slice(0, 12);
  const validLight = VALID_LIGHT_MODES.has(lightMode) ? lightMode : 'warm';
  const clampedDarkness =
    typeof skyDarkness === 'number' && Number.isFinite(skyDarkness)
      ? Math.max(0, Math.min(100, Math.round(skyDarkness * 100)))
      : 72;

  if (!includeOrnaments) {
    if (!cleanOwner) return baseUrl;
    const ownerOnlyPayload = {
      v: 1,
      u: cleanOwner,
      l: validLight,
      s: snowEnabled ? 1 : 0,
      d: clampedDarkness,
      o: [],
    };
    return `${baseUrl}${HASH_PREFIX}${toBase64Url(JSON.stringify(ownerOnlyPayload))}`;
  }

  const typeIndexMap = new Map(ORNAMENT_CATALOG.map((item, idx) => [item.id, idx]));

  const trimmed = [];
  for (const item of ornaments) {
    if (trimmed.length >= maxOrnaments) break;
    const typeIdx = typeIndexMap.get(item.type);
    if (typeIdx === undefined) continue;
    trimmed.push([
      typeIdx,
      round2(item.position[0]),
      round2(item.position[1]),
      round2(item.position[2]),
      round2(item.normal[0]),
      round2(item.normal[1]),
      round2(item.normal[2]),
      round2(item.spin ?? 0),
    ]);
  }

  for (let count = trimmed.length; count >= 0; count -= 1) {
    const payload = {
      v: 1,
      l: validLight,
      s: snowEnabled ? 1 : 0,
      d: clampedDarkness,
      o: trimmed.slice(0, count),
    };
    if (cleanOwner) {
      payload.u = cleanOwner;
    }
    const candidate = `${baseUrl}${HASH_PREFIX}${toBase64Url(JSON.stringify(payload))}`;
    if (candidate.length <= 250 || count === 0) {
      return candidate;
    }
  }
  return baseUrl;
}

/**
 * Decode a `#tree=...` URL hash into tree atmosphere + ornaments.
 * Returns null if no hash is present or if the payload is malformed.
 */
export function decodeTreeShareHash(hash) {
  if (typeof hash !== 'string' || !hash.startsWith(HASH_PREFIX)) {
    return null;
  }

  try {
    const raw = hash.slice(HASH_PREFIX.length).trim();
    if (!raw) return null;

    const parsed = JSON.parse(fromBase64Url(raw));
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.o)) {
      return null;
    }

    const lightMode = VALID_LIGHT_MODES.has(parsed.l) ? parsed.l : 'warm';
    const snowEnabled = parsed.s !== 0;
    const skyDarkness =
      typeof parsed.d === 'number' && Number.isFinite(parsed.d)
        ? Math.max(0, Math.min(100, parsed.d)) / 100
        : 0.72;

    const ornaments = [];
    for (const tuple of parsed.o) {
      if (!Array.isArray(tuple) || tuple.length < 7) continue;
      const [typeIdx, x, y, z, nx, ny, nz, spin = 0] = tuple;
      if (
        !Number.isInteger(typeIdx) ||
        typeIdx < 0 ||
        typeIdx >= ORNAMENT_CATALOG.length
      ) {
        continue;
      }
      if (![x, y, z, nx, ny, nz, spin].every((v) => typeof v === 'number' && Number.isFinite(v))) {
        continue;
      }
      const config = ORNAMENT_CATALOG[typeIdx];
      ornaments.push({
        type: config.id,
        position: [x, y, z],
        normal: [nx, ny, nz],
        spin,
        targetScale: config.defaultScale,
      });
    }

    const ownerName = typeof parsed.u === 'string' ? parsed.u.trim().slice(0, 12) : '';

    return {
      ownerName,
      lightMode,
      snowEnabled,
      skyDarkness,
      ornaments,
    };
  } catch {
    return null;
  }
}
