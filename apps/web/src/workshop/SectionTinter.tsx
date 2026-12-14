import { useEffect } from "react";

import { useWorkshop } from "./store";

const cache = new Map<string, string>();

function hashColor(text: string): string {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 62% 56%)`;
}

/** The icon's own colour: its most colourful pixels, averaged. Falls back to a colour from the name. */
async function iconColor(src: string, name: string): Promise<string> {
  const known = cache.get(src);
  if (known) return known;
  let color = hashColor(name);
  try {
    const blob = await (await fetch(src)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 24;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(bitmap, 0, 0, 24, 24);
    const { data } = context.getImageData(0, 0, 24, 24);
    let r = 0;
    let g = 0;
    let b = 0;
    let weight = 0;
    for (let index = 0; index < data.length; index += 4) {
      const [pr, pg, pb, pa] = [data[index]!, data[index + 1]!, data[index + 2]!, data[index + 3]!];
      const spread = Math.max(pr, pg, pb) - Math.min(pr, pg, pb);
      const w = (pa / 255) * (spread + 8) ** 2;
      r += pr * w;
      g += pg * w;
      b += pb * w;
      weight += w;
    }
    if (weight > 0) color = `rgb(${Math.round(r / weight)} ${Math.round(g / weight)} ${Math.round(b / weight)})`;
  } catch {
    // Cross-origin or an image the browser cannot decode: the name's colour stands in.
  }
  cache.set(src, color);
  return color;
}

/**
 * Sections can wear the theme colour or a tint of their project's icon. In icon mode each project
 * header and the threads under it get --ws-sec, read from the icon.
 */
export function SectionTinter() {
  const mode = useWorkshop((state) => state.sectionTint);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.wsSections = mode;
    if (mode !== "icon") return;
    let timer = 0;
    let alive = true;
    const paint = async () => {
      let current = "";
      for (const li of document.querySelectorAll<HTMLElement>("li.ws-gh, li.ws-gr")) {
        if (li.classList.contains("ws-gh")) {
          const img = li.querySelector("img");
          const name = li.querySelector("button")?.textContent ?? "";
          current = await iconColor(img?.src ?? "", name);
        }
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
