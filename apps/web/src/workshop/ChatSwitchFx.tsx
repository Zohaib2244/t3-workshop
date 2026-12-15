import { useRouterState } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef } from "react";

const PRESS_TIMEOUT_MS = 900;

/**
 * Switching chats: the row answers the press at once and the old conversation dims, then the new
 * one rises in when the route lands. Only CSS opacity and transform move (see workshop.css), so
 * the main thread's work on a long chat cannot make the motion stutter.
 */
export function ChatSwitchFx() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const settle = useRef<() => void>(() => undefined);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- document-level click listener marking the pressed row and the leaving conversation
  useEffect(() => {
    const root = document.documentElement;
    let pressed: Element | null = null;
    let timer = 0;
    settle.current = () => {
      window.clearTimeout(timer);
      pressed?.removeAttribute("data-ws-pending");
      pressed = null;
      delete root.dataset.wsLeaving;
    };
    const press = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const row = target?.closest(".ws-row");
      if (!row || row.hasAttribute("aria-current")) return;
      // The row's own buttons (settle, snooze, pin) do not leave the chat.
      const inner = target?.closest("button, a, input");
      if (inner && inner !== row && row.contains(inner)) return;
      settle.current();
      pressed = row;
      row.setAttribute("data-ws-pending", "");
      root.dataset.wsLeaving = "";
      timer = window.setTimeout(() => settle.current(), PRESS_TIMEOUT_MS);
    };
    document.addEventListener("click", press, true);
    return () => {
      document.removeEventListener("click", press, true);
      settle.current();
    };
  }, []);

  const lastPath = useRef(pathname);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- restarts the CSS enter animation on <html> when the route changes
  useLayoutEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    settle.current();
    const root = document.documentElement;
    // Two identical keyframes: swapping between them restarts the animation.
    root.dataset.wsSwitch = root.dataset.wsSwitch === "a" ? "b" : "a";
  }, [pathname]);

  return null;
}
