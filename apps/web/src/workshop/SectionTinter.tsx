import { useEffect } from "react";

import { useWorkshop } from "./store";

const cache = new Map<string, string>();
const NEUTRAL = "#8a8f98";

function hashColor(text: string): string {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 62% 56%)`;
}

/** The hue that covers most of the icon. Averaging every hue would turn red and green into mud. */
function dominantColor(source: CanvasImageSource): string {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(source, 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size);
  const buckets = Array.from({ length: 12 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));
  let opaque = 0;
  let colourful = 0;
  for (let index = 0; index < data.length; index += 4) {
    const [r, g, b, a] = [data[index]!, data[index + 1]!, data[index + 2]!, data[index + 3]!];
    if (a < 128) continue;
    opaque += 1;
    const max = Math.max(r, g, b);
    const spread = max - Math.min(r, g, b);
    if (spread < 32) continue;
    colourful += 1;
    const sector =
      max === r ? (g - b) / spread : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
    const bucket = buckets[Math.floor((((sector * 60 + 360) % 360) + 15) / 30) % 12]!;
    bucket.weight += spread;
    bucket.r += r * spread;
    bucket.g += g * spread;
    bucket.b += b * spread;
  }
  if (opaque === 0 || colourful / opaque < 0.04) return NEUTRAL;
  const best = buckets.reduce((top, bucket) => (bucket.weight > top.weight ? bucket : top));
  const mix = (channel: number) => Math.round(channel / best.weight);
  return `rgb(${mix(best.r)} ${mix(best.g)} ${mix(best.b)})`;
}

/**
 * An image icon is read from the element already on screen: project icons are data: URLs, which the
 * desktop app does not let a page fetch. A remote icon taints the canvas, so that one is fetched.
 */
async function imageColor(img: HTMLImageElement): Promise<string> {
  const known = cache.get(img.src);
  if (known) return known;
  await img.decode();
  let color: string;
  try {
    color = dominantColor(img);
  } catch {
    const blob = await (await fetch(img.src)).blob();
    color = dominantColor(await createImageBitmap(blob));
  }
  cache.set(img.src, color);
  return color;
}

/** The colour of the icon shown at the start of a section header. */
async function iconColor(header: HTMLElement): Promise<string> {
  const button = header.querySelector("button");
  const icon = button?.firstElementChild;
  const name = button?.textContent ?? "";
  if (!button || !icon) return hashColor(name);
  const img = button.querySelector<HTMLImageElement>("img:not([hidden])");
  if (img) return imageColor(img).catch(() => hashColor(name));
  // Monograms and drawn icons carry their colour as the text colour.
  return getComputedStyle(icon.querySelector("svg") ?? icon).color;
}

/**
 * Sections can wear the theme colour or a tint of their project's icon. In icon mode each project
 * header and the threads under it get --ws-sec, read from the icon.
 */
export function SectionTinter() {
  const mode = useWorkshop((state) => state.sectionTint);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps <html> and each section's --ws-sec in step with the sidebar DOM while mounted
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.wsSections = mode;
    if (mode !== "icon") return;
    let timer = 0;
    let alive = true;
    const paint = async () => {
      let current = "";
      for (const li of document.querySelectorAll<HTMLElement>("li.ws-gh, li.ws-gr")) {
        if (li.classList.contains("ws-gh")) current = await iconColor(li);
        if (!alive) return;
        if (current) li.style.setProperty("--ws-sec", current);
      }
    };
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void paint(), 120);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();
    return () => {
      alive = false;
      window.clearTimeout(timer);
      observer.disconnect();
      delete root.dataset.wsSections;
    };
  }, [mode]);
  return null;
}
