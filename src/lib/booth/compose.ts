import { applyColorOps, applyOverlays, type BoothFilter } from "./filters";
import type { BoothFrame } from "./frames";
import { layoutGeometry, type BoothLayout } from "./layouts";
import { drawSticker, getSticker, roundRect, type PlacedSticker } from "./stickers";

/** Long side of a captured photo, in px. Enough for a crisp print-size strip. */
const SHOT_LONG_SIDE = 1200;

type Source = HTMLVideoElement | HTMLImageElement;

function sourceSize(src: Source) {
  if (src instanceof HTMLVideoElement) return { w: src.videoWidth, h: src.videoHeight };
  return { w: src.naturalWidth, h: src.naturalHeight };
}

/**
 * Grab one photo from the camera (or an uploaded image), crop it to the
 * layout's aspect ratio, mirror it like a selfie if asked, and bake in the filter.
 */
export function capturePhoto(
  src: Source,
  aspect: number,
  filter: BoothFilter,
  mirror: boolean,
): HTMLCanvasElement {
  const { w: sw, h: sh } = sourceSize(src);
  if (!sw || !sh) throw new Error("The camera is not ready yet.");

  const outW = aspect >= 1 ? SHOT_LONG_SIDE : Math.round(SHOT_LONG_SIDE * aspect);
  const outH = Math.round(outW / aspect);

  // Centre "cover" crop.
  let cw = sw;
  let ch = sw / aspect;
  if (ch > sh) {
    ch = sh;
    cw = sh * aspect;
  }
  const cx = (sw - cw) / 2;
  const cy = (sh - ch) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.save();
  if (mirror) {
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(src, cx, cy, cw, ch, 0, 0, outW, outH);
  ctx.restore();

  applyColorOps(ctx, outW, outH, filter);
  applyOverlays(ctx, outW, outH, filter);
  return canvas;
}

export interface ComposeOptions {
  layout: BoothLayout;
  frame: BoothFrame;
  shots: HTMLCanvasElement[];
  caption: string;
  dateText: string;
  fontFamily: string;
  stickers?: PlacedSticker[];
  /** 1 = full resolution. Use < 1 for fast previews. */
  scale?: number;
}

/** Draw the full strip onto `canvas` (resizing it). */
export function composeStrip(canvas: HTMLCanvasElement, opts: ComposeOptions) {
  const { layout, frame, shots, caption, dateText, fontFamily, stickers = [], scale = 1 } = opts;
  const geo = layoutGeometry(layout);
  canvas.width = Math.round(geo.width * scale);
  canvas.height = Math.round(geo.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const W = geo.width;
  const H = geo.height;

  // Background
  if (Array.isArray(frame.background)) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, frame.background[0]);
    g.addColorStop(1, frame.background[1]);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = frame.background;
  }
  ctx.fillRect(0, 0, W, H);
  drawPattern(ctx, frame, W, H, layout.pad);

  // Photos
  geo.slots.forEach((slot, i) => {
    const shot = shots[i];
    const bw = frame.photoBorderWidth;
    if (bw > 0) {
      ctx.save();
      ctx.shadowColor = "rgba(43,27,23,0.18)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 4;
      roundRect(ctx, slot.x - bw, slot.y - bw, slot.w + bw * 2, slot.h + bw * 2, frame.photoRadius + bw);
      ctx.fillStyle = frame.photoBorder;
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    roundRect(ctx, slot.x, slot.y, slot.w, slot.h, frame.photoRadius);
    ctx.clip();
    if (shot) {
      ctx.drawImage(shot, slot.x, slot.y, slot.w, slot.h);
    } else {
      ctx.fillStyle = "rgba(43,27,23,0.08)";
      ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
    }
    ctx.restore();
  });

  // Footer: caption, date and the Hasbia mark
  const f = geo.footer;
  const centreX = W / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const text = caption.trim() || "hasbia";
  let size = layout.cols > 1 ? 54 : 58;
  ctx.font = `600 ${size}px ${fontFamily}`;
  while (ctx.measureText(text).width > W - layout.pad * 2 && size > 24) {
    size -= 2;
    ctx.font = `600 ${size}px ${fontFamily}`;
  }
  ctx.fillStyle = frame.text;
  ctx.fillText(text, centreX, f.y + f.h * 0.52);

  ctx.font = `500 24px ${fontFamily}`;
  ctx.fillStyle = frame.subtext;
  const sub = dateText ? `${dateText}  ·  made in hasbia` : "made in hasbia";
  ctx.fillText(sub, centreX, f.y + f.h * 0.52 + 44);

  // Stickers on top of everything
  for (const p of stickers) {
    const def = getSticker(p.stickerId);
    if (!def) continue;
    const box = p.size * W;
    drawSticker(ctx, def, p.x * W, p.y * H, box * 0.8, p.rotation);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return geo;
}

function drawPattern(ctx: CanvasRenderingContext2D, frame: BoothFrame, W: number, H: number, pad: number) {
  ctx.save();
  ctx.fillStyle = frame.patternColor;
  ctx.strokeStyle = frame.patternColor;
  // Deterministic pseudo-random so a strip looks the same every time it is redrawn.
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  switch (frame.pattern) {
    case "dots":
      for (let y = 18; y < H; y += 36) {
        for (let x = (y / 36) % 2 ? 18 : 36; x < W; x += 36) {
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    case "hearts":
      for (let y = 30; y < H; y += 70) {
        for (let x = (y / 70) % 2 ? 30 : 65; x < W; x += 70) {
          heart(ctx, x, y, 11);
        }
      }
      break;
    case "stars":
      for (let i = 0; i < (W * H) / 9000; i++) {
        const x = rand() * W;
        const y = rand() * H;
        const r = 1 + rand() * 2.6;
        ctx.globalAlpha = 0.4 + rand() * 0.6;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case "gingham": {
      const step = 28;
      for (let x = 0; x < W; x += step * 2) ctx.fillRect(x, 0, step, H);
      for (let y = 0; y < H; y += step * 2) ctx.fillRect(0, y, W, step);
      break;
    }
    case "confetti": {
      const colours = ["rgba(255,255,255,0.75)", "rgba(242,92,120,0.35)", "rgba(255,224,138,0.6)"];
      for (let i = 0; i < (W * H) / 7000; i++) {
        ctx.fillStyle = colours[i % colours.length];
        ctx.save();
        ctx.translate(rand() * W, rand() * H);
        ctx.rotate(rand() * Math.PI);
        ctx.fillRect(-6, -2.5, 12, 5);
        ctx.restore();
      }
      break;
    }
    case "sprockets": {
      const w = 16;
      const h = 22;
      const margin = (pad - w) / 2;
      for (let y = 20; y < H - h; y += 44) {
        roundRect(ctx, margin, y, w, h, 4);
        ctx.fill();
        roundRect(ctx, W - margin - w, y, w, h, 4);
        ctx.fill();
      }
      break;
    }
    case "none":
      break;
  }
  ctx.restore();
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.85);
  ctx.bezierCurveTo(x - s * 1.3, y - s * 0.05, x - s * 0.65, y - s * 1.05, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.65, y - s * 1.05, x + s * 1.3, y - s * 0.05, x, y + s * 0.85);
  ctx.fill();
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = "image/jpeg", quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not export the strip."))), type, quality);
  });
}
