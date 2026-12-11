/**
 * Photo filters.
 *
 * Each filter is a list of colour operations (the same ones CSS supports) plus
 * optional overlays. The live preview uses the CSS `filter` string on the
 * <video> element, and the captured photo applies the *same* maths to pixels
 * with a colour matrix. That keeps preview and result identical on every
 * browser, including Safari, which has no canvas `ctx.filter`.
 */

export type ColorOp =
  | { type: "brightness"; amount: number }
  | { type: "contrast"; amount: number }
  | { type: "saturate"; amount: number }
  | { type: "grayscale"; amount: number }
  | { type: "sepia"; amount: number }
  | { type: "hueRotate"; deg: number };

export type BlendMode = "soft-light" | "multiply" | "screen" | "overlay";

export interface BoothFilter {
  id: string;
  name: string;
  ops: ColorOp[];
  tint?: { color: string; opacity: number; blend: BlendMode };
  vignette?: number; // 0..1 strength
  grain?: number; // 0..1 strength
}

export const FILTERS: BoothFilter[] = [
  { id: "natural", name: "Natural", ops: [] },
  {
    id: "peach",
    name: "Peach",
    ops: [
      { type: "brightness", amount: 1.05 },
      { type: "saturate", amount: 1.1 },
    ],
    tint: { color: "#ffb37a", opacity: 0.28, blend: "soft-light" },
  },
  {
    id: "film98",
    name: "Film '98",
    ops: [
      { type: "contrast", amount: 1.1 },
      { type: "saturate", amount: 0.85 },
      { type: "sepia", amount: 0.18 },
    ],
    vignette: 0.35,
    grain: 0.14,
  },
  {
    id: "noir",
    name: "Noir",
    ops: [
      { type: "grayscale", amount: 1 },
      { type: "contrast", amount: 1.25 },
      { type: "brightness", amount: 1.05 },
    ],
    vignette: 0.4,
    grain: 0.1,
  },
  {
    id: "dreamy",
    name: "Dreamy",
    ops: [
      { type: "brightness", amount: 1.1 },
      { type: "contrast", amount: 0.9 },
      { type: "saturate", amount: 1.15 },
    ],
    tint: { color: "#f7a8c8", opacity: 0.2, blend: "screen" },
  },
  {
    id: "golden",
    name: "Golden hour",
    ops: [
      { type: "sepia", amount: 0.25 },
      { type: "saturate", amount: 1.3 },
      { type: "hueRotate", deg: -10 },
      { type: "brightness", amount: 1.03 },
    ],
    tint: { color: "#ffcf6e", opacity: 0.3, blend: "soft-light" },
    vignette: 0.2,
  },
  {
    id: "sunday",
    name: "Cool Sunday",
    ops: [
      { type: "saturate", amount: 0.9 },
      { type: "hueRotate", deg: 8 },
      { type: "brightness", amount: 1.05 },
    ],
    tint: { color: "#9fc5ff", opacity: 0.25, blend: "soft-light" },
  },
  {
    id: "polaroid",
    name: "Polaroid",
    ops: [
      { type: "contrast", amount: 0.95 },
      { type: "brightness", amount: 1.08 },
      { type: "saturate", amount: 0.9 },
      { type: "sepia", amount: 0.1 },
    ],
    tint: { color: "#fff1d6", opacity: 0.18, blend: "multiply" },
    vignette: 0.25,
  },
  {
    id: "pop",
    name: "Pop",
    ops: [
      { type: "contrast", amount: 1.2 },
      { type: "saturate", amount: 1.6 },
    ],
  },
];

export const DEFAULT_FILTER = FILTERS[0];

export function getFilter(id: string): BoothFilter {
  return FILTERS.find((f) => f.id === id) ?? DEFAULT_FILTER;
}

/** CSS filter string for the live preview. */
export function cssFilter(filter: BoothFilter): string {
  if (filter.ops.length === 0) return "none";
  return filter.ops
    .map((op) => {
      switch (op.type) {
        case "brightness":
          return `brightness(${op.amount})`;
        case "contrast":
          return `contrast(${op.amount})`;
        case "saturate":
          return `saturate(${op.amount})`;
        case "grayscale":
          return `grayscale(${op.amount})`;
        case "sepia":
          return `sepia(${op.amount})`;
        case "hueRotate":
          return `hue-rotate(${op.deg}deg)`;
      }
    })
    .join(" ");
}

/* ---------- Colour matrix maths (Filter Effects spec) ---------- */

/** 3x4 affine matrix, row-major: [r0 r1 r2 rOff, g0 g1 g2 gOff, b0 b1 b2 bOff]. Offsets are in 0..1. */
type Matrix = number[];

const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

function opMatrix(op: ColorOp): Matrix {
  switch (op.type) {
    case "brightness": {
      const b = op.amount;
      return [b, 0, 0, 0, 0, b, 0, 0, 0, 0, b, 0];
    }
    case "contrast": {
      const c = op.amount;
      const o = 0.5 - 0.5 * c;
      return [c, 0, 0, o, 0, c, 0, o, 0, 0, c, o];
    }
    case "saturate": {
      const s = op.amount;
      return [
        0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0,
        0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0,
        0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0,
      ];
    }
    case "grayscale": {
      const g = 1 - Math.min(1, Math.max(0, op.amount));
      return [
        0.2126 + 0.7874 * g, 0.7152 - 0.7152 * g, 0.0722 - 0.0722 * g, 0,
        0.2126 - 0.2126 * g, 0.7152 + 0.2848 * g, 0.0722 - 0.0722 * g, 0,
        0.2126 - 0.2126 * g, 0.7152 - 0.7152 * g, 0.0722 + 0.9278 * g, 0,
      ];
    }
    case "sepia": {
      const a = 1 - Math.min(1, Math.max(0, op.amount));
      return [
        0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a, 0,
        0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a, 0,
        0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a, 0,
      ];
    }
    case "hueRotate": {
      const rad = (op.deg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      return [
        0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928, 0,
        0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.14, 0.072 - cos * 0.072 - sin * 0.283, 0,
        0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072, 0,
      ];
    }
  }
}

/** Returns b ∘ a (apply a first, then b). */
function multiply(b: Matrix, a: Matrix): Matrix {
  const out = new Array<number>(12);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      let v = 0;
      for (let k = 0; k < 3; k++) v += b[row * 4 + k] * a[k * 4 + col];
      if (col === 3) v += b[row * 4 + 3];
      out[row * 4 + col] = v;
    }
  }
  return out;
}

function filterMatrix(filter: BoothFilter): Matrix {
  // CSS clamps after every function; we approximate by composing and clamping once.
  return filter.ops.reduce<Matrix>((acc, op) => multiply(opMatrix(op), acc), IDENTITY);
}

/** Apply the filter's colour ops to a canvas in place. */
export function applyColorOps(ctx: CanvasRenderingContext2D, w: number, h: number, filter: BoothFilter) {
  if (filter.ops.length === 0) return;
  const m = filterMatrix(filter);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const o0 = m[3] * 255, o1 = m[7] * 255, o2 = m[11] * 255;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    d[i] = m[0] * r + m[1] * g + m[2] * b + o0; // Uint8ClampedArray clamps for us
    d[i + 1] = m[4] * r + m[5] * g + m[6] * b + o1;
    d[i + 2] = m[8] * r + m[9] * g + m[10] * b + o2;
  }
  ctx.putImageData(img, 0, 0);
}

/** Tint, vignette and grain, drawn on top of the colour-corrected photo. */
export function applyOverlays(ctx: CanvasRenderingContext2D, w: number, h: number, filter: BoothFilter) {
  if (filter.tint) {
    ctx.save();
    ctx.globalCompositeOperation = filter.tint.blend;
    ctx.globalAlpha = filter.tint.opacity;
    ctx.fillStyle = filter.tint.color;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (filter.vignette) {
    ctx.save();
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(20,8,4,${filter.vignette})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (filter.grain) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const amp = filter.grain * 60;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * amp;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
  }
}

/** CSS background for the preview vignette overlay. */
export function cssVignette(strength: number): string {
  return `radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(20,8,4,${strength}) 100%)`;
}
