import { useEffect } from "react";
import { create } from "zustand";

/** What the bottom bar can ask of the chat view, which owns T3's own panel and terminal. */
export interface DockBridge {
  t3Open: boolean;
  terminalOpen: boolean;
  filesAvailable: boolean;
  diffAvailable: boolean;
  browserAvailable: boolean;
  terminalAvailable: boolean;
  toggleTerminal: () => void;
  closePanel: () => void;
  addFiles: () => void;
  addDiff: () => void;
  addBrowser: () => void;
  addTerminal: () => void;
  /** The kind of the surface showing in T3's panel (files, diff, preview, terminal), if open. */
  activeKind: string | null;
  /** Shows a surface of this kind that is already open, returning false when there is none. */
  showKind: (kind: string) => boolean;
}

const none = () => undefined;

export const EMPTY_BRIDGE: DockBridge = {
  t3Open: false,
  terminalOpen: false,
  filesAvailable: false,
  diffAvailable: false,
  browserAvailable: false,
  terminalAvailable: false,
  toggleTerminal: none,
  closePanel: none,
  addFiles: none,
  addDiff: none,
  addBrowser: none,
  addTerminal: none,
  activeKind: null,
  showKind: () => false,
};

/**
 * Set by the bottom bar while it is mounted: Ctrl+J goes to its Terminal tab instead of T3's own
 * terminal drawer, so there is only ever one terminal surface.
 */
let barTerminalToggle: (() => boolean) | null = null;
export function setBarTerminalToggle(toggle: (() => boolean) | null) {
  barTerminalToggle = toggle;
}
/** Returns true when the bottom bar took the terminal shortcut. */
export function toggleBarTerminal(): boolean {
  return barTerminalToggle?.() ?? false;
}

export const useDockBridge = create<DockBridge>(() => EMPTY_BRIDGE);

/** Rendered inside the chat view; copies what the bottom bar needs into the store. */
export function DockBridgeSync(props: Omit<DockBridge, never>) {
  const {
    t3Open,
    terminalOpen,
    filesAvailable,
    diffAvailable,
    browserAvailable,
    terminalAvailable,
  } = props;
  const { toggleTerminal, closePanel, addFiles, addDiff, addBrowser, addTerminal } = props;
  const { activeKind, showKind } = props;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- copies the chat view's panel handles into the store the bar reads.
  useEffect(() => {
    useDockBridge.setState({
      t3Open,
      terminalOpen,
      filesAvailable,
      diffAvailable,
      browserAvailable,
      terminalAvailable,
      toggleTerminal,
      closePanel,
      addFiles,
      addDiff,
      addBrowser,
      addTerminal,
      activeKind,
      showKind,
    });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears those handles when the chat view unmounts.
  useEffect(() => () => useDockBridge.setState(EMPTY_BRIDGE), []);
  return null;
}
