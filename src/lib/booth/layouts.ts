/** Strip layouts. All measurements are in output pixels. */

export interface BoothLayout {
  id: string;
  name: string;
  description: string;
  shots: number;
  cols: number;
  rows: number;
  /** Width / height of each photo. */
  aspect: number;
  photoW: number;
  pad: number;
  gap: number;
  headerH: number;
  footerH: number;
}

export const LAYOUTS: BoothLayout[] = [
  {
    id: "classic4",
    name: "Classic strip",
    description: "4 photos, tall",
    shots: 4,
    cols: 1,
    rows: 4,
    aspect: 4 / 3,
    photoW: 600,
    pad: 44,
    gap: 26,
    headerH: 0,
    footerH: 190,
  },
  {
    id: "trio3",
    name: "Trio",
    description: "3 photos, tall",
    shots: 3,
    cols: 1,
    rows: 3,
    aspect: 4 / 3,
    photoW: 600,
    pad: 44,
    gap: 26,
    headerH: 0,
    footerH: 190,
  },
  {
    id: "grid4",
    name: "Postcard",
    description: "4 photos, 2 by 2",
    shots: 4,
    cols: 2,
    rows: 2,
    aspect: 4 / 3,
    photoW: 520,
    pad: 48,
    gap: 24,
    headerH: 0,
    footerH: 170,
  },
  {
    id: "polaroid1",
    name: "Polaroid",
    description: "1 photo, square",
    shots: 1,
    cols: 1,
    rows: 1,
    aspect: 1,
    photoW: 860,
    pad: 52,
    gap: 0,
    headerH: 0,
    footerH: 230,
  },
];

export const DEFAULT_LAYOUT = LAYOUTS[0];

export function getLayout(id: string): BoothLayout {
  return LAYOUTS.find((l) => l.id === id) ?? DEFAULT_LAYOUT;
}

export interface Slot {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function layoutGeometry(layout: BoothLayout) {
  const photoH = Math.round(layout.photoW / layout.aspect);
  const width = layout.pad * 2 + layout.cols * layout.photoW + (layout.cols - 1) * layout.gap;
  const height =
    layout.pad + layout.headerH + layout.rows * photoH + (layout.rows - 1) * layout.gap + layout.footerH;
  const slots: Slot[] = [];
  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) {
      slots.push({
        x: layout.pad + c * (layout.photoW + layout.gap),
        y: layout.pad + layout.headerH + r * (photoH + layout.gap),
        w: layout.photoW,
        h: photoH,
      });
    }
  }
  const footer = { x: 0, y: height - layout.footerH, w: width, h: layout.footerH };
  return { width, height, photoH, slots, footer };
}
