import { XIcon } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";

import { Button } from "../components/ui/button";
import { useWorkshop } from "./store";

/** Where the slot goes. Each place pushes the app aside; it never floats over anything. */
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
  const { dockOpen, dockTop, dockH, set } = useWorkshop();
  const host = useHost(dockTop ? "ws-video" : "ws-video-bottom");
  useEffect(() => {
    document.documentElement.style.setProperty("--ws-video-h", `${dockH}vh`);
  }, [dockH]);
  if (!dockOpen || !host) return null;
  return createPortal(
    <div className="ws-dock">
      <div className="ws-slot" />
      <Button
        size="icon-xs"
        variant="outline"
        className="ws-dock-close"
        aria-label="Close video slot"
        onClick={() => set({ dockOpen: false })}
      >
        <XIcon />
      </Button>
    </div>,
    host,
  );
}
