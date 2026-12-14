import { useEffect, useState } from "react";
import {
  ChevronDownIcon,
  FilesIcon,
  GitBranchIcon,
  GlobeIcon,
  GitCompareIcon,
  Maximize2Icon,
  Minimize2Icon,
  TerminalIcon,
  TvMinimalPlayIcon,
} from "lucide-react";

import { useDockBridge } from "./dockBridge";
import { useWorkshop } from "./store";

const BAR = 38;
const MIN = 150;

/** The height the bottom panel has right now, kept inside what the column can spare. */
function useBottomHeight() {
  const stored = useWorkshop((state) => state.bottomH);
  const max = useWorkshop((state) => state.bottomMax);
  const [mainH, setMainH] = useState(900);
  useEffect(() => {
    const main = document.querySelector<HTMLElement>(".ws-main");
    if (!main) return;
    const read = () => setMainH(main.clientHeight);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(main);
    return () => observer.disconnect();
  }, []);
  const room = Math.max(MIN, mainH - BAR - 150);
  const h = max ? room : Math.min(Math.max(stored, MIN), room);
  return { h, room };
}

/**
 * The strip along the bottom of the window, like VS Code's panel bar. Its tabs open Git, files,
 * changes, a browser, the terminal or the video slot upward, so nothing ever needs a column on
 * the right edge.
 */
export function BottomBar() {
  const git = useWorkshop((state) => state.gitOpen);
  const video = useWorkshop((state) => state.dockOpen);
  const max = useWorkshop((state) => state.bottomMax);
  const set = useWorkshop((state) => state.set);
  const bridge = useDockBridge();
  const { h, room } = useBottomHeight();
  const mine = git || video;
  const open = mine || bridge.t3Open;

  useEffect(() => {
    document.querySelector<HTMLElement>(".ws-main")?.style.setProperty("--ws-bottom-h", `${h}px`);
  }, [h]);

  const closeT3 = () => {
    if (bridge.t3Open) bridge.closePanel();
  };
  const openMine = (key: "gitOpen" | "dockOpen") => {
    const was = key === "gitOpen" ? git : video;
    set({ gitOpen: false, dockOpen: false, [key]: !was });
    if (!was) closeT3();
  };
  const openT3 = (action: () => void) => {
    set({ gitOpen: false, dockOpen: false });
    action();
  };
  const closeAll = () => {
    set({ gitOpen: false, dockOpen: false, bottomMax: false });
    closeT3();
  };

  const drag = (event: React.PointerEvent) => {
    event.preventDefault();
    const startY = event.clientY;
    const startH = h;
    const move = (next: PointerEvent) =>
      set({ bottomH: Math.min(room, Math.max(MIN, startH + (startY - next.clientY))), bottomMax: false });
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.classList.remove("ws-resizing");
    };
    document.body.classList.add("ws-resizing");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const tab = (
    label: string,
    Icon: typeof GitBranchIcon,
    on: boolean,
    click: () => void,
    disabled = false,
  ) => (
    <button
      key={label}
      type="button"
      className="ws-bar-tab"
      data-on={on ? "" : undefined}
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
        data-open={mine ? "" : undefined}
        style={{ height: mine ? h : 0 }}
      />
      <div className="ws-bar no-drag" style={{ height: BAR }}>
        {open ? (
          <div
            className="ws-grip"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize panel"
            style={{ top: mine ? -4 : -h - 4 }}
            onPointerDown={drag}
          />
        ) : null}
        {tab("Git", GitBranchIcon, git, () => openMine("gitOpen"))}
        {tab("Files", FilesIcon, false, () => openT3(bridge.addFiles), !bridge.filesAvailable)}
        {tab("Changes", GitCompareIcon, false, () => openT3(bridge.addDiff), !bridge.diffAvailable)}
        {tab("Browser", GlobeIcon, false, () => openT3(bridge.addBrowser), !bridge.browserAvailable)}
        {tab("Terminal", TerminalIcon, bridge.terminalOpen, bridge.toggleTerminal, !bridge.terminalAvailable)}
        {tab("Video", TvMinimalPlayIcon, video, () => openMine("dockOpen"))}
        <span className="flex-1" />
        {open ? (
          <>
            <button
              type="button"
              className="ws-bar-icon"
              aria-label={max ? "Restore panel size" : "Make the panel nearly full height"}
              onClick={() => set({ bottomMax: !max })}
            >
              {max ? <Minimize2Icon /> : <Maximize2Icon />}
            </button>
            <button type="button" className="ws-bar-icon" aria-label="Collapse panel" onClick={closeAll}>
              <ChevronDownIcon />
            </button>
          </>
        ) : null}
      </div>
    </>
  );
}

