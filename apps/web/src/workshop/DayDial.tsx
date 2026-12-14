import { useEffect, useState } from "react";

import { useWorkshop } from "./store";
import { useNow } from "./useHour";

export function useFullscreen(): boolean {
  const bridge = typeof window === "undefined" ? undefined : window.desktopBridge;
  const [fullscreen, setFullscreen] = useState(() =>
    typeof bridge?.getWindowFullscreenState === "function" ? bridge.getWindowFullscreenState() : false,
  );
  useEffect(() => {
    if (typeof bridge?.onWindowFullscreenStateChange !== "function") return;
    return bridge.onWindowFullscreenStateChange(setFullscreen);
  }, [bridge]);
  return fullscreen;
}

const SKY: ReadonlyArray<readonly [number, string, string]> = [
  [0, "#0d1233", "#1b2552"],
  [5, "#1d2350", "#6b4a7a"],
  [7, "#e58a5b", "#f4c27a"],
  [11, "#5aa6e8", "#a9d6f5"],
  [16, "#6aa7e0", "#f2c98a"],
  [18.5, "#c4553e", "#f08a4b"],
  [20.5, "#251c4a", "#3b2d63"],
  [24, "#0d1233", "#1b2552"],
];

function sky(hour: number): readonly [string, string] {
  let index = 0;
  while (index < SKY.length - 2 && hour >= SKY[index + 1]![0]) index += 1;
  return [SKY[index]![1], SKY[index]![2]];
}

/**
 * A small dial for the empty corner beside the clock (where the window buttons sit when not in
 * full screen): the sun or the moon travels around it through the day, over a sky that changes.
 */
export function DayDial() {
  const now = useNow();
  const override = useWorkshop((state) => state.hourOverride);
  const fullscreen = useFullscreen();
  const hour = override ?? now.getHours() + now.getMinutes() / 60;
  const angle = ((hour - 12) / 24) * Math.PI * 2;
  const x = 16 + Math.sin(angle) * 10.5;
  const y = 16 - Math.cos(angle) * 10.5;
  const day = hour >= 6 && hour < 18.5;
  const [top, bottom] = sky(hour);
  if (!fullscreen && window.desktopBridge) return null;
  return (
    <svg className="ws-dial" viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="ws-dial-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
        <clipPath id="ws-dial-clip">
          <circle cx="16" cy="16" r="15" />
        </clipPath>
      </defs>
      <circle cx="16" cy="16" r="15" fill="url(#ws-dial-sky)" />
      <g clipPath="url(#ws-dial-clip)">
        {!day ? (
          <>
            <circle cx="9" cy="9" r="0.8" fill="#fff" opacity="0.8" />
            <circle cx="23" cy="12" r="0.6" fill="#fff" opacity="0.6" />
            <circle cx="21" cy="23" r="0.7" fill="#fff" opacity="0.7" />
            <circle cx="8" cy="21" r="0.5" fill="#fff" opacity="0.5" />
          </>
        ) : null}
        {day ? (
          <>
            <circle cx={x} cy={y} r="5.5" fill="#ffd27a" opacity="0.35" />
            <circle cx={x} cy={y} r="3.4" fill="#ffb347" />
          </>
        ) : (
          <>
            <circle cx={x} cy={y} r="3.6" fill="#f3ead2" />
            <circle cx={x + 1.6} cy={y - 1} r="3.1" fill="#1b2552" opacity="0.92" />
          </>
        )}
        <path d="M0 24.5h32V32H0z" fill="#000" opacity="0.28" />
      </g>
      <circle cx="16" cy="16" r="15" fill="none" stroke="#ffffff30" />
    </svg>
  );
}
