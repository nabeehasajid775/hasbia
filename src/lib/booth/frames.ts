/** Strip frame themes: background, pattern, photo border and footer type. */

export type FramePattern = "none" | "dots" | "hearts" | "stars" | "gingham" | "sprockets" | "confetti";

export interface BoothFrame {
  id: string;
  name: string;
  /** One colour or a vertical gradient. */
  background: string | [string, string];
  pattern: FramePattern;
  patternColor: string;
  photoBorder: string;
  photoBorderWidth: number;
  photoRadius: number;
  text: string;
  subtext: string;
  /** Swatch shown in the picker. */
  swatch: string;
}

export const FRAMES: BoothFrame[] = [
  {
    id: "cream",
    name: "Cream",
    background: "#fff7ee",
    pattern: "none",
    patternColor: "transparent",
    photoBorder: "#ffffff",
    photoBorderWidth: 0,
    photoRadius: 10,
    text: "#2b1b17",
    subtext: "#9a7d71",
    swatch: "linear-gradient(135deg,#fff7ee,#f3e3d3)",
  },
  {
    id: "rose",
    name: "Rose kiss",
    background: ["#ffd3dc", "#f7a1b4"],
    pattern: "hearts",
    patternColor: "rgba(242,92,120,0.22)",
    photoBorder: "#ffffff",
    photoBorderWidth: 8,
    photoRadius: 14,
    text: "#7a1f35",
    subtext: "#b04a63",
    swatch: "linear-gradient(135deg,#ffd3dc,#f25c78)",
  },
  {
    id: "butter",
    name: "Butter picnic",
    background: "#fff3c4",
    pattern: "gingham",
    patternColor: "rgba(255,179,122,0.28)",
    photoBorder: "#ffffff",
    photoBorderWidth: 8,
    photoRadius: 6,
    text: "#6b3d12",
    subtext: "#a86d35",
    swatch: "repeating-linear-gradient(45deg,#ffe08a 0 8px,#fff3c4 8px 16px)",
  },
  {
    id: "sage",
    name: "Sage garden",
    background: ["#e4f2e3", "#bcdcc0"],
    pattern: "dots",
    patternColor: "rgba(60,120,80,0.16)",
    photoBorder: "#fffdf6",
    photoBorderWidth: 8,
    photoRadius: 16,
    text: "#24452d",
    subtext: "#4d7a58",
    swatch: "linear-gradient(135deg,#e4f2e3,#9bc9a5)",
  },
  {
    id: "lilac",
    name: "Lilac dream",
    background: ["#e9defc", "#ffd9c2"],
    pattern: "confetti",
    patternColor: "rgba(255,255,255,0.7)",
    photoBorder: "#ffffff",
    photoBorderWidth: 6,
    photoRadius: 20,
    text: "#4a2c7a",
    subtext: "#7d61a8",
    swatch: "linear-gradient(135deg,#c6b3f0,#ffd9c2)",
  },
  {
    id: "midnight",
    name: "Midnight",
    background: ["#1f2340", "#3a2b5c"],
    pattern: "stars",
    patternColor: "rgba(255,224,138,0.75)",
    photoBorder: "#fdf3e1",
    photoBorderWidth: 6,
    photoRadius: 8,
    text: "#fdf3e1",
    subtext: "#c9b8e8",
    swatch: "linear-gradient(135deg,#1f2340,#3a2b5c)",
  },
  {
    id: "film",
    name: "Film reel",
    background: "#151112",
    pattern: "sprockets",
    patternColor: "#fff7ee",
    photoBorder: "#151112",
    photoBorderWidth: 0,
    photoRadius: 2,
    text: "#fff7ee",
    subtext: "#b9a99f",
    swatch: "linear-gradient(135deg,#151112,#3b3133)",
  },
];

export const DEFAULT_FRAME = FRAMES[0];

export function getFrame(id: string): BoothFrame {
  return FRAMES.find((f) => f.id === id) ?? DEFAULT_FRAME;
}
