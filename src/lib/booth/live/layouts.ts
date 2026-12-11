import type { BoothLayout } from "../layouts";

/**
 * Layouts for the live (remote) booth. Every participant captures their own frame,
 * and the host joins the frames for each shot into one combined photo.
 *  - side:    one photo, people next to each other (portrait panels)
 *  - stacked: one photo, people one above the other (landscape panels)
 *  - strip:   a 3-photo strip, each photo with everyone side by side (square panels)
 */
export type LiveLayoutId = "side" | "stacked" | "strip";

export const LIVE_LAYOUTS: { id: LiveLayoutId; name: string; description: string; shots: number; panelAspect: number }[] = [
  { id: "side", name: "Side by side", description: "One photo, next to each other", shots: 1, panelAspect: 3 / 4 },
  { id: "stacked", name: "Stacked", description: "One photo, one above the other", shots: 1, panelAspect: 4 / 3 },
  { id: "strip", name: "Photo strip", description: "Three photos in a strip", shots: 3, panelAspect: 1 },
];

export function getLiveLayout(id: string) {
  return LIVE_LAYOUTS.find((l) => l.id === id) ?? LIVE_LAYOUTS[0];
}

/** Aspect (w/h) of one combined photo for `n` people. */
export function combinedAspect(id: LiveLayoutId, n: number) {
  const l = getLiveLayout(id);
  return id === "stacked" ? l.panelAspect / n : l.panelAspect * n;
}

/** A BoothLayout the existing compositor and Decorator understand. */
export function boothLayoutFor(id: LiveLayoutId, n: number): BoothLayout {
  const l = getLiveLayout(id);
  const aspect = combinedAspect(id, n);
  const tall = aspect < 1;
  return {
    id: `live-${id}-${n}`,
    name: l.name,
    description: l.description,
    shots: l.shots,
    cols: 1,
    rows: l.shots,
    aspect,
    photoW: tall ? 520 : l.shots > 1 ? 640 : 860,
    pad: 44,
    gap: 26,
    headerH: 0,
    footerH: l.shots > 1 ? 190 : 210,
  };
}

const GAP = 10;

/**
 * Join one shot's frames (one per person, in a fixed order) into a single canvas.
 * A missing frame (someone's camera dropped) becomes a soft placeholder panel.
 */
export function combineFrames(id: LiveLayoutId, frames: (HTMLCanvasElement | null)[], names: string[]): HTMLCanvasElement {
  const n = frames.length;
  const l = getLiveLayout(id);
  const panelW = id === "stacked" ? 1200 : id === "strip" ? 800 : 720;
  const panelH = Math.round(panelW / l.panelAspect);
  const canvas = document.createElement("canvas");
  canvas.width = id === "stacked" ? panelW : panelW * n + GAP * (n - 1);
  canvas.height = id === "stacked" ? panelH * n + GAP * (n - 1) : panelH;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff7ee";
  g.fillRect(0, 0, canvas.width, canvas.height);
  frames.forEach((f, i) => {
    const x = id === "stacked" ? 0 : i * (panelW + GAP);
    const y = id === "stacked" ? i * (panelH + GAP) : 0;
    if (f) {
      // cover-crop into the panel
      const s = Math.max(panelW / f.width, panelH / f.height);
      const w = f.width * s;
      const h = f.height * s;
      g.save();
      g.beginPath();
      g.rect(x, y, panelW, panelH);
      g.clip();
      g.drawImage(f, x + (panelW - w) / 2, y + (panelH - h) / 2, w, h);
      g.restore();
    } else {
      g.fillStyle = "#f6e8da";
      g.fillRect(x, y, panelW, panelH);
      g.fillStyle = "#a88d82";
      g.font = `600 ${Math.round(panelW / 14)}px sans-serif`;
      g.textAlign = "center";
      g.fillText(`${names[i] ?? "Someone"}'s camera dropped`, x + panelW / 2, y + panelH / 2);
    }
  });
  return canvas;
}
