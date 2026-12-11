/**
 * Stickers. Every sticker is drawn by code onto a canvas, so the sticker you
 * drag around in the editor and the one baked into the saved strip come from
 * the same function and look identical.
 */

export type StickerDef =
  | { id: string; kind: "shape"; shape: ShapeName; fill: string; stroke?: string }
  | { id: string; kind: "label"; text: string; bg: string; fg: string }
  | { id: string; kind: "emoji"; char: string };

type ShapeName = "heart" | "sparkle" | "star" | "flower" | "cloud" | "crown" | "moon" | "bow";

export const STICKERS: StickerDef[] = [
  { id: "heart", kind: "shape", shape: "heart", fill: "#f25c78", stroke: "#ffffff" },
  { id: "sparkle", kind: "shape", shape: "sparkle", fill: "#ffe08a", stroke: "#ffffff" },
  { id: "star", kind: "shape", shape: "star", fill: "#ffb37a", stroke: "#ffffff" },
  { id: "flower", kind: "shape", shape: "flower", fill: "#c6b3f0", stroke: "#ffffff" },
  { id: "cloud", kind: "shape", shape: "cloud", fill: "#ffffff", stroke: "#d9c8bd" },
  { id: "crown", kind: "shape", shape: "crown", fill: "#ffd257", stroke: "#ffffff" },
  { id: "moon", kind: "shape", shape: "moon", fill: "#fff1b8", stroke: "#ffffff" },
  { id: "bow", kind: "shape", shape: "bow", fill: "#ff8fab", stroke: "#ffffff" },
  { id: "xoxo", kind: "label", text: "xoxo", bg: "#f25c78", fg: "#ffffff" },
  { id: "besties", kind: "label", text: "besties", bg: "#9bc9a5", fg: "#ffffff" },
  { id: "us", kind: "label", text: "us ♡", bg: "#ffffff", fg: "#f25c78" },
  { id: "datenight", kind: "label", text: "date night", bg: "#2b1b17", fg: "#ffe08a" },
  { id: "missyou", kind: "label", text: "miss you", bg: "#c6b3f0", fg: "#ffffff" },
  { id: "cutie", kind: "label", text: "cutie", bg: "#ffe08a", fg: "#7a4a12" },
  { id: "e-strawberry", kind: "emoji", char: "🍓" },
  { id: "e-cherry", kind: "emoji", char: "🍒" },
  { id: "e-blossom", kind: "emoji", char: "🌸" },
  { id: "e-ribbon", kind: "emoji", char: "🎀" },
  { id: "e-bear", kind: "emoji", char: "🧸" },
  { id: "e-letter", kind: "emoji", char: "💌" },
  { id: "e-butterfly", kind: "emoji", char: "🦋" },
  { id: "e-cheers", kind: "emoji", char: "🥂" },
  { id: "e-camera", kind: "emoji", char: "📸" },
  { id: "e-sun", kind: "emoji", char: "🌞" },
];

export function getSticker(id: string): StickerDef | undefined {
  return STICKERS.find((s) => s.id === id);
}

/** A sticker placed on a strip. Coordinates are fractions of the strip size so they survive resizing. */
export interface PlacedSticker {
  uid: string;
  stickerId: string;
  x: number; // centre, 0..1 of strip width
  y: number; // centre, 0..1 of strip height
  size: number; // 0..1 of strip width
  rotation: number; // degrees
}

let displayFont = "Georgia, serif";
/** Set once the display font has loaded so labels match the rest of the UI. */
export function setStickerFont(family: string) {
  displayFont = family;
}

/** Draw a sticker centred on (cx, cy), roughly `size` px across. */
export function drawSticker(
  ctx: CanvasRenderingContext2D,
  def: StickerDef,
  cx: number,
  cy: number,
  size: number,
  rotationDeg = 0,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.shadowColor = "rgba(43,27,23,0.22)";
  ctx.shadowBlur = size * 0.06;
  ctx.shadowOffsetY = size * 0.03;

  if (def.kind === "emoji") {
    ctx.font = `${Math.round(size * 0.82)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(def.char, 0, size * 0.04);
  } else if (def.kind === "label") {
    const fontSize = size * 0.3;
    ctx.font = `700 ${fontSize}px ${displayFont}`;
    const textW = ctx.measureText(def.text).width;
    const w = textW + fontSize * 1.3;
    const h = fontSize * 1.6;
    roundRect(ctx, -w / 2, -h / 2, w, h, h / 2);
    ctx.fillStyle = def.bg;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = Math.max(2, size * 0.025);
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.stroke();
    ctx.fillStyle = def.fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(def.text, 0, fontSize * 0.06);
  } else {
    const s = size / 2;
    ctx.beginPath();
    shapePath(ctx, def.shape, s);
    ctx.fillStyle = def.fill;
    ctx.fill();
    if (def.stroke) {
      ctx.shadowColor = "transparent";
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(2, size * 0.05);
      ctx.strokeStyle = def.stroke;
      ctx.stroke();
    }
    if (def.shape === "flower") {
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = "#ffe08a";
      ctx.fill();
    }
    if (def.shape === "bow") {
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = "#f25c78";
      ctx.fill();
    }
  }
  ctx.restore();
}

function shapePath(ctx: CanvasRenderingContext2D, shape: ShapeName, s: number) {
  switch (shape) {
    case "heart": {
      ctx.moveTo(0, s * 0.85);
      ctx.bezierCurveTo(-s * 1.3, -s * 0.05, -s * 0.65, -s * 1.05, 0, -s * 0.4);
      ctx.bezierCurveTo(s * 0.65, -s * 1.05, s * 1.3, -s * 0.05, 0, s * 0.85);
      ctx.closePath();
      break;
    }
    case "sparkle": {
      ctx.moveTo(0, -s);
      ctx.quadraticCurveTo(s * 0.12, -s * 0.12, s, 0);
      ctx.quadraticCurveTo(s * 0.12, s * 0.12, 0, s);
      ctx.quadraticCurveTo(-s * 0.12, s * 0.12, -s, 0);
      ctx.quadraticCurveTo(-s * 0.12, -s * 0.12, 0, -s);
      ctx.closePath();
      break;
    }
    case "star": {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? s : s * 0.45;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }
    case "flower": {
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const px = Math.cos(a) * s * 0.5;
        const py = Math.sin(a) * s * 0.5;
        ctx.moveTo(px + s * 0.45, py);
        ctx.arc(px, py, s * 0.45, 0, Math.PI * 2);
      }
      break;
    }
    case "cloud": {
      ctx.moveTo(-s * 0.7, s * 0.4);
      ctx.arc(-s * 0.5, s * 0.05, s * 0.38, Math.PI * 0.6, Math.PI * 1.6);
      ctx.arc(-s * 0.05, -s * 0.25, s * 0.48, Math.PI * 1.1, Math.PI * 1.95);
      ctx.arc(s * 0.5, s * 0.05, s * 0.4, Math.PI * 1.4, Math.PI * 0.4);
      ctx.closePath();
      break;
    }
    case "crown": {
      ctx.moveTo(-s * 0.9, s * 0.6);
      ctx.lineTo(-s * 0.95, -s * 0.45);
      ctx.lineTo(-s * 0.45, s * 0.05);
      ctx.lineTo(0, -s * 0.7);
      ctx.lineTo(s * 0.45, s * 0.05);
      ctx.lineTo(s * 0.95, -s * 0.45);
      ctx.lineTo(s * 0.9, s * 0.6);
      ctx.closePath();
      break;
    }
    case "moon": {
      ctx.arc(0, 0, s * 0.85, Math.PI * 0.35, Math.PI * 1.65, false);
      ctx.arc(s * 0.35, -s * 0.05, s * 0.7, Math.PI * 1.45, Math.PI * 0.55, true);
      ctx.closePath();
      break;
    }
    case "bow": {
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-s * 0.5, -s * 0.9, -s * 1.1, -s * 0.5, -s * 0.95, 0);
      ctx.bezierCurveTo(-s * 1.1, s * 0.5, -s * 0.5, s * 0.9, 0, 0);
      ctx.bezierCurveTo(s * 0.5, -s * 0.9, s * 1.1, -s * 0.5, s * 0.95, 0);
      ctx.bezierCurveTo(s * 1.1, s * 0.5, s * 0.5, s * 0.9, 0, 0);
      ctx.closePath();
      break;
    }
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const previewCache = new Map<string, string>();

/** A PNG data URL of the sticker, for the picker and the drag layer. */
export function stickerPreview(def: StickerDef, px = 160, tight = false): string {
  const key = `${def.id}:${px}:${tight}:${displayFont}`;
  const hit = previewCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  if (tight && def.kind === "label") {
    // Cropped to the pill, for the sticker picker.
    const size = px * 2;
    const m = canvas.getContext("2d")!;
    m.font = `700 ${size * 0.3}px ${displayFont}`;
    canvas.width = Math.ceil(m.measureText(def.text).width + size * 0.3 * 1.3 + 16);
    canvas.height = Math.ceil(size * 0.48 + 16);
    drawSticker(canvas.getContext("2d")!, def, canvas.width / 2, canvas.height / 2, size);
    const url = canvas.toDataURL("image/png");
    previewCache.set(key, url);
    return url;
  }
  // Labels are wider than tall; give them room.
  canvas.width = def.kind === "label" ? px * 2 : px;
  canvas.height = px;
  const ctx = canvas.getContext("2d")!;
  drawSticker(ctx, def, canvas.width / 2, px / 2, px * 0.8);
  const url = canvas.toDataURL("image/png");
  previewCache.set(key, url);
  return url;
}
