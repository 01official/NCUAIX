/**
 * Inside-right sheet slot layout & handwriting text renderer, ported verbatim
 * from src/lib/card/slots.ts, src/lib/card/slotText.ts, and src/lib/card/textCanvas.ts.
 *
 * Draws the three fixed slots (greeting, body, signature) directly onto the
 * 3D insert sheet mesh so typography sits on the paper surface, bends with the
 * page, and turns seamlessly in 3D perspective when dragged.
 */

export const SLOTS = {
  greeting: {
    box: { x0: 0.09, y0: 0.095, x1: 0.54, y1: 0.195 },
    align: "left",
    multiline: false,
    prefix: "Dear ",
    suffix: ",",
    placeholder: "name",
  },
  body: {
    box: { x0: 0.09, y0: 0.255, x1: 0.91, y1: 0.775 },
    align: "left",
    multiline: true,
    prefix: "",
    suffix: "",
    placeholder: "Your letter",
  },
  signature: {
    box: { x0: 0.34, y0: 0.805, x1: 0.91, y1: 0.895 },
    align: "right",
    multiline: false,
    prefix: "— ",
    suffix: "",
    placeholder: "your name",
  },
};

export const SLOT_MIN_SCALE = 0.6;
const SCALE_STEP = 0.05;
export const SLOT_LINE_HEIGHT = 1.5;

export const SLOT_FONT_FRACTION = {
  greeting: 0.058,
  body: 0.062,
  signature: 0.054,
};

export const INK_COLORS = {
  black: "#261e19",
  red: "#a8322c",
  gold: "#c9a24a",
};

const SLOT_HAND =
  '"LXGW WenKai Screen", "STKaiti", "Kaiti SC", "KaiTi", "Noto Serif SC", "Bradley Hand", cursive, serif';
const SLOT_SERIF = '"Noto Serif SC", Georgia, "Songti SC", "STSong", serif';

/** Choose complete CJK + calligraphic font stack (no incomplete subset fonts). */
export function slotFontFamily(font) {
  const mode = font || "hand-zh";
  if (mode === "serif") return SLOT_SERIF;
  return SLOT_HAND;
}

/**
 * Strip duplicate prefix/suffix so both "Lan" and "Dear Lan," render cleanly
 * ("Dear Lan,"), while full Chinese salutations ("亲爱的 Lan，") stay intact
 * without an awkward "Dear 亲爱的 Lan，,".
 */
export function formatSlotParts(slot, raw) {
  const spec = SLOTS[slot];
  const text = (raw || "").trim();
  if (!text) return null;
  if (slot === "greeting") {
    // If sender already wrote a Chinese salutation (e.g. "亲爱的 Lan，"), keep as-is.
    if (/^(亲爱的|致|给|敬爱的)/.test(text)) {
      return { prefix: "", core: text, suffix: "" };
    }
    const core = text.replace(/^\s*dear\b\s*/i, "").replace(/[\s,，]+$/, "");
    return { prefix: spec.prefix, core, suffix: spec.suffix };
  }
  if (slot === "signature") {
    const core = text.replace(/^\s*[—–-]+\s*/, "").trimEnd();
    return { prefix: spec.prefix, core, suffix: spec.suffix };
  }
  return { prefix: "", core: text, suffix: "" };
}

function tokens(paragraph) {
  return paragraph.match(/[　-鿿＀-￯]|[^\s　-鿿＀-￯]+|\s+/g) || [];
}

function splitLong(word, maxEm, measure) {
  const parts = [];
  let cur = "";
  for (const ch of word) {
    if (cur && measure(cur + ch) > maxEm) {
      parts.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) parts.push(cur);
  return parts;
}

const NO_LINE_START = /^[,.;:!?、。，！？；：）］｝》」』】%]$/;

function wrapParagraph(paragraph, maxEm, measure) {
  const lines = [];
  let cur = "";
  for (const tok of tokens(paragraph)) {
    if (/^\s+$/.test(tok)) {
      if (cur) cur += tok;
      continue;
    }
    const pieces = measure(tok) > maxEm ? splitLong(tok, maxEm, measure) : [tok];
    for (const piece of pieces) {
      if (
        cur &&
        measure((cur + piece).trimEnd()) > maxEm &&
        !(NO_LINE_START.test(piece) && measure((cur + piece).trimEnd()) <= maxEm * 1.12)
      ) {
        lines.push(cur.trimEnd());
        cur = piece;
      } else {
        cur += piece;
      }
    }
  }
  lines.push(cur.trimEnd());
  return lines;
}

function wrapText(text, maxEm, measure) {
  const lines = text.split(/\r?\n/).flatMap((p) => wrapParagraph(p, maxEm, measure));
  while (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

const BLANK_LINE_RATIO = 0.55;

function linesHeight(lines, lineH) {
  let total = 0;
  for (const line of lines) {
    total += line === "" ? lineH * BLANK_LINE_RATIO : lineH;
  }
  return total;
}

export function layoutSlotText(text, slot, { measure, faceAspect }) {
  const { box, multiline } = SLOTS[slot];
  const boxW = (box.x1 - box.x0) * faceAspect;
  const boxH = box.y1 - box.y0;
  let last = null;
  for (let scale = 1; scale >= SLOT_MIN_SCALE - 1e-9; scale -= SCALE_STEP) {
    const fontScale = Math.round(scale * 100) / 100;
    const fontH = SLOT_FONT_FRACTION[slot] * fontScale;
    const maxEm = boxW / fontH;
    const lines = multiline ? wrapText(text, maxEm, measure) : [text.replace(/\r?\n/g, " ")];
    const widest = Math.max(0, ...lines.map(measure));
    const totalH = linesHeight(lines, fontH * SLOT_LINE_HEIGHT);
    const fits = widest <= maxEm + 1e-9 && totalH <= boxH + 1e-9;
    last = { lines, fontScale, overflow: !fits };
    if (fits) return last;
  }
  return { ...last, fontScale: SLOT_MIN_SCALE };
}

let fontPreloadPromise = null;
const FONT_WAIT_TIMEOUT_MS = 650;

/**
 * Preload web calligraphic fonts with a strict timeout cap so slow/blocked CDNs
 * never stall opening the 3D greeting card (graceful fallback to local KaiTi/Serif).
 */
export async function loadCardFonts(card) {
  if (typeof document === "undefined" || !document.fonts) return;
  if (!fontPreloadPromise) {
    const sample = `${card?.greeting || ""}${card?.message || ""}${card?.signature || ""}Dear ,—致冬夜Christmas Post`;
    const loads = Promise.allSettled([
      document.fonts.load('500 64px "LXGW WenKai Screen"', sample),
      document.fonts.load('500 64px "Great Vibes"', "Christmas Post Warm Wishes"),
      document.fonts.load('500 48px "Cormorant Garamond"', "POSTCARD DEC 25"),
      document.fonts.load('500 48px "Noto Serif SC"', sample),
    ]);
    const timeout = new Promise((resolve) => {
      window.setTimeout(resolve, FONT_WAIT_TIMEOUT_MS);
    });
    fontPreloadPromise = Promise.race([loads, timeout]);
  }
  await fontPreloadPromise;
}

/**
 * Draw the three slots (greeting, body, signature) onto the inside-right sheet canvas
 * with letterpress ruled lines strictly synchronized to the computed text baselines.
 */
export async function drawCardSlotsOnSheet(canvas, card) {
  if (!card) return;
  await loadCardFonts(card);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const faceAspect = w / h;
  const inkKey = card.ink && INK_COLORS[card.ink] ? card.ink : "black";
  const color = card.inkHex || INK_COLORS[inkKey];
  const mode = card.font || "hand-zh";
  const family = slotFontFamily(mode);

  const entries = [
    ["greeting", card.greeting],
    ["body", card.message],
    ["signature", card.signature],
  ];

  const REF_PX = 96;
  ctx.save();
  for (const [slot, raw] of entries) {
    const parts = formatSlotParts(slot, raw);
    if (!parts) continue;
    const fullText = parts.prefix + parts.core + parts.suffix;
    const spec = SLOTS[slot];
    const { box, align, multiline } = spec;

    // Measure in em units at REF_PX
    ctx.font = `500 ${REF_PX}px ${family}`;
    const layout = layoutSlotText(fullText, slot, {
      measure: (line) => ctx.measureText(line).width / REF_PX,
      faceAspect,
    });

    const bx = box.x0 * w;
    const by = box.y0 * h;
    const bw = (box.x1 - box.x0) * w;
    const bh = (box.y1 - box.y0) * h;

    const px = SLOT_FONT_FRACTION[slot] * h * layout.fontScale;
    const lineH = px * SLOT_LINE_HEIGHT;
    ctx.font = `500 ${px}px ${family}`;
    ctx.fillStyle = color;
    ctx.textBaseline = "middle";

    const drawInk = (str, x, y) => {
      if (!str) return;
      ctx.fillText(str, x, y);
    };

    if (multiline) {
      // Draw synchronized warm-sepia letterpress ruled lines matching text line spacing
      ctx.save();
      ctx.strokeStyle = "rgba(138, 114, 88, 0.26)";
      ctx.lineWidth = 2;
      let ry = by;
      const bodyBottom = by + bh;
      let lineCount = 0;
      const drawRuleAt = (ruleY) => {
        ctx.beginPath();
        ctx.moveTo(bx, ruleY);
        ctx.lineTo(bx + bw, ruleY);
        ctx.stroke();
      };
      for (const line of layout.lines) {
        if (line === "") {
          ry += lineH * BLANK_LINE_RATIO;
        } else {
          drawRuleAt(ry + lineH * 0.84);
          ry += lineH;
          lineCount += 1;
        }
      }
      while (lineCount < 6 && ry + lineH * 0.84 <= bodyBottom) {
        drawRuleAt(ry + lineH * 0.84);
        ry += lineH;
        lineCount += 1;
      }
      ctx.restore();

      ctx.textAlign = align;
      const x = align === "left" ? bx : bx + bw;
      let y = by;
      for (const line of layout.lines) {
        if (line === "") {
          y += lineH * BLANK_LINE_RATIO;
        } else {
          drawInk(line, x, y + lineH * 0.46);
          y += lineH;
        }
      }
    } else {
      const top = by + (bh - lineH) / 2;
      ctx.textAlign = align;
      const x = align === "left" ? bx : bx + bw;
      if (slot === "signature") {
        ctx.save();
        ctx.strokeStyle = "rgba(138, 114, 88, 0.3)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.18, top + lineH * 0.86);
        ctx.lineTo(bx + bw, top + lineH * 0.86);
        ctx.stroke();
        ctx.restore();
      }
      drawInk(layout.lines[0], x, top + lineH * 0.48);
    }
  }

  if (card.dateText) {
    const sigBox = SLOTS.signature.box;
    const datePx = Math.max(18, h * 0.025);
    ctx.font = `500 ${datePx}px ${SLOT_SERIF}`;
    ctx.fillStyle = "rgba(92, 74, 56, 0.74)";
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText(card.dateText, sigBox.x1 * w, sigBox.y1 * h + datePx * 0.18);
  }
  ctx.restore();
}
