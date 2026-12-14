/** Reads a wallpaper and picks the colours the app should wear with it. */

export interface Palette {
  accent: string;
  bg: string;
  bg2: string;
  card: string;
  row: string;
  rowHover: string;
}

export const DEFAULT_PALETTE: Palette = {
  accent: "#ff7a3d",
  bg: "#1b1411",
  bg2: "#1d1612",
  card: "#261c16",
  row: "#2d2219",
  rowHover: "#38291f",
};

function hsl(h: number, s: number, l: number): string {
  return `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
}

function toHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  let h = 0;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

export function paletteFromPixels(data: Uint8ClampedArray): Palette {
  const buckets = Array.from({ length: 12 }, () => ({ weight: 0, hue: 0, sat: 0 }));
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3]! < 200) continue;
    const [h, s, l] = toHsl(data[index]!, data[index + 1]!, data[index + 2]!);
    // Vivid, mid-bright pixels speak for the picture; grey, black and white do not.
    const weight = s * s * (1 - Math.abs(2 * l - 1));
    const bucket = buckets[Math.floor(h / 30) % 12]!;
    bucket.weight += weight;
    bucket.hue += h * weight;
    bucket.sat += s * weight;
  }
  const best = buckets.reduce((top, next) => (next.weight > top.weight ? next : top));
  if (best.weight < 1) return DEFAULT_PALETTE;
  const hue = best.hue / best.weight;
  const sat = best.sat / best.weight;
  return {
    accent: hsl(hue, Math.min(0.95, Math.max(0.65, sat)), 0.62),
    bg: hsl(hue, 0.22, 0.085),
    bg2: hsl(hue, 0.22, 0.095),
    card: hsl(hue, 0.2, 0.125),
    row: hsl(hue, 0.2, 0.14),
    rowHover: hsl(hue, 0.2, 0.175),
  };
}

export function paletteFromImage(src: string): Promise<Palette> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 48;
      canvas.height = 48;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return resolve(DEFAULT_PALETTE);
      context.drawImage(image, 0, 0, 48, 48);
      resolve(paletteFromPixels(context.getImageData(0, 0, 48, 48).data));
    };
    image.onerror = () => resolve(DEFAULT_PALETTE);
    image.src = src;
  });
}

const VARS: Record<keyof Palette, string> = {
  accent: "--ws-accent",
  bg: "--ws-bg",
  bg2: "--ws-bg2",
  card: "--ws-card",
  row: "--ws-row",
  rowHover: "--ws-row-hover",
};

export function applyPalette(palette: Palette | null) {
  const style = document.documentElement.style;
  for (const key of Object.keys(VARS) as Array<keyof Palette>) {
    if (palette) style.setProperty(VARS[key], palette[key]);
    else style.removeProperty(VARS[key]);
  }
}
