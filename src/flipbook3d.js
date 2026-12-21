import * as THREE from 'three';
import { fillCottonPaper } from './card3d/postcardArt.js';
import { loadCardFonts } from './card3d/slotText.js';
import { getSeasonalCountdown } from './seasonal.js';
import { formatCoordLabel } from './starCatalog.js';

const PAGE_W = 1.32;
const PAGE_H = 1.82;
const SHEET_COUNT = 7; // 14 faces (0..13)
const SEG_X = 28;
const SEG_Y = 14;
const STACK_STEP = 0.019;

const TEX_W = 720;
const TEX_H = 994;

const FONT_CALLIGRAPHY =
  '"Ma Shan Zheng", "LXGW WenKai Screen", "STKaiti", "Kaiti SC", "KaiTi", "Noto Serif SC", serif';
const FONT_HAND =
  '"LXGW WenKai Screen", "STKaiti", "Kaiti SC", "KaiTi", "Noto Serif SC", serif';
const FONT_SCRIPT =
  '"Great Vibes", "Snell Roundhand", "Segoe Script", "Apple Chancery", cursive';
const FONT_SERIF =
  '"Cormorant Garamond", "Noto Serif SC", "Songti SC", Georgia, serif';

const ART_URLS = {
  nutcracker: './card-art/editions/nutcracker.jpg',
  postoffice: './card-art/editions/postoffice.jpg',
  polarbear: './card-art/editions/polarbear.jpg',
  window: './card-art/editions/window.jpg',
  woodland: './card-art/editions/woodland.jpg',
  kittens: './card-art/editions/kittens.jpg',
};

const NO_LINE_START = new Set([
  '，', '。', '！', '？', '、', '；', '：', '”', '’', '）', '】', '》', '…', '—',
  ',', '.', '!', '?', ';', ':', ')', ']',
]);

const POETIC_FALLBACK_WISHES = [
  { text: '愿今冬落下的每一片雪花，都替我捎去一句平安与温暖。', author: '冬夜来信', meta: '星邮留韵' },
  { text: '愿抬头就能看见猎户座的腰带，也愿脚下的路总有灯火相迎。', author: '观星旅人', meta: '雪夜手记' },
  { text: '不必急着长大，也不必怕冬天漫长，松枝上总有为你点亮的微光。', author: '松林守夜人', meta: '冬日序诗' },
  { text: '愿所念之人平安喜乐，愿所有奔赴都如期而至。', author: '北风寄语', meta: '岁末星愿' },
  { text: '在八音盒响起的时刻，把这一年的温柔都折进这一页书里。', author: '纸页留香', meta: '圣诞特辑' },
];

const LIGHT_MODE_LABELS = {
  warm: '暖金微灯',
  colorful: '琉璃彩灯',
  chase: '流光追逐',
  off: '静谧熄灯',
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function wrapTextCJK(ctx, text, maxWidth) {
  const clean = String(text || '').replace(/\r\n/g, '\n');
  const paragraphs = clean.split('\n');
  const lines = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const ch of para) {
      const candidate = line + ch;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        if (NO_LINE_START.has(ch)) {
          lines.push(candidate);
          line = '';
        } else {
          lines.push(line);
          line = ch;
        }
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function formatWishDate(ms) {
  const d = new Date(ms || Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

function drawCoverImage(ctx, img, dx, dy, dw, dh) {
  if (!img || !img.complete || !img.naturalWidth) {
    const grad = ctx.createLinearGradient(dx, dy, dx + dw, dy + dh);
    grad.addColorStop(0, '#1e2c44');
    grad.addColorStop(1, '#3b242c');
    ctx.fillStyle = grad;
    ctx.fillRect(dx, dy, dw, dh);
    return;
  }
  const srcRatio = img.naturalWidth / img.naturalHeight;
  const dstRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (srcRatio > dstRatio) {
    sw = img.naturalHeight * dstRatio;
    sx = (img.naturalWidth - sw) * 0.5;
  } else {
    sh = img.naturalWidth / dstRatio;
    sy = (img.naturalHeight - sh) * 0.5;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawClothGrain(ctx, w, h, baseHex = '#591722') {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.08, w * 0.5, h * 0.5, w * 0.85);
  grad.addColorStop(0, 'rgba(155, 58, 68, 0.24)');
  grad.addColorStop(1, 'rgba(20, 4, 8, 0.52)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle cross-weave linen texture
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 232, 205, 0.032)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
  for (let x = 0; x < w; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCornerFlourish(ctx, x, y, sx, sy, color = '#dfc18b') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.lineTo(0, 0);
  ctx.lineTo(26, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(8, 8, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawDoubleGoldBorder(ctx, w, h, pad = 34, color = 'rgba(223, 193, 139, 0.78)') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(223, 193, 139, 0.42)';
  ctx.strokeRect(pad + 10, pad + 10, w - (pad + 10) * 2, h - (pad + 10) * 2);
  drawCornerFlourish(ctx, pad + 4, pad + 4, 1, 1, color);
  drawCornerFlourish(ctx, w - pad - 4, pad + 4, -1, 1, color);
  drawCornerFlourish(ctx, pad + 4, h - pad - 4, 1, -1, color);
  drawCornerFlourish(ctx, w - pad - 4, h - pad - 4, -1, -1, color);
  ctx.restore();
}

function drawEightPointStar(ctx, cx, cy, outerR, innerR, midR, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const r = i % 2 === 1 ? innerR : i % 4 === 0 ? outerR : midR;
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawInnerPageChrome(ctx, w, h, headerText, pageLabel) {
  fillCottonPaper(ctx, w, h, '#f8f2e4');

  // Subtle spine shadow gradient on inner edge is faint & warm
  ctx.save();
  ctx.strokeStyle = 'rgba(138, 110, 78, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  ctx.strokeStyle = 'rgba(182, 146, 92, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  if (headerText) {
    ctx.font = `500 18px ${FONT_SERIF}`;
    ctx.fillStyle = 'rgba(116, 86, 56, 0.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(headerText, w * 0.5, 50);

    ctx.strokeStyle = 'rgba(164, 130, 82, 0.34)';
    ctx.beginPath();
    ctx.moveTo(112, 79);
    ctx.lineTo(w - 112, 79);
    ctx.stroke();
  }

  if (pageLabel) {
    ctx.font = `500 18px ${FONT_SERIF}`;
    ctx.fillStyle = 'rgba(104, 82, 60, 0.65)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(pageLabel, w * 0.5, h - 42);
  }
  ctx.restore();
}

function drawWaxStampBadge(ctx, cx, cy, radius, text) {
  ctx.save();
  ctx.translate(cx, cy);
  const grad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, 2, 0, 0, radius);
  grad.addColorStop(0, '#a62a39');
  grad.addColorStop(0.75, '#721824');
  grad.addColorStop(1, '#4c0f17');
  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const wob = 1 + Math.sin(i * 3.1) * 0.06;
    const px = Math.cos(a) * radius * wob;
    const py = Math.sin(a) * radius * wob;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(223, 193, 139, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = `600 ${Math.round(radius * 0.56)}px ${FONT_SERIF}`;
  ctx.fillStyle = '#f0d8a8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 2);
  ctx.restore();
}

function drawTippedPlate(ctx, img, x, y, w, h, caption = '') {
  ctx.save();
  ctx.shadowColor = 'rgba(42, 28, 16, 0.18)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#fdfaf2';
  ctx.fillRect(x - 10, y - 10, w + 20, h + (caption ? 42 : 20));
  ctx.restore();

  ctx.strokeStyle = 'rgba(168, 138, 98, 0.38)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x - 10, y - 10, w + 20, h + (caption ? 42 : 20));

  drawCoverImage(ctx, img, x, y, w, h);

  ctx.strokeStyle = 'rgba(205, 174, 122, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

  if (caption) {
    ctx.font = `italic 500 18px ${FONT_SERIF}`;
    ctx.fillStyle = 'rgba(92, 70, 48, 0.78)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(caption, x + w * 0.5, y + h + 8);
  }
}

function drawOrionChart(ctx, x, y, w, h) {
  ctx.save();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#0a1428');
  grad.addColorStop(1, '#162845');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = 'rgba(223, 193, 139, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);

  // Subtle decorative chart rings
  ctx.strokeStyle = 'rgba(182, 206, 236, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x + w * 0.5, y + h * 0.5, Math.min(w, h) * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  // Orion coordinates normalized in chart box
  const stars = {
    betelgeuse: [0.34, 0.23, 6.2, '#ffcf9e', '参宿四'],
    bellatrix: [0.64, 0.27, 4.8, '#dce8ff', '参宿五'],
    alnitak: [0.43, 0.51, 4.6, '#e6f0ff', ''],
    alnilam: [0.50, 0.49, 5.2, '#e6f0ff', '猎户腰带'],
    mintaka: [0.57, 0.47, 4.4, '#e6f0ff', ''],
    saiph: [0.37, 0.77, 4.6, '#dce8ff', '参宿六'],
    rigel: [0.66, 0.75, 6.0, '#cfe2ff', '参宿七'],
  };
  const pt = (key) => [x + stars[key][0] * w, y + stars[key][1] * h];

  // Background star dust
  let seed = 913;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 42; i += 1) {
    ctx.fillStyle = `rgba(235, 240, 255, ${(0.2 + rand() * 0.55).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x + 14 + rand() * (w - 28), y + 14 + rand() * (h - 28), 0.8 + rand() * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Constellation lines
  const edges = [
    ['betelgeuse', 'bellatrix'],
    ['betelgeuse', 'alnitak'],
    ['bellatrix', 'mintaka'],
    ['alnitak', 'alnilam'],
    ['alnilam', 'mintaka'],
    ['alnitak', 'saiph'],
    ['mintaka', 'rigel'],
    ['saiph', 'rigel'],
  ];
  ctx.strokeStyle = 'rgba(223, 193, 139, 0.56)';
  ctx.lineWidth = 1.4;
  for (const [a, b] of edges) {
    const [ax, ay] = pt(a);
    const [bx, by] = pt(b);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  // Bright stars & labels
  for (const key of Object.keys(stars)) {
    const [sx, sy] = pt(key);
    const [, , r, col, label] = stars[key];
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3.1);
    glow.addColorStop(0, col);
    glow.addColorStop(0.35, 'rgba(223, 193, 139, 0.35)');
    glow.addColorStop(1, 'rgba(223, 193, 139, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 3.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff9ee';
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.55, 0, Math.PI * 2);
    ctx.fill();

    if (label) {
      ctx.font = `500 15px ${FONT_HAND}`;
      ctx.fillStyle = 'rgba(236, 224, 198, 0.86)';
      ctx.textAlign = key === 'alnilam' ? 'center' : key === 'betelgeuse' || key === 'saiph' ? 'right' : 'left';
      const ox = key === 'alnilam' ? 0 : key === 'betelgeuse' || key === 'saiph' ? -12 : 12;
      const oy = key === 'alnilam' ? -18 : 5;
      ctx.fillText(label, sx + ox, sy + oy);
    }
  }

  ctx.font = `italic 500 15px ${FONT_SERIF}`;
  ctx.fillStyle = 'rgba(223, 193, 139, 0.78)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('ORION · 冬夜猎户座星图', x + w * 0.5, y + h - 12);
  ctx.restore();
}

function drawSilentNightStaff(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(244, 236, 218, 0.86)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(154, 122, 78, 0.34)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);

  ctx.font = `italic 600 20px ${FONT_SERIF}`;
  ctx.fillStyle = '#6c242e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('Silent Night · 平安夜 (C Major, 3/4)', x + w * 0.5, y + 18);

  const drawStaff = (sy, notes) => {
    const lx = x + 38;
    const rx = x + w - 38;
    const gap = 14;
    ctx.strokeStyle = 'rgba(96, 74, 52, 0.52)';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 5; i += 1) {
      const ly = sy + i * gap;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(rx, ly);
      ctx.stroke();
    }
    // Bar lines
    for (const bx of [lx, lx + (rx - lx) * 0.52, rx]) {
      ctx.beginPath();
      ctx.moveTo(bx, sy);
      ctx.lineTo(bx, sy + gap * 4);
      ctx.stroke();
    }

    // Stylised treble mark + meter
    ctx.font = `italic 600 44px ${FONT_SERIF}`;
    ctx.fillStyle = '#4e3828';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('𝄞', lx + 6, sy + gap * 2.1);

    notes.forEach(([pos, nxRatio, stemUp, hollow, label]) => {
      const nx = lx + (rx - lx) * nxRatio;
      const ny = sy + gap * 4 - pos * (gap * 0.5);
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(-0.22);
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 6.5, 0, 0, Math.PI * 2);
      if (hollow) {
        ctx.strokeStyle = '#3b2518';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#3b2518';
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = '#3b2518';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      if (stemUp) {
        ctx.moveTo(nx + 8, ny);
        ctx.lineTo(nx + 8, ny - 38);
      } else {
        ctx.moveTo(nx - 8, ny);
        ctx.lineTo(nx - 8, ny + 38);
      }
      ctx.stroke();

      ctx.font = `500 15px ${FONT_SERIF}`;
      ctx.fillStyle = '#8b4b39';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(label, nx, sy + gap * 4 + 14);
    });
  };

  // Phrase 1: G - A - G - E
  drawStaff(y + 76, [
    [2, 0.24, true, false, 'G4'],
    [3, 0.34, true, false, 'A4'],
    [2, 0.43, true, false, 'G4'],
    [0, 0.68, true, true, 'E4'],
  ]);

  // Phrase 2: D - D - B - C
  drawStaff(y + 206, [
    [6, 0.24, false, true, 'D5'],
    [6, 0.38, false, false, 'D5'],
    [4, 0.64, false, true, 'B4'],
    [5, 0.84, false, true, 'C5'],
  ]);

  ctx.restore();
}

function drawWishSlotCard(ctx, x, y, w, h, slotNum, wish, fallback, isLastCTA = false) {
  ctx.save();
  ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(168, 134, 88, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);

  // Numbered gold wax seal chip
  const numStr = String(slotNum).padStart(2, '0');
  drawWaxStampBadge(ctx, x + 40, y + 38, 22, numStr);

  const entry = wish || fallback;
  const authorLabel = wish ? (wish.author || '匿名旅人') : entry.author;
  const metaLabel = wish ? formatWishDate(wish.createdAtMs) : entry.meta;

  ctx.font = `500 18px ${FONT_SERIF}`;
  ctx.fillStyle = wish ? '#7b222f' : 'rgba(116, 92, 66, 0.72)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const wishHeading = wish
    ? wish.direction === 'sent'
      ? `我写给 · ${wish.toName || '好友'}`
      : `来自 · ${authorLabel}`
    : `诗笺 · ${authorLabel}`;
  ctx.fillText(wishHeading, x + 76, y + 32);

  ctx.font = `500 15px ${FONT_SERIF}`;
  ctx.fillStyle = 'rgba(112, 90, 68, 0.62)';
  ctx.fillText(metaLabel, x + 76, y + 54);

  // Warm sepia ruled writing lines synchronized with wrapped calligraphy text
  const textX = x + 36;
  const maxW = w - 72;
  const startY = y + 98;
  const lineH = 44;

  ctx.strokeStyle = 'rgba(148, 120, 86, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const ry = startY + i * lineH + 34;
    if (ry < y + h - 32) {
      ctx.beginPath();
      ctx.moveTo(textX, ry);
      ctx.lineTo(x + w - 36, ry);
      ctx.stroke();
    }
  }

  ctx.font = `400 28px ${FONT_HAND}`;
  ctx.fillStyle = wish ? '#2a1f18' : 'rgba(66, 52, 40, 0.76)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const wrapped = wrapTextCJK(ctx, entry.text, maxW).slice(0, 4);
  wrapped.forEach((ln, idx) => {
    ctx.fillText(ln, textX, startY + idx * lineH + 2);
  });

  if (isLastCTA && !wish) {
    ctx.font = `500 17px ${FONT_HAND}`;
    ctx.fillStyle = '#8b2431';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('点击下方「写进绘本」，留下你的那一页 →', x + w - 30, y + h - 18);
  }
  ctx.restore();
}

function renderFaceCanvas(canvas, faceIdx, ctxData, images) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const seasonal = getSeasonalCountdown();
  const wishes = Array.isArray(ctxData.wishes) ? ctxData.wishes : [];
  const cityName = (ctxData.cityName || '南昌').replace('（默认）', '');
  const coordLabel = ctxData.coordLabel || formatCoordLabel(ctxData.lat ?? 28.7, ctxData.lon ?? 115.9);
  const ornamentCount = ctxData.ornamentCount ?? 0;
  const lightLabel = LIGHT_MODE_LABELS[ctxData.lightMode] || '暖金微灯';

  // Helper for wish page anthology slots
  const drawAnthologyPage = (chapterTitle, pageNumStr, slotStartIdx, miniImg, miniCaption, showCTA = false) => {
    drawInnerPageChrome(ctx, w, h, chapterTitle, pageNumStr);
    if (miniImg) {
      drawTippedPlate(ctx, miniImg, 130, 102, w - 260, 152, miniCaption);
    }
    const topY = miniImg ? 320 : 122;
    const cardH = miniImg ? 268 : 344;
    const gap = miniImg ? 36 : 44;

    drawWishSlotCard(
      ctx,
      58,
      topY,
      w - 116,
      cardH,
      slotStartIdx + 1,
      wishes[slotStartIdx],
      POETIC_FALLBACK_WISHES[slotStartIdx % POETIC_FALLBACK_WISHES.length],
      false
    );
    drawWishSlotCard(
      ctx,
      58,
      topY + cardH + gap,
      w - 116,
      cardH,
      slotStartIdx + 2,
      wishes[slotStartIdx + 1],
      POETIC_FALLBACK_WISHES[(slotStartIdx + 1) % POETIC_FALLBACK_WISHES.length],
      showCTA
    );
  };

  switch (faceIdx) {
    case 0: {
      // Hardcover Front Cover
      drawClothGrain(ctx, w, h, '#591722');
      drawDoubleGoldBorder(ctx, w, h, 34, 'rgba(223, 193, 139, 0.85)');

      drawEightPointStar(ctx, w * 0.5, 92, 22, 6, 14, '#e6c98e');

      ctx.font = `400 76px ${FONT_CALLIGRAPHY}`;
      ctx.fillStyle = '#f2dca9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 10;
      ctx.fillText('冬夜星愿绘本', w * 0.5, 132);
      ctx.shadowBlur = 0;

      ctx.font = `400 44px ${FONT_SCRIPT}`;
      ctx.fillStyle = 'rgba(232, 204, 146, 0.9)';
      ctx.fillText('Winter Pine Chronicle', w * 0.5, 222);

      // Framed oval watercolor plate
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(w * 0.5, 514, 214, 232, 0, 0, Math.PI * 2);
      ctx.save();
      ctx.clip();
      drawCoverImage(ctx, images.nutcracker, w * 0.5 - 220, 276, 440, 476);
      ctx.restore();
      ctx.strokeStyle = '#dfc18b';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(248, 230, 186, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, 514, 224, 242, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Dynamic ribbon subtitle
      ctx.strokeStyle = 'rgba(223, 193, 139, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(150, 804);
      ctx.lineTo(w - 150, 804);
      ctx.stroke();

      ctx.font = `500 28px ${FONT_HAND}`;
      ctx.fillStyle = '#f3e1b9';
      const coverSubtitle = ctxData.ownerTitle
        ? ctxData.isVisitorMode
          ? `寄往 ${ctxData.ownerTitle} · 我写下的 ${wishes.length} 则心愿`
          : `${ctxData.ownerTitle} · 收录 ${wishes.length} 则心愿`
        : `收录 ${wishes.length} 则夜空心愿 · ${seasonal.shortLabel}`;
      ctx.fillText(coverSubtitle, w * 0.5, 824);

      ctx.font = `500 18px ${FONT_SERIF}`;
      ctx.fillStyle = 'rgba(223, 193, 139, 0.72)';
      ctx.fillText(`${seasonal.year} · NCUAIX WINTER EDITION`, w * 0.5, 892);
      break;
    }

    case 1: {
      // Prologue · Ex Libris & Tree Snapshot Record
      drawInnerPageChrome(ctx, w, h, 'PROLOGUE · 序章', '— I —');
      drawTippedPlate(ctx, images.postoffice, 92, 114, w - 184, 340, 'The Snowy Post Office · 冬夜星邮局');

      ctx.font = `400 48px ${FONT_CALLIGRAPHY}`;
      ctx.fillStyle = '#5d1c27';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('雪落成书，灯火记事', w * 0.5, 536);

      ctx.strokeStyle = 'rgba(168, 132, 86, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(160, 606);
      ctx.lineTo(w - 160, 606);
      ctx.stroke();

      ctx.font = `400 27px ${FONT_HAND}`;
      ctx.fillStyle = '#36281e';
      const lines = [
        `观星坐标 · ${cityName}（${coordLabel}）`,
        `树上已缀 · ${ornamentCount} 件手作 3D 挂饰`,
        `此刻灯火 · ${lightLabel}`,
        `云端回响 · 共收录 ${wishes.length} 封冬夜愿望`,
      ];
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, w * 0.5, 636 + idx * 46);
      });

      drawWaxStampBadge(ctx, w * 0.5, 876, 36, '冬');
      break;
    }

    case 2: {
      // Chapter I · Pine Clearing & Aurora Overture
      drawInnerPageChrome(ctx, w, h, 'CHAPTER I · 冬夜松林', '— II —');

      ctx.font = `400 48px ${FONT_CALLIGRAPHY}`;
      ctx.fillStyle = '#5d1c27';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('第一章 · 松林与极光序曲', w * 0.5, 118);

      ctx.font = `400 32px ${FONT_SCRIPT}`;
      ctx.fillStyle = 'rgba(140, 102, 62, 0.78)';
      ctx.fillText('An Overture of Snow & Aurora', w * 0.5, 178);

      // Decorative drop cap
      ctx.fillStyle = '#6e1b28';
      ctx.fillRect(72, 260, 92, 92);
      ctx.strokeStyle = '#dfc18b';
      ctx.lineWidth = 2;
      ctx.strokeRect(78, 266, 80, 80);
      ctx.font = `400 68px ${FONT_CALLIGRAPHY}`;
      ctx.fillStyle = '#f5dfb2';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('冬', 118, 308);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `400 28px ${FONT_HAND}`;
      ctx.fillStyle = '#2d221b';
      const lead = '夜铺开一片没有边界的雪地，五层叠枝的北欧云杉林立在雾气边缘。中央这棵松树上缠绕着一百六十颗暖金微灯，风起时，一千余片雪花斜斜落入灯影里。';
      const leadLines = wrapTextCJK(ctx, lead, w - 252);
      leadLines.forEach((ln, idx) => {
        ctx.fillText(ln, 182, 260 + idx * 46);
      });

      const bodyParas = [
        '当你抬头望向天穹，三层极光幕布正随夜色呼吸。把经纬度交给星图，猎户座与北斗便会按此刻的恒星时回到它们真正的位置。',
        '每一颗划落的炽金流星，都替远方的人捎来了一句不超过八十字的心愿。你可以轻点流星拆开火漆明信片，也可以把这本绘本翻到下一页，读一读雪夜里的全部回响。',
      ];
      let py = Math.max(418, 260 + leadLines.length * 46 + 26);
      for (const para of bodyParas) {
        const pLines = wrapTextCJK(ctx, para, w - 144);
        for (const ln of pLines) {
          ctx.fillText(ln, 72, py);
          py += 46;
        }
        py += 26;
      }

      drawEightPointStar(ctx, w * 0.5, 838, 18, 5, 11, 'rgba(176, 134, 72, 0.72)');
      ctx.font = `italic 500 20px ${FONT_SERIF}`;
      ctx.fillStyle = 'rgba(110, 86, 62, 0.74)';
      ctx.textAlign = 'center';
      ctx.fillText('“轻拭寒窗霜花，亦能窥见整片灯火。”', w * 0.5, 872);
      break;
    }

    case 3: {
      // Chapter II Left · Christmas Astronomical Almanac
      drawInnerPageChrome(ctx, w, h, 'CHAPTER II · 星辰历', '— III —');
      drawTippedPlate(ctx, images.polarbear, 116, 108, w - 232, 224, 'Under the Quiet Polar Dusk');

      // Live Countdown Banner
      ctx.fillStyle = 'rgba(104, 28, 38, 0.08)';
      ctx.fillRect(68, 396, w - 136, 98);
      ctx.strokeStyle = 'rgba(138, 42, 52, 0.34)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(68, 396, w - 136, 98);

      ctx.font = `500 20px ${FONT_SERIF}`;
      ctx.fillStyle = '#7c2432';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(seasonal.almanacTitle, w * 0.5, 412);

      ctx.font = `400 25px ${FONT_HAND}`;
      ctx.fillStyle = '#2e2018';
      ctx.fillText(seasonal.almanacCountdownLine, w * 0.5, 446);

      // Hand-drawn Orion constellation chart
      drawOrionChart(ctx, 88, 526, w - 176, 368);
      break;
    }

    case 4: {
      // Chapter II Right · Observer Notes
      drawInnerPageChrome(ctx, w, h, 'OBSERVER NOTES · 观星录', '— IV —');

      ctx.font = `400 46px ${FONT_CALLIGRAPHY}`;
      ctx.fillStyle = '#5d1c27';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('此刻头顶的冬夜星官', w * 0.5, 118);

      ctx.fillStyle = 'rgba(244, 236, 218, 0.76)';
      ctx.fillRect(72, 198, w - 144, 134);
      ctx.strokeStyle = 'rgba(168, 132, 86, 0.38)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(72, 198, w - 144, 134);

      ctx.font = `500 22px ${FONT_SERIF}`;
      ctx.fillStyle = '#6f4e30';
      ctx.fillText(`CURRENT OBSERVATORY · ${cityName}`, w * 0.5, 224);
      ctx.font = `600 30px ${FONT_SERIF}`;
      ctx.fillStyle = '#291f17';
      ctx.fillText(coordLabel, w * 0.5, 266);

      ctx.textAlign = 'left';
      ctx.font = `400 27px ${FONT_HAND}`;
      ctx.fillStyle = '#2d221b';
      const notes = [
        '十二月的夜晚，猎户座是最容易辨认的坐标。三颗等距排列的腰带星斜指东方最亮的天狼星，橙红的参宿四与蓝白的参宿七彼此遥望。',
        '本页所处的冬夜穹顶内置了八十余颗 J2000 亮星，在「天穹与灯火」抽屉里切换北京、漠河、伦敦或悉尼，便能看到不同纬度下的极星与南十字座。',
        '古人常在冬至与圣诞的寒夜里对流星许愿。这里每一道斜落的金线，都会忠实记录旅人的名字与一句话，被装订进后面的《旅人心愿集》。',
      ];
      let ny = 378;
      for (const note of notes) {
        const nl = wrapTextCJK(ctx, note, w - 144);
        for (const ln of nl) {
          ctx.fillText(ln, 72, ny);
          ny += 45;
        }
        ny += 24;
      }

      drawEightPointStar(ctx, w * 0.5, 864, 16, 4.5, 10, '#c9a24a');
      break;
    }

    case 5:
      drawAnthologyPage('CHAPTER III · 旅人心愿集（壹）', '— V —', 0, images.window, 'Warm Light Behind the Frost');
      break;
    case 6:
      drawAnthologyPage('CHAPTER III · 旅人心愿集（贰）', '— VI —', 2, null, '');
      break;
    case 7:
      drawAnthologyPage('CHAPTER IV · 旅人心愿集（叁）', '— VII —', 4, images.woodland, 'Winter Woodland Post');
      break;
    case 8:
      drawAnthologyPage('CHAPTER IV · 旅人心愿集（肆）', '— VIII —', 6, null, '');
      break;

    case 9: {
      // Music Interlude · Silent Night
      drawInnerPageChrome(ctx, w, h, 'INTERLUDE · 平安夜乐章', '— IX —');
      drawTippedPlate(ctx, images.kittens, 104, 110, w - 208, 300, 'Christmas Eve Melody by the Hearth');

      ctx.font = `400 44px ${FONT_CALLIGRAPHY}`;
      ctx.fillStyle = '#5d1c27';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('平安夜 · 八音盒手抄谱', w * 0.5, 476);

      drawSilentNightStaff(ctx, 64, 548, w - 128, 316);

      ctx.font = `400 22px ${FONT_HAND}`;
      ctx.fillStyle = 'rgba(92, 70, 50, 0.8)';
      ctx.fillText('开启「天穹与灯火 → 圣诞八音盒」，翻页时会响起轻柔纸声', w * 0.5, 892);
      break;
    }

    case 10:
      drawAnthologyPage('CHAPTER V · 旅人心愿集（伍）', '— X —', 8, null, '', true);
      break;

    case 11: {
      // Ex Libris · Collector Bookplate
      drawInnerPageChrome(ctx, w, h, 'EX LIBRIS · 藏书票', '— XI —');

      ctx.save();
      ctx.strokeStyle = '#6e1b28';
      ctx.lineWidth = 3;
      ctx.strokeRect(102, 146, w - 204, h - 292);
      ctx.strokeStyle = '#b98f4d';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(116, 160, w - 232, h - 320);

      drawEightPointStar(ctx, w * 0.5, 250, 34, 9, 21, '#c9a24a');

      ctx.font = `600 32px ${FONT_SERIF}`;
      ctx.fillStyle = '#5d1c27';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('EX LIBRIS', w * 0.5, 306);

      ctx.font = `400 54px ${FONT_CALLIGRAPHY}`;
      ctx.fillStyle = '#2d1f18';
      ctx.fillText('冬夜圣诞树 · 珍藏本', w * 0.5, 360);

      ctx.strokeStyle = 'rgba(168, 132, 86, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(190, 444);
      ctx.lineTo(w - 190, 444);
      ctx.stroke();

      ctx.font = `400 28px ${FONT_HAND}`;
      ctx.fillStyle = '#38291f';
      ctx.fillText(`当前珍藏心愿：${wishes.length} 封`, w * 0.5, 488);
      ctx.fillText(`树上挂饰数量：${ornamentCount} 件`, w * 0.5, 540);
      ctx.fillText(`灯串氛围模式：${lightLabel}`, w * 0.5, 592);

      ctx.font = `400 28px ${FONT_HAND}`;
      ctx.fillStyle = '#6e1b28';
      ctx.fillText('愿这棵为你点亮的圣诞树', w * 0.5, 682);
      ctx.fillText('盛满冬夜的星光、温柔与重逢。', w * 0.5, 728);

      drawWaxStampBadge(ctx, w * 0.5, 816, 30, '礼');
      ctx.restore();
      break;
    }

    case 12: {
      // Colophon
      drawInnerPageChrome(ctx, w, h, 'COLOPHON · 题跋', '— XII —');
      drawEightPointStar(ctx, w * 0.5, 336, 28, 7, 17, '#c9a24a');

      ctx.font = `400 42px ${FONT_CALLIGRAPHY}`;
      ctx.fillStyle = '#5d1c27';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('冬夜圣诞树 · Winter Pine', w * 0.5, 404);

      ctx.font = `400 26px ${FONT_HAND}`;
      ctx.fillStyle = '#403025';
      ctx.fillText('二〇二六年圣诞特辑 · 实时装订本', w * 0.5, 476);

      ctx.font = `500 20px ${FONT_SERIF}`;
      ctx.fillStyle = 'rgba(108, 86, 64, 0.78)';
      ctx.fillText('Built with Three.js · GLSL Aurora · Web Audio API', w * 0.5, 548);
      ctx.fillText('Synced via Supabase PostgREST Wish Wall', w * 0.5, 584);

      ctx.font = `400 22px ${FONT_HAND}`;
      ctx.fillStyle = 'rgba(108, 86, 64, 0.85)';
      ctx.fillText(seasonal.bookCoverNote, w * 0.5, 672);
      break;
    }

    case 13:
    default: {
      // Hardcover Back Cover
      drawClothGrain(ctx, w, h, '#52151f');
      drawDoubleGoldBorder(ctx, w, h, 34, 'rgba(223, 193, 139, 0.78)');
      drawEightPointStar(ctx, w * 0.5, h * 0.45, 54, 14, 34, '#dfc18b');

      ctx.font = `400 38px ${FONT_SCRIPT}`;
      ctx.fillStyle = 'rgba(240, 218, 170, 0.86)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('Merry Christmas & Peaceful Night', w * 0.5, h * 0.56);

      ctx.font = `500 18px ${FONT_SERIF}`;
      ctx.fillStyle = 'rgba(223, 193, 139, 0.62)';
      ctx.fillText('NCUAIX · WINTER PINE', w * 0.5, h * 0.65);
      break;
    }
  }
}

/**
 * True Three.js 3D curved-page hardcover storybook modal with arc-length-preserving
 * page-turning physics, watercolor plates, seasonal astronomical almanac, and live
 * auto-typeset visitor wishes.
 */
export function createFlipbookModal({
  modalEl,
  getBookContext,
  onOpenChange,
  onRequestWrite,
  onPageTurnSound,
}) {
  if (!modalEl) {
    return {
      isOpen: () => false,
      open: () => {},
      close: () => {},
      setWishes: () => {},
      turnBy: () => {},
      turnTo: () => {},
      dispose: () => {},
    };
  }

  const backdropEl = modalEl.querySelector('.wish-card-backdrop');
  const stageEl = modalEl.querySelector('#flipbook-stage');
  const canvasEl = modalEl.querySelector('#flipbook-canvas');
  const loadingEl = modalEl.querySelector('#flipbook-loading');
  const pageIndicatorEl = modalEl.querySelector('#flipbook-page-indicator');
  const chapterBtns = Array.from(modalEl.querySelectorAll('#flipbook-chapters .book-chapter-btn'));
  const prevBtn = modalEl.querySelector('#btn-book-prev');
  const nextBtn = modalEl.querySelector('#btn-book-next');
  const writeBtn = modalEl.querySelector('#btn-book-write');
  const closeBtn = modalEl.querySelector('#btn-book-close');

  let isOpenState = false;
  let openCount = 0; // 0 = closed front cover, 1..6 = open spreads, 7 = closed back cover
  let wishes = [];

  // Lazy WebGL state
  let renderer = null;
  let scene = null;
  let camera = null;
  let bookRoot = null;
  let bookmarkMesh = null;
  let sheets = [];
  let rafId = 0;
  let lastTimeMs = 0;
  let animElapsed = 0;
  let initPromise = null;
  let texturesDirty = true;

  // Artwork cache
  const artImages = {};
  let artStarted = false;

  // Interactive camera / tilt / zoom
  let yaw = 0;
  let pitch = 0.08;
  let targetYaw = 0;
  let targetPitch = 0.08;
  let velYaw = 0;
  let velPitch = 0;
  let userZoom = 1;
  let targetZoom = 1;
  let lookX = PAGE_W * 0.46;
  let targetLookX = PAGE_W * 0.46;

  // Preallocated centerline buffers for zero-GC page bending
  const cxBuf = new Float32Array(SEG_X + 1);
  const czBuf = new Float32Array(SEG_X + 1);
  const angBuf = new Float32Array(SEG_X + 1);

  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const activePointers = new Map();
  let pointerDownInfo = null;
  let pinchStartDist = 0;
  let pinchStartZoom = 1;

  const staggerTimers = [];
  function clearStaggerTimers() {
    while (staggerTimers.length > 0) {
      clearTimeout(staggerTimers.pop());
    }
  }

  function loadArtAssets() {
    if (artStarted) return;
    artStarted = true;
    for (const [key, url] of Object.entries(ART_URLS)) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        artImages[key] = img;
        texturesDirty = true;
        if (isOpenState && sheets.length > 0) {
          redrawAllFaces();
        }
      };
      img.src = url;
    }
  }

  function buildContextData() {
    const ext = getBookContext?.() || {};
    return {
      wishes,
      cityName: ext.cityName || '南昌',
      lat: ext.lat ?? 28.7,
      lon: ext.lon ?? 115.9,
      coordLabel: ext.coordLabel || '',
      ornamentCount: ext.ornamentCount ?? 0,
      lightMode: ext.lightMode || 'warm',
      ownerTitle: ext.ownerTitle || '',
      isVisitorMode: Boolean(ext.isVisitorMode),
    };
  }

  function redrawAllFaces() {
    if (sheets.length === 0) return;
    const ctxData = buildContextData();
    for (const sheet of sheets) {
      renderFaceCanvas(sheet.frontCanvas, sheet.frontIdx, ctxData, artImages);
      sheet.frontTex.needsUpdate = true;
      renderFaceCanvas(sheet.backCanvas, sheet.backIdx, ctxData, artImages);
      sheet.backTex.needsUpdate = true;
    }
    texturesDirty = false;
  }

  function syncChapterAndPageUI() {
    const labels = [
      '封面 · 共 7 折',
      '序章 · 第 1–2 页',
      '星辰历 · 第 3–4 页',
      '心愿集 壹–贰 · 第 5–6 页',
      '心愿集 叁–肆 · 第 7–8 页',
      '平安夜乐章 · 第 9–10 页',
      '藏书票与题跋 · 第 11–12 页',
      '封底 · 共 7 折',
    ];
    if (pageIndicatorEl) {
      pageIndicatorEl.textContent = labels[clamp(openCount, 0, labels.length - 1)];
    }
    if (prevBtn) prevBtn.disabled = openCount <= 0;
    if (nextBtn) nextBtn.disabled = openCount >= SHEET_COUNT;

    let activeChapter = openCount;
    if (openCount === 4) activeChapter = 3;
    if (openCount === 7) activeChapter = 6;
    chapterBtns.forEach((btn) => {
      const sheetTarget = Number(btn.dataset.sheet);
      btn.classList.toggle('is-active', sheetTarget === activeChapter);
    });

    if (openCount === 0) {
      targetLookX = PAGE_W * 0.46;
    } else if (openCount === SHEET_COUNT) {
      targetLookX = -PAGE_W * 0.46;
    } else {
      targetLookX = 0;
    }
  }

  function deformSheet(sheet, force = false) {
    const p = sheet.progress;
    const archEnv = Math.sin(p * Math.PI);
    const dx = PAGE_W / SEG_X;

    const zRight = (SHEET_COUNT - 1 - sheet.index) * STACK_STEP;
    const zLeft = sheet.index * STACK_STEP;
    const spineZ = THREE.MathUtils.lerp(zRight, zLeft, p);
    const curlAmp = sheet.isHardcover ? 0.045 : 0.44;

    cxBuf[0] = 0;
    czBuf[0] = spineZ;
    angBuf[0] = p * Math.PI;

    for (let k = 1; k <= SEG_X; k += 1) {
      const u = k / SEG_X;
      const lag = -sheet.turnDir * curlAmp * archEnv * Math.pow(u, 1.28);
      // Zero-net-offset symmetric gutter arch (cos integrates to 0 across page width)
      // disabled while book is closed so inner pages never poke through hardcover boards
      const isBookOpen = openCount > 0 && openCount < SHEET_COUNT;
      const gutter =
        sheet.isHardcover || !isBookOpen
          ? 0
          : Math.cos(u * Math.PI) * 0.022 * (1 - archEnv) * (p > 0.5 ? -1 : 1);
      const a = clamp(p * Math.PI + lag + gutter, -0.06, Math.PI + 0.06);
      const lift = archEnv * 0.055 * Math.sin(u * Math.PI * 0.85);
      angBuf[k] = a;
      cxBuf[k] = cxBuf[k - 1] + Math.cos(a) * dx;
      czBuf[k] = czBuf[k - 1] + Math.sin(a) * dx + lift * (k === 1 ? 1 : 0.08);
    }

    const posAttr = sheet.geometry.attributes.position;
    const norAttr = sheet.geometry.attributes.normal;
    const pa = posAttr.array;
    const na = norAttr.array;
    const bp = sheet.basePositions;
    const bn = sheet.baseNormals;
    const count = pa.length / 3;

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const x0 = bp[i3];
      const y0 = bp[i3 + 1];
      const z0 = bp[i3 + 2];
      const k = Math.min(SEG_X, Math.max(0, Math.round((x0 / PAGE_W) * SEG_X)));
      const a = angBuf[k];
      const c = Math.cos(a);
      const s = Math.sin(a);

      pa[i3] = cxBuf[k] - s * z0;
      pa[i3 + 1] = y0;
      pa[i3 + 2] = czBuf[k] + c * z0;

      const nx0 = bn[i3];
      const ny0 = bn[i3 + 1];
      const nz0 = bn[i3 + 2];
      na[i3] = nx0 * c - nz0 * s;
      na[i3 + 1] = ny0;
      na[i3 + 2] = nx0 * s + nz0 * c;
    }

    posAttr.needsUpdate = true;
    norAttr.needsUpdate = true;
    if (force) {
      sheet.geometry.computeBoundingSphere();
    }
    sheet.dirty = false;
  }

  function initWebGL() {
    if (renderer) return;
    const w = stageEl?.clientWidth || window.innerWidth;
    const h = stageEl?.clientHeight || window.innerHeight;
    const isMobile = window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 768;

    scene = new THREE.Scene();

    camera = new THREE.PerspectiveCamera(36, w / Math.max(h, 1), 0.1, 40);

    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setSize(w, h, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    // Warm desk-lamp & cool winter fill lighting
    const hemi = new THREE.HemisphereLight(0xc8daf5, 0x2b1e16, 0.92);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1dc, 1.48);
    key.position.set(2.4, 3.2, 5.2);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x88aad9, 0.62);
    rim.position.set(-3.2, 1.8, -2.6);
    scene.add(rim);

    bookRoot = new THREE.Group();
    scene.add(bookRoot);

    // Rounded burgundy cloth spine backing behind all pages
    const spineGeo = new THREE.CylinderGeometry(0.088, 0.088, PAGE_H + 0.02, 14, 1, false, Math.PI, Math.PI);
    const spineMat = new THREE.MeshStandardMaterial({
      color: 0x47151d,
      roughness: 0.72,
      metalness: 0.08,
    });
    const spineMesh = new THREE.Mesh(spineGeo, spineMat);
    spineMesh.position.set(0, 0, -0.026);
    bookRoot.add(spineMesh);

    // Hanging crimson satin bookmark ribbon
    const ribbonGeo = new THREE.PlaneGeometry(0.075, 0.34, 1, 6);
    ribbonGeo.translate(0, -0.17, 0);
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0x9c1e30,
      roughness: 0.48,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    bookmarkMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    bookmarkMesh.position.set(0.02, -PAGE_H * 0.5 + 0.02, -0.015);
    bookRoot.add(bookmarkMesh);

    const spineEdgeMat = new THREE.MeshStandardMaterial({ color: 0x47151d, roughness: 0.72 });
    const coverEdgeMat = new THREE.MeshStandardMaterial({ color: 0x561620, roughness: 0.64 });
    const gildedEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xdcc497,
      metalness: 0.42,
      roughness: 0.38,
    });
    const topBottomEdgeMat = new THREE.MeshStandardMaterial({ color: 0xe7dcc7, roughness: 0.55 });

    const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy?.() || 1);
    sheets = [];

    for (let i = 0; i < SHEET_COUNT; i += 1) {
      const isHardcover = i === 0 || i === SHEET_COUNT - 1;
      const thickness = isHardcover ? 0.016 : 0.0065;
      const geo = new THREE.BoxGeometry(PAGE_W, PAGE_H, thickness, SEG_X, SEG_Y, 1);
      geo.translate(PAGE_W / 2, 0, 0);

      const posAttr = geo.attributes.position;
      const norAttr = geo.attributes.normal;
      posAttr.setUsage(THREE.DynamicDrawUsage);
      norAttr.setUsage(THREE.DynamicDrawUsage);

      const basePositions = new Float32Array(posAttr.array);
      const baseNormals = new Float32Array(norAttr.array);

      const frontCanvas = document.createElement('canvas');
      frontCanvas.width = TEX_W;
      frontCanvas.height = TEX_H;
      const backCanvas = document.createElement('canvas');
      backCanvas.width = TEX_W;
      backCanvas.height = TEX_H;

      const frontTex = new THREE.CanvasTexture(frontCanvas);
      frontTex.colorSpace = THREE.SRGBColorSpace;
      frontTex.anisotropy = maxAniso;
      const backTex = new THREE.CanvasTexture(backCanvas);
      backTex.colorSpace = THREE.SRGBColorSpace;
      backTex.anisotropy = maxAniso;

      const frontMat = new THREE.MeshStandardMaterial({
        map: frontTex,
        roughness: isHardcover ? 0.52 : 0.82,
        metalness: isHardcover ? 0.14 : 0.03,
      });
      const backMat = new THREE.MeshStandardMaterial({
        map: backTex,
        roughness: isHardcover ? 0.52 : 0.82,
        metalness: isHardcover ? 0.14 : 0.03,
      });

      const mats = [
        isHardcover ? coverEdgeMat : gildedEdgeMat, // +X fore-edge
        spineEdgeMat,                               // -X spine
        isHardcover ? coverEdgeMat : topBottomEdgeMat, // +Y top
        isHardcover ? coverEdgeMat : topBottomEdgeMat, // -Y bottom
        frontMat,                                   // +Z front face (visible on right)
        backMat,                                    // -Z back face (visible on left)
      ];

      const mesh = new THREE.Mesh(geo, mats);
      bookRoot.add(mesh);

      const sheet = {
        index: i,
        frontIdx: i * 2,
        backIdx: i * 2 + 1,
        isHardcover,
        mesh,
        geometry: geo,
        basePositions,
        baseNormals,
        frontCanvas,
        backCanvas,
        frontTex,
        backTex,
        progress: i < openCount ? 1 : 0,
        target: i < openCount ? 1 : 0,
        turnDir: 1,
        dirty: true,
      };
      sheets.push(sheet);
      deformSheet(sheet, true);
    }

    redrawAllFaces();
    fitCamera();
  }

  function fitCamera() {
    if (!renderer || !camera || !stageEl) return;
    const w = stageEl.clientWidth || window.innerWidth;
    const h = stageEl.clientHeight || window.innerHeight;
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);

    const vFovRad = THREE.MathUtils.degToRad(camera.fov);
    const tanHalfV = Math.tan(vFovRad * 0.5);
    const tanHalfH = tanHalfV * camera.aspect;

    // Fit full 2-page spread comfortably on both portrait mobile (360px) and desktop
    const spreadW = PAGE_W * 2 * 1.12;
    const spreadH = PAGE_H * 1.18;
    const distV = (spreadH * 0.5) / Math.max(tanHalfV, 0.01);
    const distH = (spreadW * 0.5) / Math.max(tanHalfH, 0.01);
    const baseDist = Math.max(distV, distH);

    camera.position.set(0, 0.04, baseDist / Math.max(userZoom, 0.8));
    camera.lookAt(0, 0, 0);
  }

  function startLoop() {
    if (rafId) return;
    lastTimeMs = performance.now();
    const tick = (nowMs) => {
      if (!isOpenState) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
      const dt = Math.min((nowMs - lastTimeMs) / 1000, 0.05);
      lastTimeMs = nowMs;
      animElapsed += dt;

      // Smooth orbit inertia
      targetYaw += velYaw;
      targetPitch += velPitch;
      velYaw *= 0.88;
      velPitch *= 0.88;
      targetYaw = clamp(targetYaw, -0.48, 0.48);
      targetPitch = clamp(targetPitch, -0.32, 0.42);
      yaw += (targetYaw - yaw) * Math.min(1, dt * 10);
      pitch += (targetPitch - pitch) * Math.min(1, dt * 10);
      lookX += (targetLookX - lookX) * Math.min(1, dt * 7);

      const prevZoom = userZoom;
      userZoom += (targetZoom - userZoom) * Math.min(1, dt * 12);
      if (Math.abs(userZoom - prevZoom) > 0.001) {
        fitCamera();
      }

      if (bookRoot) {
        bookRoot.rotation.y = yaw;
        bookRoot.rotation.x = pitch;
        bookRoot.position.x = -lookX;
      }

      if (bookmarkMesh) {
        bookmarkMesh.rotation.z = Math.sin(animElapsed * 1.45) * 0.045;
        bookmarkMesh.rotation.x = Math.sin(animElapsed * 1.1 + 0.6) * 0.03;
      }

      for (const sheet of sheets) {
        const diff = sheet.target - sheet.progress;
        if (Math.abs(diff) > 0.0006) {
          const speed = sheet.isHardcover ? 2.4 : 2.9;
          const step = Math.sign(diff) * Math.min(Math.abs(diff), dt * speed * (0.35 + Math.abs(diff) * 0.95));
          sheet.progress += step;
          sheet.dirty = true;
        } else if (sheet.progress !== sheet.target) {
          sheet.progress = sheet.target;
          sheet.dirty = true;
        }
        if (sheet.dirty) {
          deformSheet(sheet, sheet.progress === sheet.target);
        }
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function turnTo(targetIndex, { playSound = true } = {}) {
    const next = clamp(Math.round(targetIndex), 0, SHEET_COUNT);
    if (next === openCount) return;

    clearStaggerTimers();
    const goingForward = next > openCount;
    const indices = [];
    if (goingForward) {
      for (let i = openCount; i < next; i += 1) indices.push(i);
    } else {
      for (let i = openCount - 1; i >= next; i -= 1) indices.push(i);
    }

    openCount = next;
    sheets.forEach((s) => {
      s.dirty = true;
    });
    syncChapterAndPageUI();

    indices.forEach((sheetIdx, order) => {
      const applyFlip = () => {
        const sheet = sheets[sheetIdx];
        if (!sheet) return;
        sheet.turnDir = goingForward ? 1 : -1;
        sheet.target = goingForward ? 1 : 0;
        sheet.dirty = true;
        if (playSound && isOpenState) {
          onPageTurnSound?.();
        }
      };
      if (order === 0) {
        applyFlip();
      } else {
        staggerTimers.push(window.setTimeout(applyFlip, order * 95));
      }
    });
  }

  function turnBy(delta) {
    turnTo(openCount + delta);
  }

  function handlePointerDown(event) {
    if (!isOpenState) return;
    canvasEl.setPointerCapture?.(event.pointerId);
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartZoom = targetZoom;
      pointerDownInfo = null;
      return;
    }

    if (activePointers.size === 1) {
      pointerDownInfo = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        startMs: performance.now(),
        moved: false,
      };
      velYaw = 0;
      velPitch = 0;
    }
  }

  function handlePointerMove(event) {
    if (!isOpenState || !activePointers.has(event.pointerId)) return;
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (activePointers.size === 2 && pinchStartDist > 10) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      targetZoom = clamp(pinchStartZoom * (dist / pinchStartDist), 1.0, 2.15);
      return;
    }

    if (pointerDownInfo && pointerDownInfo.id === event.pointerId) {
      const dx = event.clientX - pointerDownInfo.lastX;
      const dy = event.clientY - pointerDownInfo.lastY;
      pointerDownInfo.lastX = event.clientX;
      pointerDownInfo.lastY = event.clientY;

      const totalDist = Math.hypot(
        event.clientX - pointerDownInfo.startX,
        event.clientY - pointerDownInfo.startY
      );
      if (totalDist > 10) pointerDownInfo.moved = true;

      if (pointerDownInfo.moved && userZoom > 1.05) {
        targetYaw += dx * 0.0055;
        targetPitch += dy * 0.0045;
      } else if (pointerDownInfo.moved) {
        targetYaw += dx * 0.0045;
        targetPitch += dy * 0.0038;
        velYaw = dx * 0.0018;
        velPitch = dy * 0.0012;
      }
    }
  }

  function handlePointerUp(event) {
    activePointers.delete(event.pointerId);
    if (activePointers.size < 2) pinchStartDist = 0;

    if (!pointerDownInfo || pointerDownInfo.id !== event.pointerId) return;
    const info = pointerDownInfo;
    pointerDownInfo = null;

    const totalDx = event.clientX - info.startX;
    const totalDy = event.clientY - info.startY;
    const totalDist = Math.hypot(totalDx, totalDy);
    const dtMs = performance.now() - info.startMs;

    // Horizontal swipe turns pages when not zoomed in
    if (
      userZoom <= 1.08 &&
      Math.abs(totalDx) > 42 &&
      Math.abs(totalDx) > Math.abs(totalDy) * 1.4
    ) {
      turnBy(totalDx < 0 ? 1 : -1);
      return;
    }

    // Genuine click/tap raycasts which side of the book was touched
    if (totalDist <= 10 && dtMs < 550 && renderer && camera && sheets.length > 0) {
      if (openCount === 0) {
        turnTo(1);
        return;
      }
      if (openCount === SHEET_COUNT) {
        turnTo(SHEET_COUNT - 1);
        return;
      }
      const rect = canvasEl.getBoundingClientRect();
      pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(sheets.map((s) => s.mesh), false);
      if (hits.length > 0) {
        const localHit = bookRoot.worldToLocal(hits[0].point.clone());
        if (localHit.x >= 0) turnBy(1);
        else turnBy(-1);
      } else {
        if (event.clientX > rect.left + rect.width * 0.5) turnBy(1);
        else turnBy(-1);
      }
    }
  }

  function handleWheel(event) {
    if (!isOpenState) return;
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    targetZoom = clamp(targetZoom * factor, 1.0, 2.15);
  }

  function handleResize() {
    if (isOpenState) {
      fitCamera();
    }
  }

  async function ensureReady() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      if (loadingEl) loadingEl.hidden = false;
      loadArtAssets();
      try {
        await Promise.race([
          loadCardFonts(),
          new Promise((resolve) => window.setTimeout(resolve, 650)),
        ]);
      } catch {
        // Proceed with fallback fonts gracefully
      }
      initWebGL();
      if (loadingEl) loadingEl.hidden = true;
    })();
    return initPromise;
  }

  async function open(initialSheet = null) {
    isOpenState = true;
    modalEl.classList.add('is-open');
    modalEl.setAttribute('aria-hidden', 'false');
    onOpenChange?.(true);

    targetYaw = 0;
    targetPitch = 0.08;
    targetZoom = 1;
    velYaw = 0;
    velPitch = 0;

    await ensureReady();
    if (!isOpenState) return;

    if (texturesDirty) {
      redrawAllFaces();
    }
    syncChapterAndPageUI();
    fitCamera();
    startLoop();

    if (typeof initialSheet === 'number') {
      turnTo(initialSheet, { playSound: false });
    }
  }

  function close() {
    if (!isOpenState) return;
    isOpenState = false;
    clearStaggerTimers();
    stopLoop();
    activePointers.clear();
    pointerDownInfo = null;
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    onOpenChange?.(false);
  }

  function setWishes(nextWishes) {
    wishes = Array.isArray(nextWishes) ? nextWishes : [];
    texturesDirty = true;
    if (isOpenState && sheets.length > 0) {
      redrawAllFaces();
    }
  }

  // Bind UI & gestures
  canvasEl?.addEventListener('pointerdown', handlePointerDown);
  canvasEl?.addEventListener('pointermove', handlePointerMove);
  canvasEl?.addEventListener('pointerup', handlePointerUp);
  canvasEl?.addEventListener('pointercancel', handlePointerUp);
  canvasEl?.addEventListener('wheel', handleWheel, { passive: false });
  window.addEventListener('resize', handleResize);

  backdropEl?.addEventListener('click', close);
  closeBtn?.addEventListener('click', close);
  prevBtn?.addEventListener('click', () => turnBy(-1));
  nextBtn?.addEventListener('click', () => turnBy(1));
  writeBtn?.addEventListener('click', () => {
    close();
    onRequestWrite?.();
  });

  chapterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.sheet);
      if (Number.isFinite(target)) {
        turnTo(target);
      }
    });
  });

  function dispose() {
    close();
    canvasEl?.removeEventListener('pointerdown', handlePointerDown);
    canvasEl?.removeEventListener('pointermove', handlePointerMove);
    canvasEl?.removeEventListener('pointerup', handlePointerUp);
    canvasEl?.removeEventListener('pointercancel', handlePointerUp);
    canvasEl?.removeEventListener('wheel', handleWheel);
    window.removeEventListener('resize', handleResize);
    if (renderer) {
      renderer.dispose();
      renderer = null;
    }
  }

  return {
    isOpen: () => isOpenState,
    open,
    close,
    setWishes,
    turnBy,
    turnTo,
    dispose,
  };
}
