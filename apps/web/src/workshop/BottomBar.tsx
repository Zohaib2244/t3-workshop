import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useGT } from "gt-react";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  FilesIcon,
  GitBranchIcon,
  GlobeIcon,
  GitCompareIcon,
  Maximize2Icon,
  Minimize2Icon,
  TerminalIcon,
  TvMinimalPlayIcon,
} from "lucide-react";

import { useStableCallback } from "~/hooks/useStableCallback";
import { observeResize } from "~/lib/observeResize";
import { setBarTerminalToggle, useDockBridge } from "./dockBridge";
import { useWorkshop } from "./store";

const BAR = 38;
const MIN = 150;

type PanelTab = "git" | "files" | "diff" | "browser" | "terminal";
/** The right-panel surface kind each of T3's tabs shows. */
const KIND: Record<Exclude<PanelTab, "git">, string> = {
  files: "files",
  diff: "diff",
  browser: "preview",
  terminal: "terminal",
};

/** The height the bottom panel has right now, kept inside what the column can spare. */
function useBottomHeight() {
  const stored = useWorkshop((state) => state.bottomH);
  const max = useWorkshop((state) => state.bottomMax);
  const [mainH, setMainH] = useState(900);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- watches the column's height in the DOM to cap the panel.
  useEffect(() => {
    const main = document.querySelector<HTMLElement>(".ws-main");
    if (!main) return;
    return observeResize(main, () => setMainH(main.clientHeight));
  }, []);
  const room = Math.max(MIN, mainH - BAR - 150);
  const h = max ? room : Math.min(Math.max(stored, MIN), room);
  return { h, room };
}

/** Which panel tab is showing, if any. */
function useShowing(): PanelTab | null {
  const git = useWorkshop((state) => state.gitOpen);
  const t3Open = useDockBridge((state) => state.t3Open);
  const kind = useDockBridge((state) => state.activeKind);
  if (git) return "git";
  if (!t3Open) return null;
  const hit = (Object.keys(KIND) as Array<keyof typeof KIND>).find((tab) => KIND[tab] === kind);
  return hit ?? null;
}

/**
 * The strip along the bottom of the window, like VS Code's panel bar. Each tab opens its surface
 * upward, and clicking the open tab again folds the panel away. Ctrl+J lands on the Terminal tab,
 * so there is only one terminal surface.
 */
export function BottomBar() {
  const gt = useGT();
  const video = useWorkshop((state) => state.dockOpen);
  const max = useWorkshop((state) => state.bottomMax);
  const set = useWorkshop((state) => state.set);
  const bridge = useDockBridge();
  const { h, room } = useBottomHeight();
  const showing = useShowing();
  const git = showing === "git";
  const open = git || bridge.t3Open;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- writes the panel height onto the column as a CSS variable.
  useEffect(() => {
    document.querySelector<HTMLElement>(".ws-main")?.style.setProperty("--ws-bottom-h", `${h}px`);
  }, [h]);

  const closeT3 = () => {
    const current = useDockBridge.getState();
    if (current.t3Open) current.closePanel();
  };
  /** Opens a tab, or folds the panel away when that tab is already showing. */
  const press = (tab: PanelTab) => {
    const current = useDockBridge.getState();
    const nowShowing = useWorkshop.getState().gitOpen
      ? "git"
      : current.t3Open
        ? current.activeKind
        : null;
    set({ lastTab: tab });
    if (tab === "git") {
      if (nowShowing === "git") {
        set({ gitOpen: false });
        return;
      }
      set({ gitOpen: true });
      closeT3();
      return;
    }
    set({ gitOpen: false });
    // The terminal is a tab here, never T3's own drawer on top of the panel.
    if (current.terminalOpen) current.toggleTerminal();
    if (nowShowing === KIND[tab]) {
      closeT3();
      return;
    }
    if (current.showKind(KIND[tab])) return;
    if (tab === "files") current.addFiles();
    else if (tab === "diff") current.addDiff();
    else if (tab === "browser") current.addBrowser();
    else current.addTerminal();
  };
  const pressStable = useStableCallback(press);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers Ctrl+J with the terminal shortcut while the bar is mounted.
  useEffect(() => {
    setBarTerminalToggle(() => {
      if (!useDockBridge.getState().terminalAvailable) return false;
      pressStable("terminal");
      return true;
    });
    return () => setBarTerminalToggle(null);
  }, [pressStable]);

  const reopen = () => press(useWorkshop.getState().lastTab);
  const closeAll = () => {
    set({ gitOpen: false, bottomMax: false });
    closeT3();
  };

  const drag = (event: React.PointerEvent) => {
    event.preventDefault();
    const startY = event.clientY;
    const startH = h;
    const move = (next: PointerEvent) =>
      set({
        bottomH: Math.min(room, Math.max(MIN, startH + (startY - next.clientY))),
        bottomMax: false,
      });
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.body.classList.remove("ws-resizing");
    };
    document.body.classList.add("ws-resizing");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // One highlight slides between tabs instead of each tab lighting up on its own.
  const tabsRef = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ x: number; w: number } | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the open tab so the highlight can slide to it.
  useLayoutEffect(() => {
    const box = tabsRef.current;
    if (!box) return;
    const place = () => {
      const on = showing ? box.querySelector<HTMLElement>(".ws-bar-tab[data-showing]") : null;
      setMark(on ? { x: on.offsetLeft, w: on.offsetWidth } : null);
    };
    place();
    return observeResize(box, place);
  }, [showing]);

  const tab = (
    key: string,
    label: string,
    Icon: typeof GitBranchIcon,
    on: boolean,
    click: () => void,
    disabled = false,
  ) => (
    <button
      key={key}
      type="button"
      className="ws-bar-tab"
      data-showing={on ? "" : undefined}
      aria-pressed={on}
      disabled={disabled}
      onClick={click}
    >
      <Icon />
      {label}
    </button>
  );

  return (
    <>
      <div
        id="ws-bottom"
        className="ws-bottom"
        data-open={git ? "" : undefined}
        style={{ height: git ? h : 0 }}
      />
      <div className="ws-bar no-drag" data-joined={open ? "" : undefined} style={{ height: BAR }}>
        {open ? (
          <div
            className="ws-grip"
            role="separator"
            aria-orientation="horizontal"
            aria-label={gt`Resize panel`}
            style={{ top: git ? -4 : -h - 4 }}
            onPointerDown={drag}
            onDoubleClick={() => set({ bottomMax: !max })}
          />
        ) : null}
        <div ref={tabsRef} className="ws-bar-tabs">
          <span
            className="ws-bar-mark"
            aria-hidden
            data-on={mark ? "" : undefined}
            style={mark ? { transform: `translateX(${mark.x}px)`, width: mark.w } : undefined}
          />
          {tab("git", gt`Git`, GitBranchIcon, git, () => press("git"))}
          {tab(
            "files",
            gt`Files`,
            FilesIcon,
            showing === "files",
            () => press("files"),
            !bridge.filesAvailable,
          )}
          {tab(
            "diff",
            gt`Changes`,
            GitCompareIcon,
            showing === "diff",
            () => press("diff"),
            !bridge.diffAvailable,
          )}
          {tab(
            "browser",
            gt`Browser`,
            GlobeIcon,
            showing === "browser",
            () => press("browser"),
            !bridge.browserAvailable,
          )}
          {tab(
            "terminal",
            gt`Terminal`,
            TerminalIcon,
            showing === "terminal",
            () => press("terminal"),
            !bridge.terminalAvailable,
          )}
        </div>
        <span className="ws-bar-sep" aria-hidden />
        <button
          type="button"
          className="ws-bar-tab"
          data-on={video ? "" : undefined}
          aria-pressed={video}
          onClick={() => set({ dockOpen: !video })}
        >
          <TvMinimalPlayIcon />
          {gt`Video`}
        </button>
        <span className="flex-1" />
        {open ? (
          <button
            type="button"
            className="ws-bar-icon"
            aria-label={max ? gt`Restore panel size` : gt`Make the panel nearly full height`}
            onClick={() => set({ bottomMax: !max })}
          >
            {max ? <Minimize2Icon /> : <Maximize2Icon />}
          </button>
        ) : null}
        <button
          type="button"
          className="ws-bar-icon ws-bar-fold"
          data-open={open ? "" : undefined}
          aria-label={open ? gt`Collapse panel` : gt`Open the panel`}
          onClick={open ? closeAll : reopen}
        >
          {open ? <ChevronDownIcon /> : <ChevronUpIcon />}
        </button>
      </div>
      <div id="ws-video-bottom" className="ws-video-host" />
    </>
  );
}
