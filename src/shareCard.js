import QRCode from 'qrcode';
import { encodeCompactQrShareUrl, encodeTreeShareUrl } from './share.js';
import { cleanCityDisplayName } from './geolocation.js';

const POSTER_W = 900;
const POSTER_H = 1600;
const PREFS_STORAGE_KEY = 'ncuaix_share_poster_prefs_v1';
const DEFAULT_NICKNAME = '冬夜旅人';
const DEFAULT_TAGLINE = '平安夜一起拆开这份冬夜祝福';

let posterFontPromise = null;

async function preloadPosterFonts() {
  if (typeof document === 'undefined' || !document.fonts) return;
  if (!posterFontPromise) {
    const sample = '来给我的圣诞树挂个祝福吧冬夜旅人平安夜扫码点亮WINTER PINE';
    const loads = Promise.allSettled([
      document.fonts.load('600 84px "Ma Shan Zheng"', sample),
      document.fonts.load('500 54px "LXGW WenKai Screen"', sample),
      document.fonts.load('500 40px "Noto Serif SC"', sample),
      document.fonts.load('500 22px "Cormorant Garamond"', 'WINTER PINE 2026'),
    ]);
    const timeout = new Promise((resolve) => {
      window.setTimeout(resolve, 650);
    });
    posterFontPromise = Promise.race([loads, timeout]);
  }
  await posterFontPromise;
}

function traceRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawFourPointSparkle(ctx, x, y, r, fillStyle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.24;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMiniatureCrest(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  const bg = ctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r);
  bg.addColorStop(0, '#9d252f');
  bg.addColorStop(1, '#581118');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#e7c677';
  ctx.lineWidth = Math.max(1.5, r * 0.11);
  ctx.stroke();

  // Miniature golden pine & star
  ctx.fillStyle = '#f5dea2';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.56);
  ctx.lineTo(r * 0.42, r * 0.34);
  ctx.lineTo(-r * 0.42, r * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-r * 0.08, r * 0.32, r * 0.16, r * 0.22);
  drawFourPointSparkle(ctx, 0, -r * 0.62, r * 0.22, '#fff5d1');
  ctx.restore();
}

function drawCornerWaxEnvelope(ctx, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(0.08);

  const ew = 104;
  const eh = 72;
  const hx = ew * 0.5;
  const hy = eh * 0.5;

  ctx.save();
  ctx.shadowColor = 'rgba(28, 16, 10, 0.32)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#fdf8ed';
  traceRoundedRect(ctx, -hx, -hy, ew, eh, 11);
  ctx.fill();
  ctx.restore();

  // Gold envelope border & fold lines
  ctx.strokeStyle = 'rgba(176, 138, 76, 0.72)';
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, -hx, -hy, ew, eh, 11);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(164, 130, 82, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-hx + 4, -hy + 4);
  ctx.lineTo(0, 8);
  ctx.lineTo(hx - 4, -hy + 4);
  ctx.moveTo(-hx + 5, hy - 4);
  ctx.lineTo(-14, -2);
  ctx.moveTo(hx - 5, hy - 4);
  ctx.lineTo(14, -2);
  ctx.stroke();

  // Mini holly leaves tucked beside seal
  ctx.save();
  ctx.translate(18, -16);
  ctx.fillStyle = '#4c6d45';
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 6, -0.5, 0, Math.PI * 2);
  ctx.ellipse(8, 5, 13, 5.5, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crimson & gold miniature wax seal
  const waxGrad = ctx.createRadialGradient(-4, 2, 2, 0, 6, 17);
  waxGrad.addColorStop(0, '#b82532');
  waxGrad.addColorStop(1, '#681018');
  ctx.fillStyle = waxGrad;
  ctx.beginPath();
  ctx.arc(0, 7, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e7c572';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 7, 10.5, 0, Math.PI * 2);
  ctx.stroke();
  drawFourPointSparkle(ctx, 0, 7, 6.5, '#f6dea2');

  ctx.restore();
}

/**
 * Draw ISO-18004 QR matrix with crisp quiet zone, rounded-dot modules,
 * clean finder eyes, and a safe Reed-Solomon-bounded center emblem.
 */
function drawStylizedQr(ctx, url, boxX, boxY, boxSize) {
  const ecl = url.length <= 125 ? 'H' : 'Q';
  const qr = QRCode.create(url, { errorCorrectionLevel: ecl });
  const modules = qr.modules;
  const count = modules.size;
  const quiet = 4;
  const total = count + quiet * 2;
  const cell = boxSize / total;

  // White card with champagne frame
  ctx.save();
  ctx.shadowColor = 'rgba(72, 54, 34, 0.14)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#ffffff';
  traceRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 22);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(186, 148, 82, 0.45)';
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 22);
  ctx.stroke();

  const isFinderCell = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= count - 7) || (r >= count - 7 && c < 7);

  // Exclude subtle center zone only well within Reed-Solomon recovery budget
  const badgeRadius = boxSize * (ecl === 'H' ? 0.088 : 0.068);
  const centerX = boxX + boxSize * 0.5;
  const centerY = boxY + boxSize * 0.5;

  // Draw crisp finder eye squares (high camera lock accuracy)
  const drawFinderEye = (startR, startC) => {
    const fx = boxX + (quiet + startC) * cell;
    const fy = boxY + (quiet + startR) * cell;
    const outer = cell * 7;
    const mid = cell * 5;
    const inner = cell * 3;

    ctx.fillStyle = '#1b2230';
    traceRoundedRect(ctx, fx, fy, outer, outer, cell * 1.35);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    traceRoundedRect(ctx, fx + cell, fy + cell, mid, mid, cell * 0.85);
    ctx.fill();

    ctx.fillStyle = '#8b1d27';
    traceRoundedRect(ctx, fx + cell * 2, fy + cell * 2, inner, inner, cell * 0.65);
    ctx.fill();
  };

  drawFinderEye(0, 0);
  drawFinderEye(0, count - 7);
  drawFinderEye(count - 7, 0);

  // Draw rounded data modules
  ctx.fillStyle = '#1d2432';
  const dotR = cell * 0.43;
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (isFinderCell(r, c) || !modules.get(r, c)) continue;
      const mx = boxX + (quiet + c + 0.5) * cell;
      const my = boxY + (quiet + r + 0.5) * cell;
      if (Math.hypot(mx - centerX, my - centerY) < badgeRadius + cell * 0.55) continue;
      ctx.beginPath();
      ctx.arc(mx, my, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Center white halo + Winter Pine crest
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(centerX, centerY, badgeRadius + 2, 0, Math.PI * 2);
  ctx.fill();
  drawMiniatureCrest(ctx, centerX, centerY, badgeRadius * 0.88);
}

/** Draw the 3D scene snapshot center-covered into the 900x1600 poster canvas. */
function drawTreeBackdrop(ctx, snapshotCanvas) {
  ctx.fillStyle = '#060c1a';
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);

  if (snapshotCanvas && snapshotCanvas.width > 0 && snapshotCanvas.height > 0) {
    const srcRatio = snapshotCanvas.width / snapshotCanvas.height;
    const dstRatio = POSTER_W / POSTER_H;
    let dw = POSTER_W;
    let dh = POSTER_H;
    let dx = 0;
    let dy = 0;

    if (srcRatio > dstRatio) {
      dh = POSTER_H;
      dw = dh * srcRatio;
      dx = (POSTER_W - dw) * 0.5;
    } else {
      dw = POSTER_W;
      dh = dw / srcRatio;
      dy = (POSTER_H - dh) * 0.5;
    }
    // Gentle downward framing offset so topper sits clearly under headline
    const shiftY = POSTER_H * 0.032;
    ctx.drawImage(snapshotCanvas, dx, dy + shiftY, dw, dh);
  }

  // Soft midnight atmospheric sky scrim at top for clear gold headline contrast
  const topScrim = ctx.createLinearGradient(0, 0, 0, 470);
  topScrim.addColorStop(0, 'rgba(5, 9, 20, 0.78)');
  topScrim.addColorStop(0.58, 'rgba(5, 9, 20, 0.34)');
  topScrim.addColorStop(1, 'rgba(5, 9, 20, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, POSTER_W, 470);

  // Subtle bottom anchor scrim behind QR invitation card
  const botScrim = ctx.createLinearGradient(0, 1140, 0, POSTER_H);
  botScrim.addColorStop(0, 'rgba(5, 9, 20, 0)');
  botScrim.addColorStop(0.45, 'rgba(5, 9, 20, 0.54)');
  botScrim.addColorStop(1, 'rgba(4, 7, 16, 0.88)');
  ctx.fillStyle = botScrim;
  ctx.fillRect(0, 1140, POSTER_W, POSTER_H - 1140);

  // Delicate golden starlight accents in sky edges
  drawFourPointSparkle(ctx, 134, 210, 10, 'rgba(246, 216, 136, 0.58)');
  drawFourPointSparkle(ctx, 772, 190, 8, 'rgba(246, 216, 136, 0.48)');
  drawFourPointSparkle(ctx, 106, 338, 6, 'rgba(255, 244, 214, 0.42)');
  drawFourPointSparkle(ctx, 792, 344, 7, 'rgba(255, 244, 214, 0.45)');
}

async function renderSharePoster({
  snapshotCanvas,
  qrUrl,
  nickname,
  tagline,
  ornamentCount,
  cityName,
}) {
  await preloadPosterFonts();

  const canvas = document.createElement('canvas');
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  drawTreeBackdrop(ctx, snapshotCanvas);

  const safeName = (nickname || '').trim() || DEFAULT_NICKNAME;
  const safeTagline = (tagline || '').trim() || DEFAULT_TAGLINE;

  // 1) Top frosted nickname pill
  ctx.save();
  ctx.font = '500 26px "LXGW WenKai Screen", "Noto Serif SC", serif';
  const nameTextW = ctx.measureText(safeName).width;
  const pillW = Math.min(POSTER_W - 140, Math.max(200, nameTextW + 96));
  const pillH = 52;
  const pillX = (POSTER_W - pillW) * 0.5;
  const pillY = 66;

  ctx.fillStyle = 'rgba(10, 15, 28, 0.58)';
  traceRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH * 0.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 200, 130, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawMiniatureCrest(ctx, pillX + 30, pillY + pillH * 0.5, 17);
  ctx.fillStyle = '#f5eee0';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(safeName, pillX + 58, pillY + pillH * 0.5 + 1, pillW - 76);
  ctx.restore();

  // 2) Hero two-line calligraphic headline
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(4, 7, 16, 0.72)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;

  ctx.fillStyle = '#f7efe1';
  ctx.font = '500 54px "LXGW WenKai Screen", "Noto Serif SC", serif';
  ctx.fillText('来给我的圣诞树', POSTER_W * 0.5, 184);

  const goldGrad = ctx.createLinearGradient(250, 230, 650, 320);
  goldGrad.addColorStop(0, '#fff4cf');
  goldGrad.addColorStop(0.45, '#f2ce7c');
  goldGrad.addColorStop(1, '#d79e42');
  ctx.fillStyle = goldGrad;
  ctx.font = '600 88px "Ma Shan Zheng", "LXGW WenKai Screen", "Noto Serif SC", cursive';
  ctx.fillText('挂个祝福吧', POSTER_W * 0.5, 276);
  ctx.restore();

  // 3) Frosted invitation tagline pill
  ctx.save();
  ctx.font = '500 23px "LXGW WenKai Screen", "Noto Serif SC", serif';
  const tagTextW = ctx.measureText(safeTagline).width;
  const tagPillW = Math.min(POSTER_W - 120, Math.max(250, tagTextW + 84));
  const tagPillH = 44;
  const tagPillX = (POSTER_W - tagPillW) * 0.5;
  const tagPillY = 342;

  ctx.fillStyle = 'rgba(10, 15, 28, 0.52)';
  traceRoundedRect(ctx, tagPillX, tagPillY, tagPillW, tagPillH, tagPillH * 0.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 200, 130, 0.36)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  drawFourPointSparkle(ctx, tagPillX + 28, tagPillY + tagPillH * 0.5, 9, '#ebd083');
  ctx.fillStyle = '#e7dfd0';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(safeTagline, tagPillX + 48, tagPillY + tagPillH * 0.5 + 1, tagPillW - 68);
  ctx.restore();

  // 4) Bottom warm-cream invitation QR card
  const cardX = 44;
  const cardY = 1252;
  const cardW = 812;
  const cardH = 296;

  ctx.save();
  ctx.shadowColor = 'rgba(4, 7, 16, 0.58)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#fbf6ea';
  traceRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fill();
  ctx.restore();

  // Hairline inner gold frame
  ctx.strokeStyle = 'rgba(182, 146, 80, 0.34)';
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, cardX + 12, cardY + 12, cardW - 24, cardH - 24, 26);
  ctx.stroke();

  // Corner festive wax-sealed envelope crest
  drawCornerWaxEnvelope(ctx, cardX + cardW - 76, cardY + 2);

  // Scannable stylized QR on left side of cream card
  const qrSize = 224;
  const qrX = cardX + 38;
  const qrY = cardY + (cardH - qrSize) * 0.5;
  drawStylizedQr(ctx, qrUrl, qrX, qrY, qrSize);

  // Invitation copy on right side of cream card
  const textX = qrX + qrSize + 36;
  const maxTextW = cardX + cardW - textX - 38;

  ctx.save();
  const titleStr = `给 ${safeName} 挂个祝福`;
  let titlePx = 38;
  ctx.font = `600 ${titlePx}px "LXGW WenKai Screen", "Noto Serif SC", serif`;
  while (titlePx > 26 && ctx.measureText(titleStr).width > maxTextW) {
    titlePx -= 2;
    ctx.font = `600 ${titlePx}px "LXGW WenKai Screen", "Noto Serif SC", serif`;
  }
  ctx.fillStyle = '#241d18';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleStr, textX, cardY + 100, maxTextW);

  ctx.fillStyle = '#75614d';
  ctx.font = '500 24px "LXGW WenKai Screen", "Noto Serif SC", serif';
  ctx.fillText('扫码进入专属圣诞树，写下只给 TA 的心愿', textX, cardY + 158, maxTextW);

  // Dotted divider rule
  ctx.strokeStyle = 'rgba(164, 134, 92, 0.36)';
  ctx.setLineDash([4, 6]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(textX, cardY + 196);
  ctx.lineTo(cardX + cardW - 42, cardY + 196);
  ctx.stroke();
  ctx.setLineDash([]);

  // Archival footer
  ctx.fillStyle = '#9a8368';
  ctx.font = '500 19px "Cormorant Garamond", "Noto Serif SC", serif';
  const cleanCity = cleanCityDisplayName(cityName);
  const footerText = cleanCity
    ? `WINTER PINE · ${cleanCity} · 已挂 ${ornamentCount ?? 0} 件挂饰`
    : `WINTER PINE · 已挂 ${ornamentCount ?? 0} 件挂饰`;
  ctx.fillText(footerText, textX, cardY + 234, maxTextW);
  ctx.restore();

  return canvas;
}

/**
 * Interactive Shareable QR Greeting Poster Modal controller.
 */
export function createSharePosterModal({
  modalEl,
  captureSceneCanvas,
  getSharePayload,
  getTreeMeta,
  onCityChange,
  onRequestLocate,
  onNotify,
  onOpenChange,
}) {
  if (!modalEl) {
    return {
      isOpen: () => false,
      open: () => {},
      close: () => {},
      dispose: () => {},
    };
  }

  const backdropEl = modalEl.querySelector('.share-poster-backdrop');
  const previewImgEl = modalEl.querySelector('#share-poster-img');
  const loadingEl = modalEl.querySelector('#share-poster-loading');
  const nicknameInput = modalEl.querySelector('#share-nickname-input');
  const cityInput = modalEl.querySelector('#share-city-input');
  const locateBtn = modalEl.querySelector('#btn-share-locate');
  const taglineInput = modalEl.querySelector('#share-tagline-input');
  const includeOrnamentsBtn = modalEl.querySelector('#btn-share-include-ornaments');
  const saveBtn = modalEl.querySelector('#btn-share-save');
  const copyLinkBtn = modalEl.querySelector('#btn-share-copy-link');
  const closeBtn = modalEl.querySelector('#btn-share-poster-close');

  const prefs = (() => {
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return {};
  })();

  let nickname = typeof prefs.nickname === 'string' ? prefs.nickname : '';
  let cityOverride = typeof prefs.city === 'string' ? prefs.city : '';
  let tagline = typeof prefs.tagline === 'string' ? prefs.tagline : DEFAULT_TAGLINE;
  let includeOrnaments = prefs.includeOrnaments !== false;

  let isOpenState = false;
  let cachedSnapshotCanvas = null;
  let latestPosterCanvas = null;
  let renderSeq = 0;
  let debounceTimer = 0;

  function savePrefs() {
    try {
      localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ nickname, city: cityOverride, tagline, includeOrnaments }),
      );
    } catch {
      // ignore storage errors
    }
  }

  function syncIncludeButton() {
    if (!includeOrnamentsBtn) return;
    includeOrnamentsBtn.classList.toggle('is-on', includeOrnaments);
    includeOrnamentsBtn.textContent = includeOrnaments ? '携带挂饰 · 开' : '携带挂饰 · 关';
  }

  function snapshotLiveScene() {
    const src = captureSceneCanvas?.();
    if (!src || !src.width || !src.height) return null;
    const copy = document.createElement('canvas');
    copy.width = src.width;
    copy.height = src.height;
    const cCtx = copy.getContext('2d');
    cCtx?.drawImage(src, 0, 0);
    return copy;
  }

  async function refreshPoster() {
    if (!isOpenState) return;
    const seq = ++renderSeq;
    if (loadingEl) loadingEl.hidden = false;

    const payload = getSharePayload?.() || {
      lightMode: 'warm',
      snowEnabled: true,
      skyDarkness: 0.78,
      ornaments: [],
    };
    const meta = getTreeMeta?.() || {};
    const ownerName = typeof meta.ownerName === 'string' ? meta.ownerName.trim() : '';
    const qrUrl = encodeCompactQrShareUrl({
      ...payload,
      ownerName,
      includeOrnaments,
    });

    const posterCanvas = await renderSharePoster({
      snapshotCanvas: cachedSnapshotCanvas,
      qrUrl,
      nickname: ownerName || nickname || meta.latestWishAuthor || DEFAULT_NICKNAME,
      tagline,
      ornamentCount: meta.ornamentCount ?? payload.ornaments?.length ?? 0,
      cityName: cityOverride !== '' ? cityOverride : meta.cityName,
    });

    if (seq !== renderSeq || !isOpenState) return;
    latestPosterCanvas = posterCanvas;
    if (previewImgEl) {
      previewImgEl.src = posterCanvas.toDataURL('image/png');
      previewImgEl.hidden = false;
    }
    if (loadingEl) loadingEl.hidden = true;
  }

  function scheduleRefresh() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = 0;
      refreshPoster();
    }, 180);
  }

  async function open() {
    const meta = getTreeMeta?.() || {};
    const ownerName = typeof meta.ownerName === 'string' ? meta.ownerName.trim() : '';
    if (ownerName) {
      nickname = ownerName.slice(0, 12);
    } else if (!nickname && meta.latestWishAuthor) {
      nickname = meta.latestWishAuthor.slice(0, 12);
    }

    // Capture WebGL canvas BEFORE modal backdrop / animations cover anything
    cachedSnapshotCanvas = snapshotLiveScene();
    isOpenState = true;

    if (nicknameInput) {
      nicknameInput.value = nickname;
      nicknameInput.readOnly = Boolean(ownerName);
      nicknameInput.title = ownerName ? '专属唯一名字' : '';
    }
    const metaCityClean = cleanCityDisplayName(meta.cityName);
    cityOverride = metaCityClean || cityOverride;
    if (cityInput) {
      cityInput.value = cityOverride;
    }
    if (taglineInput) taglineInput.value = tagline;
    syncIncludeButton();

    if (previewImgEl) previewImgEl.hidden = true;
    if (loadingEl) loadingEl.hidden = false;

    modalEl.classList.add('is-open');
    modalEl.setAttribute('aria-hidden', 'false');
    onOpenChange?.(true);

    await refreshPoster();
  }

  function close() {
    if (!isOpenState) return;
    isOpenState = false;
    renderSeq += 1;
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = 0;
    }
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    onOpenChange?.(false);
  }

  async function handleSavePoster() {
    if (!latestPosterCanvas) return;
    const exportCanvas = latestPosterCanvas;
    const blob = await new Promise((resolve) => exportCanvas.toBlob(resolve, 'image/png'));
    if (!blob) return;

    const file = new File([blob], 'winter-pine-share-card.png', { type: 'image/png' });
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    if (isTouch && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: '冬夜圣诞树 · 邀请贺卡',
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'winter-pine-share-card.png';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify?.('已保存分享贺卡（手机端也可直接长按海报保存）');
  }

  async function handleCopyLink() {
    const payload = getSharePayload?.();
    if (!payload) return;
    const meta = getTreeMeta?.() || {};
    const ownerName = typeof meta.ownerName === 'string' ? meta.ownerName.trim() : '';
    const fullUrl = encodeTreeShareUrl({ ...payload, ownerName });
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl);
        onNotify?.('专属分享链接已复制，发给朋友即可给你写心愿');
        return;
      }
    } catch {
      // Fallback below
    }
    window.history.replaceState(null, '', fullUrl);
    onNotify?.('专属链接已更新至地址栏，可直接复制分享');
  }

  nicknameInput?.addEventListener('input', () => {
    nickname = nicknameInput.value.slice(0, 12);
    savePrefs();
    scheduleRefresh();
  });

  cityInput?.addEventListener('input', () => {
    cityOverride = cityInput.value.slice(0, 10);
    savePrefs();
    onCityChange?.(cityOverride);
    scheduleRefresh();
  });

  locateBtn?.addEventListener('click', async () => {
    if (!onRequestLocate || locateBtn.disabled) return;
    locateBtn.disabled = true;
    locateBtn.textContent = '定位中…';
    try {
      const resolvedCity = await onRequestLocate();
      if (resolvedCity) {
        cityOverride = cleanCityDisplayName(resolvedCity) || resolvedCity;
        if (cityInput) cityInput.value = cityOverride;
        savePrefs();
        await refreshPoster();
      }
    } finally {
      locateBtn.disabled = false;
      locateBtn.textContent = '定位';
    }
  });

  taglineInput?.addEventListener('input', () => {
    tagline = taglineInput.value.slice(0, 22);
    savePrefs();
    scheduleRefresh();
  });

  includeOrnamentsBtn?.addEventListener('click', () => {
    includeOrnaments = !includeOrnaments;
    syncIncludeButton();
    savePrefs();
    refreshPoster();
  });

  saveBtn?.addEventListener('click', handleSavePoster);
  copyLinkBtn?.addEventListener('click', handleCopyLink);
  closeBtn?.addEventListener('click', close);
  backdropEl?.addEventListener('click', close);

  function dispose() {
    close();
    cachedSnapshotCanvas = null;
    latestPosterCanvas = null;
  }

  return {
    isOpen: () => isOpenState,
    open,
    close,
    dispose,
  };
}
