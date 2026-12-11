export const VIBES = {
  couple: { label: "Couple", emoji: "💞", blurb: "Just the two of you", defaultSize: "duo", defaultTheme: "blush" },
  besties: { label: "Best friends", emoji: "🫶", blurb: "Your ride-or-die", defaultSize: "duo", defaultTheme: "butter" },
  long_distance: { label: "Long distance", emoji: "🌍", blurb: "Miles apart, still close", defaultSize: "duo", defaultTheme: "lilac" },
  siblings: { label: "Siblings", emoji: "🧸", blurb: "Since day one", defaultSize: "duo", defaultTheme: "sage" },
  family: { label: "Family", emoji: "🏡", blurb: "The whole household", defaultSize: "group", defaultTheme: "cream" },
  crew: { label: "Friend group", emoji: "🎉", blurb: "The group chat, but cosier", defaultSize: "group", defaultTheme: "apricot" },
} as const;
export type Vibe = keyof typeof VIBES;
export const VIBE_KEYS = Object.keys(VIBES) as Vibe[];

export const SIZES = {
  duo: { label: "Duo", limit: 2, blurb: "Exactly two people" },
  group: { label: "Group", limit: 12, blurb: "Up to 12 people" },
} as const;
export type SpaceSize = keyof typeof SIZES;

/** Visual themes for a Space. `bg` is the page wash, `chip` the accent behind the Space's emoji. */
export const THEMES = {
  cream: { label: "Cream", bg: "linear-gradient(180deg,#fff7ee,#f6e8da)", chip: "#ffe9d2", dark: false },
  blush: { label: "Blush", bg: "linear-gradient(180deg,#fff1f3,#ffd3dc)", chip: "#ffd3dc", dark: false },
  butter: { label: "Butter", bg: "linear-gradient(180deg,#fffaf0,#ffefb8)", chip: "#ffe08a", dark: false },
  sage: { label: "Sage", bg: "linear-gradient(180deg,#f6fbf4,#d6ebd9)", chip: "#cfe6d3", dark: false },
  lilac: { label: "Lilac", bg: "linear-gradient(180deg,#faf7ff,#e4daf8)", chip: "#e2d7fa", dark: false },
  apricot: { label: "Apricot", bg: "linear-gradient(180deg,#fff6ef,#ffd9bd)", chip: "#ffd2b0", dark: false },
  night: { label: "Night", bg: "linear-gradient(180deg,#2a2440,#1d1a2e)", chip: "#3a2b5c", dark: true },
} as const;
export type ThemeKey = keyof typeof THEMES;
export const THEME_KEYS = Object.keys(THEMES) as ThemeKey[];

export function themeOf(key: string | null | undefined) {
  return THEMES[(key as ThemeKey) in THEMES ? (key as ThemeKey) : "cream"];
}
export function vibeOf(key: string | null | undefined) {
  return VIBES[(key as Vibe) in VIBES ? (key as Vibe) : "besties"];
}
export function sizeLimit(size: string) {
  return size === "duo" ? 2 : 12;
}

export const PROFILE_COLORS = ["#f25c78", "#ff8a5b", "#f5b83d", "#5fae7a", "#4fa3c7", "#8b6fd6", "#d65fa8", "#6e5249"];
