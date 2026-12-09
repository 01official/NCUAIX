/**
 * High-craft Vintage Christmas Postcard & Stationery Texture Generator.
 *
 * Synthesizes themed stationery outer borders, gold-foil cover plates +
 * PBR normal/surface relief maps, tipped-in inside-left collector postcards,
 * perforated serrated vintage stamps & postal cancellations for the writing sheet,
 * and coordinated card backs.
 */
import { loadCardFonts } from './slotText.js';

export const COVER_W = 940;
export const COVER_H = 1316;
export const INSIDE_LEFT_W = 1170;
export const INSIDE_LEFT_H = 1640;
export const SHEET_W_PX = 1170;
export const SHEET_H_PX = 1695;

// Central artwork window on cover (leaving room for gold title + bottom 3D wax seal)
export const COVER_PLATE_BOX = [88, 212, 764, 628]; // [x, y, w, h] in 940x1316 px

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function makeRng(seedStart = 4219) {
  let seed = seedStart;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

let cachedPaperGrainTile = null;

function getPaperGrainTile() {
  if (cachedPaperGrainTile) return cachedPaperGrainTile;
  const size = 256;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tCtx = tile.getContext('2d');
  if (tCtx) {
    const rand = makeRng(4219);
    for (let i = 0; i < 1400; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.65 + rand() * 1.45;
      tCtx.fillStyle = rand() > 0.48 ? 'rgba(255,255,255,0.22)' : 'rgba(116,96,76,0.068)';
      tCtx.beginPath();
      tCtx.arc(x, y, r, 0, Math.PI * 2);
      tCtx.fill();
    }
  }
  cachedPaperGrainTile = tile;
  return tile;
}

/** Fill canvas with fast tileable cold-press cotton paper grain + soft radial tone. */
export function fillCottonPaper(ctx, w, h, baseHex = '#fbf7ee') {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.44, w * 0.1, w * 0.5, h * 0.5, w * 0.85);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(1, 'rgba(138, 118, 96, 0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const pattern = ctx.createPattern(getPaperGrainTile(), 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
  }
}

/** Cover-fit draw of an image (or cropped subrect `[x, y, w, h]` normalized) into target rect. */
function drawFittedCrop(ctx, img, cropNorm, dx, dy, dw, dh) {
  if (!img || !img.width || !img.height) return;
  const sxBase = cropNorm ? img.width * cropNorm[0] : 0;
  const syBase = cropNorm ? img.height * cropNorm[1] : 0;
  const swBase = cropNorm ? img.width * cropNorm[2] : img.width;
  const shBase = cropNorm ? img.height * cropNorm[3] : img.height;

  const srcRatio = swBase / shBase;
  const dstRatio = dw / dh;
  let sx = sxBase;
  let sy = syBase;
  let sw = swBase;
  let sh = shBase;

  if (srcRatio > dstRatio) {
    sw = shBase * dstRatio;
    sx = sxBase + (swBase - sw) * 0.5;
  } else {
    sh = swBase / dstRatio;
    sy = syBase + (shBase - sh) * 0.5;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

/** Draw tracked serif/caps typography manually since Canvas2D letterSpacing varies by browser. */
function drawTrackedText(ctx, text, cx, y, trackingPx) {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * trackingPx;
  let x = cx - totalW * 0.5;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], x, y);
    x += widths[i] + trackingPx;
  }
  ctx.textAlign = prevAlign;
}

function drawFourPointStar(ctx, x, y, r, fillStyle) {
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

function drawRibbonBowMotif(ctx, x, y, scale, rot, color = '#a3262d') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Left & right ribbon loops
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-18, -16, -34, -4, -22, 8);
  ctx.bezierCurveTo(-14, 13, -4, 4, 0, 0);
  ctx.bezierCurveTo(18, -16, 34, -4, 22, 8);
  ctx.bezierCurveTo(14, 13, 4, 4, 0, 0);
  ctx.stroke();

  // Flowing tails
  ctx.beginPath();
  ctx.moveTo(-2, 2);
  ctx.quadraticCurveTo(-12, 16, -22, 25);
  ctx.moveTo(2, 2);
  ctx.quadraticCurveTo(12, 16, 22, 25);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHollySprig(ctx, x, y, scale, rot, leafColor = '#557249', berryColor = '#a6262c') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);

  const drawLeaf = (angle) => {
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = leafColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(10, -10, 7, -18);
    ctx.quadraticCurveTo(12, -23, 0, -29);
    ctx.quadraticCurveTo(-12, -23, -7, -18);
    ctx.quadraticCurveTo(-10, -10, 0, 0);
    ctx.fill();
    ctx.restore();
  };
  drawLeaf(-0.55);
  drawLeaf(0.65);

  ctx.fillStyle = berryColor;
  for (const [bx, by] of [
    [-3, 1],
    [3, 2],
    [0, -3],
  ]) {
    ctx.beginPath();
    ctx.arc(bx, by, 3.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawScallopedLaceBorder(ctx, x, y, w, h, radius = 14) {
  ctx.save();
  ctx.fillStyle = '#fcf8f0';
  ctx.shadowColor = 'rgba(40, 10, 12, 0.25)';
  ctx.shadowBlur = 8;

  // Draw creamy scalloped doily backing rim
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.shadowBlur = 0;

  const drawScallopsLine = (x1, y1, x2, y2, nx, ny) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const count = Math.max(4, Math.round(len / (radius * 1.95)));
    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      ctx.fillStyle = '#fcf8f0';
      ctx.beginPath();
      ctx.arc(px + nx * 2, py + ny * 2, radius, 0, Math.PI * 2);
      ctx.fill();

      // Eyelet lace punch-hole placed along outer scalloped petal
      ctx.fillStyle = '#9b1c26';
      ctx.beginPath();
      ctx.arc(px + nx * (radius * 0.52), py + ny * (radius * 0.52), radius * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  drawScallopsLine(x + radius, y, x + w - radius, y, 0, -1);
  drawScallopsLine(x + radius, y + h, x + w - radius, y + h, 0, 1);
  drawScallopsLine(x, y + radius, x, y + h - radius, -1, 0);
  drawScallopsLine(x + w, y + radius, x + w, y + h - radius, 1, 0);

  // Clean inner cream frame covering inner half of scallop circles
  ctx.fillStyle = '#fcf8f0';
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  ctx.restore();
}

/**
 * Draw themed cardstock background/border matching the edition's postcard aesthetic.
 * Optionally draws onto `foilMaskCtx` (grayscale 0..255) for gold foil embossing.
 */
export function drawThemedBackdrop(ctx, w, h, edition, foilMaskCtx = null) {
  const style = edition.coverStyle;
  const rand = makeRng(style.length * 1337 + 91);

  if (style === 'ivory-bows') {
    fillCottonPaper(ctx, w, h, '#fbf6eb', 1011);
    for (let i = 0; i < 24; i += 1) {
      const rx = (0.06 + rand() * 0.88) * w;
      const ry = (0.05 + rand() * 0.9) * h;
      const distX = Math.abs(rx - w * 0.5) / w;
      const distY = Math.abs(ry - h * 0.44) / h;
      if (distX < 0.36 && distY < 0.28) continue;
      const pick = rand();
      if (pick < 0.36) {
        drawRibbonBowMotif(ctx, rx, ry, 0.8 + rand() * 0.35, (rand() - 0.5) * 0.7, '#a5262e');
      } else if (pick < 0.68) {
        drawHollySprig(ctx, rx, ry, 0.85 + rand() * 0.3, rand() * Math.PI * 2);
      } else {
        const sr = 5 + rand() * 6;
        drawFourPointStar(ctx, rx, ry, sr, '#cfa852');
        if (foilMaskCtx) drawFourPointStar(foilMaskCtx, rx, ry, sr, '#f2f2f2');
      }
    }
    ctx.strokeStyle = 'rgba(130, 134, 82, 0.62)';
    ctx.lineWidth = Math.max(2, w * 0.0028);
    ctx.strokeRect(w * 0.038, w * 0.038, w * 0.924, h - w * 0.076);
  } else if (style === 'candy-crimson') {
    fillCottonPaper(ctx, w, h, '#9e1c26', 2022);
    // Soft winter snow polka pattern
    for (let i = 0; i < 160; i += 1) {
      const sx = rand() * w;
      const sy = rand() * h;
      const sr = 1.5 + rand() * 3.4;
      ctx.fillStyle = `rgba(255, 248, 240, ${0.28 + rand() * 0.45})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    // 45-degree airmail diagonal candy-stripe band around inner frame
    const band = Math.round(w * 0.036);
    ctx.save();
    ctx.beginPath();
    ctx.rect(band * 0.65, band * 0.65, w - band * 1.3, h - band * 1.3);
    ctx.rect(band * 1.65, band * 1.65, w - band * 3.3, h - band * 3.3);
    ctx.clip('evenodd');
    ctx.fillStyle = '#fcf7ef';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b4232d';
    const step = band * 1.15;
    for (let d = -h; d < w + h; d += step * 2) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + step, 0);
      ctx.lineTo(d + step - h, h);
      ctx.lineTo(d - h, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (style === 'lace-crimson') {
    fillCottonPaper(ctx, w, h, '#991a24', 3033);
    for (let i = 0; i < 95; i += 1) {
      const sx = rand() * w;
      const sy = rand() * h;
      const sr = 2.4 + rand() * 5.2;
      if (rand() > 0.42) {
        drawFourPointStar(ctx, sx, sy, sr, 'rgba(235, 200, 114, 0.78)');
        if (foilMaskCtx) drawFourPointStar(foilMaskCtx, sx, sy, sr, '#dcdcdc');
      } else {
        ctx.fillStyle = 'rgba(235, 200, 114, 0.55)';
        ctx.beginPath();
        ctx.arc(sx, sy, sr * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawScallopedLaceBorder(ctx, w * 0.055, h * 0.042, w * 0.89, h * 0.916, Math.max(10, w * 0.015));
    // Curled red ribbon accent top-left
    drawRibbonBowMotif(ctx, w * 0.115, h * 0.088, w * 0.0014, -0.45, '#b62430');
  } else if (style === 'botanical-toile') {
    fillCottonPaper(ctx, w, h, '#f9f2e4', 4044);
    const drawBranchCorner = (cx, cy, sx, sy) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);
      ctx.strokeStyle = 'rgba(150, 74, 72, 0.56)';
      ctx.fillStyle = 'rgba(150, 74, 72, 0.34)';
      ctx.lineWidth = Math.max(1.4, w * 0.0022);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(w * 0.08, h * 0.04, w * 0.16, h * 0.02, w * 0.24, h * 0.08);
      ctx.moveTo(w * 0.02, h * 0.01);
      ctx.bezierCurveTo(w * 0.03, h * 0.09, w * 0.09, h * 0.14, w * 0.07, h * 0.21);
      ctx.stroke();
      for (const [lx, ly, r] of [
        [w * 0.09, h * 0.03, 9],
        [w * 0.17, h * 0.05, 8],
        [w * 0.05, h * 0.11, 8],
        [w * 0.08, h * 0.17, 7],
      ]) {
        ctx.beginPath();
        ctx.ellipse(lx, ly, r * 1.4, r * 0.6, 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };
    drawBranchCorner(0, 0, 1, 1);
    drawBranchCorner(w, 0, -1, 1);
    drawBranchCorner(0, h, 1, -1);
    drawBranchCorner(w, h, -1, -1);
    ctx.strokeStyle = 'rgba(75, 91, 120, 0.45)';
    ctx.lineWidth = Math.max(1.8, w * 0.0022);
    ctx.strokeRect(w * 0.042, h * 0.034, w * 0.916, h * 0.932);
  } else if (style === 'dusty-rose') {
    fillCottonPaper(ctx, w, h, '#ead3cf', 5055);
    const blush = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.08, w * 0.5, h * 0.5, w * 0.8);
    blush.addColorStop(0, 'rgba(255, 245, 242, 0.36)');
    blush.addColorStop(1, 'rgba(156, 108, 102, 0.28)');
    ctx.fillStyle = blush;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i += 1) {
      ctx.fillStyle = `rgba(255, 250, 248, ${0.22 + rand() * 0.35})`;
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 1 + rand() * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    drawHollySprig(ctx, w * 0.085, h * 0.065, w * 0.0014, 0.4, '#5a7352', '#a82c32');
    drawHollySprig(ctx, w * 0.915, h * 0.935, w * 0.0014, Math.PI + 0.4, '#5a7352', '#a82c32');
  } else if (style === 'blush-stripe') {
    fillCottonPaper(ctx, w, h, '#fbf4ec', 6066);
    // Vertical blush pinstripes
    ctx.fillStyle = 'rgba(198, 134, 130, 0.18)';
    const gap = Math.round(w / 24);
    for (let x = gap * 0.5; x < w; x += gap) {
      ctx.fillRect(x, 0, 2, h);
    }
    // Delicate alternating ruby stars & bow corner
    for (let x = gap; x < w; x += gap * 2) {
      for (let y = gap * 1.4; y < h; y += gap * 2.6) {
        if (Math.abs(x - w * 0.5) < w * 0.34 && Math.abs(y - h * 0.44) < h * 0.26) continue;
        drawFourPointStar(ctx, x, y, 4.5, 'rgba(166, 70, 82, 0.48)');
      }
    }
    drawRibbonBowMotif(ctx, w * 0.14, h * 0.085, w * 0.0015, -0.32, '#9e3b46');
  } else {
    // 'papercut' Midnight Nordic border for moonlight edition interior
    fillCottonPaper(ctx, w, h, '#1b2840', 7077);
    for (let i = 0; i < 85; i += 1) {
      const sx = rand() * w;
      const sy = rand() * h;
      const sr = 2 + rand() * 4.5;
      drawFourPointStar(ctx, sx, sy, sr, 'rgba(232, 200, 122, 0.55)');
    }
    ctx.strokeStyle = 'rgba(218, 186, 114, 0.55)';
    ctx.lineWidth = Math.max(2, w * 0.0025);
    ctx.strokeRect(w * 0.036, h * 0.028, w * 0.928, h * 0.944);
  }
}

/**
 * Draw crisp serrated perforated vintage postage stamp (`path` + clip).
 */
function drawPerforatedStamp(ctx, cx, cy, sw, sh, angleRad, img, cropNorm, labelTop, labelBottom, bgHex, accentHex) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);

  const hx = sw * 0.5;
  const hy = sh * 0.5;
  const notchR = Math.max(3, Math.min(sw, sh) * 0.038);

  const tracePerforatedRect = () => {
    ctx.beginPath();
    ctx.moveTo(-hx, -hy);
    const nx = Math.max(6, Math.round(sw / (notchR * 3.1)));
    const ny = Math.max(7, Math.round(sh / (notchR * 3.1)));
    for (let i = 0; i < nx; i += 1) {
      const xA = -hx + ((i + 0.35) / nx) * sw;
      const xM = -hx + ((i + 0.5) / nx) * sw;
      const xB = -hx + ((i + 0.65) / nx) * sw;
      ctx.lineTo(xA, -hy);
      ctx.arc(xM, -hy, notchR, Math.PI, 0, true);
      ctx.lineTo(xB, -hy);
    }
    ctx.lineTo(hx, -hy);
    for (let i = 0; i < ny; i += 1) {
      const yA = -hy + ((i + 0.35) / ny) * sh;
      const yM = -hy + ((i + 0.5) / ny) * sh;
      const yB = -hy + ((i + 0.65) / ny) * sh;
      ctx.lineTo(hx, yA);
      ctx.arc(hx, yM, notchR, -Math.PI / 2, Math.PI / 2, true);
      ctx.lineTo(hx, yB);
    }
    ctx.lineTo(hx, hy);
    for (let i = nx - 1; i >= 0; i -= 1) {
      const xA = -hx + ((i + 0.65) / nx) * sw;
      const xM = -hx + ((i + 0.5) / nx) * sw;
      const xB = -hx + ((i + 0.35) / nx) * sw;
      ctx.lineTo(xA, hy);
      ctx.arc(xM, hy, notchR, 0, Math.PI, true);
      ctx.lineTo(xB, hy);
    }
    ctx.lineTo(-hx, hy);
    for (let i = ny - 1; i >= 0; i -= 1) {
      const yA = -hy + ((i + 0.65) / ny) * sh;
      const yM = -hy + ((i + 0.5) / ny) * sh;
      const yB = -hy + ((i + 0.35) / ny) * sh;
      ctx.lineTo(-hx, yA);
      ctx.arc(-hx, yM, notchR, Math.PI / 2, -Math.PI / 2, true);
      ctx.lineTo(-hx, yB);
    }
    ctx.closePath();
  };

  // Contact shadow outside clip
  ctx.save();
  ctx.shadowColor = 'rgba(72, 54, 38, 0.28)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#fcf8ef';
  tracePerforatedRect();
  ctx.fill();
  ctx.restore();

  // Clip stamp inside serrated margin
  ctx.save();
  tracePerforatedRect();
  ctx.clip();
  ctx.fillStyle = '#fcf8ef';
  ctx.fillRect(-hx, -hy, sw, sh);

  const pad = Math.round(Math.min(sw, sh) * 0.1);
  const ix = -hx + pad;
  const iy = -hy + pad;
  const iw = sw - pad * 2;
  const ih = sh - pad * 2;

  if (img && img.width > 0) {
    drawFittedCrop(ctx, img, cropNorm, ix, iy, iw, ih * 0.78);
  } else {
    ctx.fillStyle = bgHex;
    ctx.fillRect(ix, iy, iw, ih * 0.78);
    // Tiny minimalist festive pine icon inside engraved stamp
    ctx.fillStyle = '#f8f0dc';
    ctx.beginPath();
    ctx.moveTo(0, iy + ih * 0.14);
    ctx.lineTo(iw * 0.25, iy + ih * 0.52);
    ctx.lineTo(-iw * 0.25, iy + ih * 0.52);
    ctx.closePath();
    ctx.fill();
    drawFourPointStar(ctx, 0, iy + ih * 0.13, iw * 0.1, '#ebd083');
  }

  ctx.strokeStyle = 'rgba(116, 94, 70, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ix, iy, iw, ih);

  // Denomination footer inside stamp
  ctx.fillStyle = '#fcf8ef';
  ctx.fillRect(ix, iy + ih * 0.76, iw, ih * 0.24);
  ctx.fillStyle = accentHex;
  ctx.font = `600 ${Math.max(11, Math.round(sh * 0.095))}px "Cormorant Garamond", Georgia, serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(labelTop, ix + 5, iy + ih * 0.89);
  ctx.textAlign = 'right';
  ctx.fillText(labelBottom, ix + iw - 5, iy + ih * 0.89);

  ctx.restore();
  ctx.restore();
}

/**
 * Draw vintage double-ring circular postal mark + wavy cancellation lines.
 */
function drawPostmark(ctx, cx, cy, r, angleRad, label = 'WINTER POST · DEC 25') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  ctx.strokeStyle = 'rgba(64, 52, 42, 0.48)';
  ctx.fillStyle = 'rgba(64, 52, 42, 0.56)';
  ctx.lineWidth = Math.max(1.5, r * 0.04);

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = Math.max(1, r * 0.025);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = `600 ${Math.round(r * 0.24)}px "Cormorant Garamond", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DEC 25', 0, -r * 0.12);
  ctx.font = `500 ${Math.round(r * 0.18)}px "Cormorant Garamond", Georgia, serif`;
  ctx.fillText('NCUAIX', 0, r * 0.17);

  // Arced postal ring title
  ctx.font = `600 ${Math.round(r * 0.15)}px "Cormorant Garamond", Georgia, serif`;
  const chars = Array.from(label);
  const arcSpan = Math.PI * 1.15;
  const startA = -Math.PI / 2 - arcSpan * 0.5;
  for (let i = 0; i < chars.length; i += 1) {
    const a = startA + (i / Math.max(1, chars.length - 1)) * arcSpan;
    ctx.save();
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(chars[i], 0, -r * 0.86);
    ctx.restore();
  }

  // Wavy horizontal airmail cancel bars trailing to the right
  ctx.lineWidth = Math.max(1.2, r * 0.032);
  for (let row = -1.5; row <= 1.5; row += 1) {
    const y0 = row * r * 0.34;
    ctx.beginPath();
    for (let px = r * 0.78; px <= r * 2.35; px += 5) {
      const y = y0 + Math.sin(px * 0.16) * r * 0.09;
      if (px === r * 0.78) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Convert a cover height/foil mask + plate frame bevel into half-resolution PBR
 * normal & surface maps (4x faster CPU generation, crisp bilinear foil shimmer).
 */
function buildCoverPBRMaps(foilMaskCanvas, plateBox) {
  const scale = 0.5;
  const w = Math.round(COVER_W * scale);
  const h = Math.round(COVER_H * scale);

  // Add subtle raised bevel along plate frame border on the full-res mask first
  const mCtx = foilMaskCanvas.getContext('2d');
  const [pxFull, pyFull, pwFull, phFull] = plateBox;
  mCtx.strokeStyle = '#ffffff';
  mCtx.lineWidth = 4;
  mCtx.strokeRect(pxFull - 8, pyFull - 8, pwFull + 16, phFull + 16);

  const px = pxFull * scale;
  const py = pyFull * scale;
  const pw = pwFull * scale;
  const ph = phFull * scale;

  // Downsampled crisp mask + soft bevel blur for smooth Sobel normals
  const downCanvas = document.createElement('canvas');
  downCanvas.width = w;
  downCanvas.height = h;
  const dCtx = downCanvas.getContext('2d');
  dCtx.drawImage(foilMaskCanvas, 0, 0, w, h);

  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = w;
  blurCanvas.height = h;
  const bCtx = blurCanvas.getContext('2d');
  bCtx.filter = 'blur(0.9px)';
  bCtx.drawImage(downCanvas, 0, 0);
  bCtx.filter = 'none';

  const maskData = dCtx.getImageData(0, 0, w, h).data;
  const heightData = bCtx.getImageData(0, 0, w, h).data;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = w;
  normalCanvas.height = h;
  const nCtx = normalCanvas.getContext('2d');
  const nImg = nCtx.createImageData(w, h);

  const surfaceCanvas = document.createElement('canvas');
  surfaceCanvas.width = w;
  surfaceCanvas.height = h;
  const sCtx = surfaceCanvas.getContext('2d');
  const sImg = sCtx.createImageData(w, h);

  const atH = (x, y) => {
    const cx = clamp(x, 0, w - 1);
    const cy = clamp(y, 0, h - 1);
    return heightData[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const foil = maskData[idx] / 255;
      const inPlate = x >= px && x <= px + pw && y >= py && y <= py + ph;

      // Subtle paper fiber height noise blended with embossed foil relief
      const tooth = Math.sin(x * 1.45) * Math.cos(y * 1.25) * 0.045;
      const dx = (atH(x + 1, y) - atH(x - 1, y)) * 2.4 + tooth;
      const dy = (atH(x, y + 1) - atH(x, y - 1)) * 2.4 + tooth;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      nImg.data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      // G = roughness (0.86 paper, 0.54 painted plate, 0.24 gold foil), B = metalness (0.02..0.92)
      const baseRough = inPlate ? 0.54 : 0.86;
      const rough = baseRough * (1 - foil) + 0.24 * foil;
      const metal = 0.02 * (1 - foil) + 0.92 * foil;
      sImg.data[idx] = 0;
      sImg.data[idx + 1] = Math.round(rough * 255);
      sImg.data[idx + 2] = Math.round(metal * 255);
      sImg.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  sCtx.putImageData(sImg, 0, 0);
  return { normalCanvas, surfaceCanvas };
}

/**
 * Generate full front-cover canvas + raised center artwork plaque + PBR relief maps.
 */
export async function createPostcardCoverAssets(edition, artImg) {
  await loadCardFonts({});

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = COVER_W;
  colorCanvas.height = COVER_H;
  const ctx = colorCanvas.getContext('2d');

  const foilMaskCanvas = document.createElement('canvas');
  foilMaskCanvas.width = COVER_W;
  foilMaskCanvas.height = COVER_H;
  const fCtx = foilMaskCanvas.getContext('2d');
  fCtx.fillStyle = '#000000';
  fCtx.fillRect(0, 0, COVER_W, COVER_H);

  drawThemedBackdrop(ctx, COVER_W, COVER_H, edition, fCtx);

  const isDarkCover = edition.coverStyle === 'candy-crimson' || edition.coverStyle === 'lace-crimson';
  const goldGrad = ctx.createLinearGradient(COVER_W * 0.22, 60, COVER_W * 0.78, 175);
  if (isDarkCover) {
    goldGrad.addColorStop(0, '#f5dea1');
    goldGrad.addColorStop(0.5, '#ffeab8');
    goldGrad.addColorStop(1, '#d8b467');
  } else {
    goldGrad.addColorStop(0, '#9c7835');
    goldGrad.addColorStop(0.5, '#cba350');
    goldGrad.addColorStop(1, '#856429');
  }

  // Embossed gold-foil script header at top of cover
  ctx.save();
  ctx.fillStyle = goldGrad;
  ctx.font = 'italic 500 84px "Great Vibes", "Cormorant Garamond", cursive, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(edition.titleLine || 'Christmas Post', COVER_W * 0.5, 134);
  ctx.restore();

  fCtx.save();
  fCtx.fillStyle = '#ffffff';
  fCtx.font = 'italic 500 84px "Great Vibes", "Cormorant Garamond", cursive, serif';
  fCtx.textAlign = 'center';
  fCtx.textBaseline = 'middle';
  fCtx.fillText(edition.titleLine || 'Christmas Post', COVER_W * 0.5, 134);
  fCtx.restore();

  // Soft shadow slot behind raised 3D central illustration plaque
  const [px, py, pw, ph] = COVER_PLATE_BOX;
  ctx.save();
  ctx.fillStyle = 'rgba(42, 26, 18, 0.26)';
  ctx.shadowColor = 'rgba(32, 18, 12, 0.36)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.fillRect(px - 6, py - 6, pw + 12, ph + 12);
  ctx.restore();

  // Warm cream beveled mat rim on base cover directly under plaque
  ctx.fillStyle = '#f8f2e4';
  ctx.fillRect(px - 10, py - 10, pw + 20, ph + 20);
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(px - 8, py - 8, pw + 16, ph + 16);

  // Tipped-in raised center watercolor plaque texture (`plateCanvas`)
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = pw;
  plateCanvas.height = ph;
  const pCtx = plateCanvas.getContext('2d');
  fillCottonPaper(pCtx, pw, ph, '#fcf8f0', 771);
  drawFittedCrop(pCtx, artImg, null, 18, 18, pw - 36, ph - 36);
  pCtx.strokeStyle = 'rgba(182, 146, 80, 0.72)';
  pCtx.lineWidth = 2.5;
  pCtx.strokeRect(18, 18, pw - 36, ph - 36);
  pCtx.strokeStyle = 'rgba(116, 92, 66, 0.24)';
  pCtx.lineWidth = 1.5;
  pCtx.strokeRect(8, 8, pw - 16, ph - 16);

  // Editorial gold subtitle & crest below the framed artwork (leaving bottom-right clear for 3D wax seal)
  ctx.save();
  ctx.fillStyle = isDarkCover ? 'rgba(255, 240, 206, 0.92)' : edition.accentHex;
  ctx.font = '600 22px "Cormorant Garamond", Georgia, serif';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, edition.subtitleLine || 'WINTER PINE POST', COVER_W * 0.5, 928, 5.5);

  ctx.fillStyle = isDarkCover ? 'rgba(246, 226, 178, 0.88)' : 'rgba(66, 52, 40, 0.82)';
  ctx.font = 'italic 500 44px "Great Vibes", "Cormorant Garamond", cursive, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Warm Winter Wishes', 94, 1020);

  ctx.fillStyle = isDarkCover ? 'rgba(246, 226, 178, 0.65)' : 'rgba(92, 74, 58, 0.65)';
  ctx.font = '500 20px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('From: NCUAIX · Winter Pine', 94, 1082);
  ctx.restore();

  // Mark subtitle + warm crest on foil mask
  fCtx.save();
  fCtx.fillStyle = '#e8e8e8';
  fCtx.font = '600 22px "Cormorant Garamond", Georgia, serif';
  fCtx.textBaseline = 'middle';
  drawTrackedText(fCtx, edition.subtitleLine || 'WINTER PINE POST', COVER_W * 0.5, 928, 5.5);
  fCtx.restore();

  const { normalCanvas, surfaceCanvas } = buildCoverPBRMaps(foilMaskCanvas, COVER_PLATE_BOX);
  return { colorCanvas, plateCanvas, normalCanvas, surfaceCanvas };
}

/**
 * Inside-left page: matching border + inset museum postcard panel, POSTCARD + 6 boxes,
 * postmark, framed watercolor miniature, poetic script motto, and colophon.
 */
export async function createPostcardInsideLeftCanvas(edition, artImg, fallbackCoverImg) {
  await loadCardFonts({});
  const w = INSIDE_LEFT_W;
  const h = INSIDE_LEFT_H;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Matching themed outer cardstock border
  drawThemedBackdrop(ctx, w, h, edition);

  // Cream cotton postcard sheet inset on left panel
  const padX = 76;
  const padY = 82;
  const cw = w - padX * 2;
  const ch = h - padY * 2;

  ctx.save();
  ctx.shadowColor = 'rgba(44, 30, 20, 0.28)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#fcf8f0';
  ctx.fillRect(padX, padY, cw, ch);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(padX, padY, cw, ch);
  ctx.clip();
  fillCottonPaper(ctx, w, h, '#fcf8f0', 8191);
  ctx.restore();

  // Fine double border inside postcard panel
  ctx.strokeStyle = 'rgba(138, 114, 88, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(padX + 18, padY + 18, cw - 36, ch - 36);
  ctx.strokeStyle = 'rgba(175, 146, 102, 0.24)';
  ctx.lineWidth = 1;
  ctx.strokeRect(padX + 26, padY + 26, cw - 52, ch - 52);

  // Top-left: POSTCARD letterpress + 6 neat postcode boxes
  ctx.save();
  ctx.fillStyle = '#4e3f32';
  ctx.font = '600 32px "Cormorant Garamond", Georgia, serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  const pcX = padX + 52;
  const pcY = padY + 52;
  let cursorX = pcX;
  for (const chLabel of 'POSTCARD') {
    ctx.fillText(chLabel, cursorX, pcY);
    cursorX += ctx.measureText(chLabel).width + 7;
  }

  // 6 postcode boxes
  const boxSize = 38;
  const boxGap = 11;
  const boxY = pcY + 48;
  ctx.strokeStyle = 'rgba(116, 94, 72, 0.58)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 6; i += 1) {
    ctx.strokeRect(pcX + i * (boxSize + boxGap), boxY, boxSize, boxSize);
  }
  ctx.restore();

  // Top-right: Vintage circular postal mark + wavy cancel lines
  drawPostmark(ctx, w - padX - 185, padY + 110, 62, -0.14);

  // Center: Tipped-in framed collector's miniature watercolor artwork
  const artSrcImg = artImg || fallbackCoverImg;
  const frameX = padX + 58;
  const frameY = padY + 195;
  const frameW = cw - 116;
  const frameH = Math.round(frameW * 0.72);

  ctx.save();
  ctx.shadowColor = 'rgba(54, 40, 28, 0.24)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(frameX, frameY, frameW, frameH);
  ctx.restore();

  drawFittedCrop(
    ctx,
    artSrcImg,
    edition.vignetteCrop,
    frameX + 18,
    frameY + 18,
    frameW - 36,
    frameH - 36,
  );
  ctx.strokeStyle = 'rgba(154, 128, 96, 0.45)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(frameX + 18, frameY + 18, frameW - 36, frameH - 36);

  // Delicate vintage corner photo-mount tabs
  ctx.fillStyle = 'rgba(196, 168, 114, 0.78)';
  const tab = 20;
  for (const [tx, ty, sx, sy] of [
    [frameX, frameY, 1, 1],
    [frameX + frameW, frameY, -1, 1],
    [frameX, frameY + frameH, 1, -1],
    [frameX + frameW, frameY + frameH, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + sx * tab, ty);
    ctx.lineTo(tx, ty + sy * tab);
    ctx.closePath();
    ctx.fill();
  }

  // Botanical sprig tucked neatly at lower-right frame corner
  drawHollySprig(ctx, frameX + frameW - 14, frameY + frameH - 6, 1.35, -0.4);

  // Poetic italic script motto beneath framed artwork
  const mottoY = frameY + frameH + 92;
  ctx.save();
  ctx.fillStyle = '#3b2e24';
  ctx.font = 'italic 500 44px "Great Vibes", "Cormorant Garamond", cursive, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(edition.motto || 'Warm Christmas Wishes', w * 0.5, mottoY);

  // Fine dotted divider with centered gold star
  const ruleY = mottoY + 58;
  ctx.strokeStyle = 'rgba(136, 112, 86, 0.36)';
  ctx.setLineDash([4, 7]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(padX + 76, ruleY);
  ctx.lineTo(w * 0.5 - 28, ruleY);
  ctx.moveTo(w * 0.5 + 28, ruleY);
  ctx.lineTo(w - padX - 76, ruleY);
  ctx.stroke();
  ctx.setLineDash([]);
  drawFourPointStar(ctx, w * 0.5, ruleY, 9, '#bfa05a');

  // Bottom-right colophon (leaving bottom-left x:0..380 clean for 3D miniature wax seal)
  ctx.fillStyle = 'rgba(78, 62, 48, 0.85)';
  ctx.font = '500 28px "Cormorant Garamond", "LXGW WenKai Screen", serif';
  ctx.textAlign = 'right';
  ctx.fillText('From: Winter Pine · 冬夜星邮', w - padX - 54, h - padY - 118);

  ctx.fillStyle = 'rgba(118, 98, 78, 0.72)';
  ctx.font = 'italic 500 24px "Cormorant Garamond", serif';
  ctx.fillText(edition.label ? `${edition.label} · 典藏版` : 'Collector Edition', w - padX - 54, h - padY - 76);
  ctx.restore();

  // Spine fold shadow along right edge
  const spine = ctx.createLinearGradient(w - 58, 0, w, 0);
  spine.addColorStop(0, 'rgba(0, 0, 0, 0)');
  spine.addColorStop(1, 'rgba(72, 54, 40, 0.22)');
  ctx.fillStyle = spine;
  ctx.fillRect(w - 58, 0, 58, h);

  return canvas;
}

/**
 * Inside-right base panel border matching the inside-left page cleanly.
 */
export function createPostcardInsideRightBaseCanvas(edition) {
  const canvas = document.createElement('canvas');
  canvas.width = COVER_W;
  canvas.height = COVER_H;
  const ctx = canvas.getContext('2d');
  drawThemedBackdrop(ctx, COVER_W, COVER_H, edition);

  const spine = ctx.createLinearGradient(0, 0, 52, 0);
  spine.addColorStop(0, 'rgba(72, 54, 40, 0.22)');
  spine.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spine;
  ctx.fillRect(0, 0, 52, COVER_H);
  return canvas;
}

/**
 * Inside-right cotton stationery sheet base: hairline border, 2 serrated stamps,
 * ink cancellation postmark, and subtle airmail typography.
 */
export async function createPostcardSheetBaseCanvas(edition, artImg, fallbackCoverImg) {
  await loadCardFonts({});
  const w = SHEET_W_PX;
  const h = SHEET_H_PX;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  fillCottonPaper(ctx, w, h, '#fcf8f0', 9311);

  // Subtle double hairline inner border
  ctx.strokeStyle = 'rgba(138, 114, 88, 0.24)';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(28, 28, w - 56, h - 56);
  ctx.strokeStyle = 'rgba(176, 146, 98, 0.2)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(38, 38, w - 76, h - 76);

  // Tiny corner star ornaments
  for (const [sx, sy] of [
    [38, 38],
    [w - 38, 38],
    [38, h - 38],
    [w - 38, h - 38],
  ]) {
    drawFourPointStar(ctx, sx, sy, 8, 'rgba(176, 146, 98, 0.65)');
  }

  // Top-left airmail micro-header above greeting slot
  ctx.save();
  ctx.fillStyle = 'rgba(116, 94, 72, 0.72)';
  ctx.font = '600 20px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let cx = Math.round(w * 0.09);
  for (const ch of 'CHRISTMAS POST · AIR MAIL') {
    ctx.fillText(ch, cx, Math.round(h * 0.062));
    cx += ctx.measureText(ch).width + 3;
  }
  ctx.restore();

  // Top-right: 2 serrated perforated vintage postage stamps + gentle postmark overlap
  const stampSrc = artImg || fallbackCoverImg;
  drawPerforatedStamp(
    ctx,
    w * 0.835,
    h * 0.122,
    w * 0.145,
    h * 0.126,
    0.045,
    stampSrc,
    edition.stampCrop,
    'DEC 25',
    edition.stampDenom || '25¢',
    edition.accentHex || '#8b242c',
    edition.accentHex || '#8b242c',
  );
  drawPerforatedStamp(
    ctx,
    w * 0.665,
    h * 0.125,
    w * 0.125,
    h * 0.114,
    -0.042,
    null,
    null,
    'WINTER',
    'NOEL',
    edition.wax?.colorHex || '#841821',
    edition.accentHex || '#6e5236',
  );
  drawPostmark(ctx, w * 0.695, h * 0.175, 44, -0.22, 'NORTH POLE · DEC 25');

  // Bottom-left quiet botanical flourish balancing right-aligned signature & date
  drawHollySprig(ctx, w * 0.125, h * 0.865, 1.25, -0.35);
  ctx.save();
  ctx.fillStyle = 'rgba(122, 98, 76, 0.56)';
  ctx.font = 'italic 500 24px "Cormorant Garamond", serif';
  ctx.textAlign = 'left';
  ctx.fillText('× × ×', w * 0.165, h * 0.875);
  ctx.restore();

  return canvas;
}

/**
 * Matching themed back cover with Winter Pine archival postal colophon.
 */
export async function createPostcardBackCanvas(edition) {
  await loadCardFonts({});
  const canvas = document.createElement('canvas');
  canvas.width = COVER_W;
  canvas.height = COVER_H;
  const ctx = canvas.getContext('2d');

  drawThemedBackdrop(ctx, COVER_W, COVER_H, edition);

  // Cream inset colophon plaque on back
  const bw = 420;
  const bh = 250;
  const bx = (COVER_W - bw) * 0.5;
  const by = COVER_H - 360;
  ctx.save();
  ctx.shadowColor = 'rgba(40, 26, 18, 0.22)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = 'rgba(252, 248, 240, 0.96)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.restore();

  ctx.strokeStyle = 'rgba(138, 114, 88, 0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx + 12, by + 12, bw - 24, bh - 24);

  drawPostmark(ctx, COVER_W * 0.5, by + 84, 42, 0.08, 'WINTER PINE · ARCHIVE');

  ctx.save();
  ctx.fillStyle = '#4a3a2e';
  ctx.font = 'italic 500 28px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Warm Wishes · NCUAIX Winter Pine', COVER_W * 0.5, by + 184);
  ctx.fillStyle = 'rgba(116, 94, 72, 0.72)';
  ctx.font = '500 18px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Handcrafted 3D Christmas Postcard', COVER_W * 0.5, by + 216);
  ctx.restore();

  return canvas;
}
