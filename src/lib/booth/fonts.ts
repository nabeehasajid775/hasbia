import { setStickerFont } from "./stickers";

/**
 * next/font gives the display font a generated family name and exposes it as
 * the CSS variable --font-fraunces. Canvas text needs the real name, and the
 * font must be loaded before we draw or the browser silently uses a fallback.
 */
export async function loadDisplayFont(): Promise<string> {
  const fallback = "Georgia, serif";
  if (typeof document === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--font-fraunces").trim();
  const family = raw || fallback;
  try {
    await Promise.all([document.fonts.load(`600 40px ${family}`), document.fonts.load(`700 40px ${family}`), document.fonts.load(`500 24px ${family}`)]);
  } catch {
    // Drawing still works with the fallback font.
  }
  setStickerFont(family);
  return family;
}
