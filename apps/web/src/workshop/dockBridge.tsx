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
};

export const useDockBridge = create<DockBridge>(() => EMPTY_BRIDGE);

/** Rendered inside the chat view; copies what the bottom bar needs into the store. */
export function DockBridgeSync(props: Omit<DockBridge, never>) {
  const { t3Open, terminalOpen, filesAvailable, diffAvailable, browserAvailable, terminalAvailable } = props;
  const { toggleTerminal, closePanel, addFiles, addDiff, addBrowser, addTerminal } = props;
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
    });
  });
  useEffect(() => () => useDockBridge.setState(EMPTY_BRIDGE), []);
  return null;
}
