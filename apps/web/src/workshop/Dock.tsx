import { ArrowUpDownIcon, XIcon } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";

import { Button } from "../components/ui/button";
import { useWorkshop, type DockSize } from "./store";

/** Where the slot goes. Each place pushes the app aside; it never floats over anything. */
export const DOCK_HOSTS: Record<DockSize, string> = {
  S: "ws-dock-side",
  M: "ws-dock-main",
  L: "ws-dock-wide",
};

function useHost(id: string): HTMLElement | null {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const read = () => setHost(document.getElementById(id));
    read();
    // Routes remount the main column, so keep looking.
    const observer = new MutationObserver(read);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [id]);
  return host;
}

export function Dock() {
  const { dockOpen, dockSize, dockTop, set } = useWorkshop();
  const host = useHost(DOCK_HOSTS[dockSize]);
  if (!dockOpen || !host) return null;
  return createPortal(
    <div className="ws-dock" data-top={dockTop || dockSize === "S" ? "" : undefined}>
      <div className="ws-slot" />
      <div className="mt-1.5 flex items-center justify-end gap-1">
        {(["S", "M", "L"] as const).map((size) => (
          <Button
            key={size}
            size="xs"
            variant={dockSize === size ? "default" : "outline"}
            onClick={() => set({ dockSize: size })}
          >
            {size}
          </Button>
        ))}
        {dockSize === "S" ? null : (
          <Button
            size="icon-xs"
            variant="outline"
            aria-label="Move to top or bottom"
            onClick={() => set({ dockTop: !dockTop })}
          >
            <ArrowUpDownIcon />
          </Button>
        )}
        <Button
          size="icon-xs"
          variant="outline"
          aria-label="Close video slot"
          onClick={() => set({ dockOpen: false })}
        >
          <XIcon />
        </Button>
      </div>
    </div>,
    host,
  );
}
