import { useEffect, useRef, useState } from "react";
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react";

import { useSidebar } from "../components/ui/sidebar";

const EDGE = 8;
const LEAVE_MS = 320;

/**
 * Arc-style sidebar. Pinned, it sits beside the chat. Unpinned, it hides, and moving the pointer
 * to the left edge floats it over the chat until the pointer leaves again.
 */
export function ArcSidebar() {
  const { state, isMobile } = useSidebar();
  const [peek, setPeek] = useState(false);
  const closing = useRef<number | undefined>(undefined);
  const hidden = state === "collapsed" && !isMobile;

  useEffect(() => {
    document.documentElement.toggleAttribute("data-ws-peek", hidden && peek);
    const sidebar = document.querySelector<HTMLElement>('[data-slot="sidebar"]');
    if (!sidebar || !hidden) return;
    // A hidden sidebar is inert; while it floats out, it must take the pointer.
    if (peek) sidebar.removeAttribute("inert");
    else sidebar.setAttribute("inert", "");
    return () => document.documentElement.removeAttribute("data-ws-peek");
  }, [hidden, peek]);

  // Leaving the floating sidebar (or the window) hides it again, unless a menu from it is open.
  useEffect(() => {
    if (!hidden || !peek) return;
    const card = document.querySelector<HTMLElement>('[data-slot="sidebar-container"]');
    const menuOpen = () =>
      document.querySelector(
        '[data-slot="popover-popup"], [data-slot="menu-popup"], [data-slot="dialog-popup"], [role="menu"], [role="dialog"]',
      ) !== null;
    const away = () => {
      window.clearTimeout(closing.current);
      closing.current = window.setTimeout(() => {
        if (menuOpen()) away();
        else setPeek(false);
      }, LEAVE_MS);
    };
    const back = () => window.clearTimeout(closing.current);
    const move = (event: PointerEvent) => {
      const right = card?.getBoundingClientRect().right ?? 0;
      if (event.clientX > right + 6) away();
      else back();
    };
    away();
    card?.addEventListener("pointerenter", back);
    card?.addEventListener("pointerleave", away);
    document.documentElement.addEventListener("pointerleave", away);
    window.addEventListener("pointermove", move);
    window.addEventListener("blur", away);
    return () => {
      card?.removeEventListener("pointerenter", back);
      card?.removeEventListener("pointerleave", away);
      document.documentElement.removeEventListener("pointerleave", away);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("blur", away);
      window.clearTimeout(closing.current);
    };
  }, [hidden, peek]);

  useEffect(() => {
    if (!hidden) setPeek(false);
  }, [hidden]);

  if (!hidden || peek) return null;
  return (
    <div
      className="ws-edge no-drag"
      style={{ width: EDGE }}
      aria-hidden
      onPointerEnter={() => setPeek(true)}
    />
  );
}

/** Pin the sidebar open, or let go of it so it shows on hover. */
export function PinSidebar() {
  const { state, toggleSidebar } = useSidebar();
  const pinned = state === "expanded";
  const Icon = pinned ? PanelLeftCloseIcon : PanelLeftOpenIcon;
  return (
    <button
      type="button"
      className="ws-pin no-drag"
      aria-label={pinned ? "Unpin sidebar, show on hover" : "Pin sidebar"}
      aria-pressed={pinned}
      onClick={toggleSidebar}
    >
      <Icon />
    </button>
  );
}
