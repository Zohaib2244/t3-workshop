import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Fractions of the painting, so they follow zoom, position and mirroring. */
export type Point = readonly [number, number];

export interface RoomFraming {
  zoom: number;
  x: number;
  y: number;
  flip: boolean;
  dim: number;
  blur: number;
  tint: boolean;
  mug?: Point | undefined;
  lamp?: Point | undefined;
  cat?: Point | undefined;
  /** Fit the painting's height and fill the sides with a soft copy, for tall pictures. */
  fitHeight?: boolean | undefined;
}

export type LightMode = "off" | "auto" | "day" | "night" | "late";
export type PanelStyle = "glass" | "frosted" | "clear" | "solid";
export type SectionTint = "theme" | "icon";
export const EFFECTS = ["rain", "snow", "fireflies", "dust", "embers", "stars", "fog", "rays"] as const;
export type EffectId = (typeof EFFECTS)[number];
export type DockSize = "S" | "M" | "L";

/** What the user decided about one subscription; anything left out falls back to T3's own. */
export interface AccountLook {
  name?: string;
  color?: string;
  icon?: string;
}

export interface OwnRoom {
  id: string;
  name: string;
  src: string;
  /** A night version of the same picture; the two cross-fade through the day. */
  night?: string;
}

interface WorkshopState {
  light: LightMode;
  panels: PanelStyle;
  room: string;
  framing: Record<string, Partial<RoomFraming>>;
  own: OwnRoom[];
  machineCodes: Record<string, string>;
  /** Moving details laid over any wallpaper, per room. */
  effects: Record<string, EffectId[]>;
  fxAmount: number;
  /** 0 off, 1 subtle, 2 strong: the picture drifts with the pointer. */
  parallax: 0 | 1 | 2;
  /** Scrub the clock for the day–night cycle; null follows the real time. */
  hourOverride: number | null;
  sectionTint: SectionTint;
  dockOpen: boolean;
  dockSize: DockSize;
  dockTop: boolean;
  /** Height of the video card, in percent of the window height. */
  dockH: number;
  /** The bottom tab that was open last, so the collapsed bar can bring it back. */
  lastTab: "git" | "files" | "diff" | "browser" | "terminal";
  gitOpen: boolean;
  gitWide: boolean;
  /** "environmentId|folder" of the repository the Git panel shows; null follows the open thread. */
  gitTarget: string | null;
  gitTree: boolean;
  gitMeta: boolean;
  /** Height of the bottom panel in px, and whether it is stretched to nearly the whole column. */
  bottomH: number;
  bottomMax: boolean;
  /** Machines whose threads are shown; empty shows all. */
  machineFilter: string[];
  /** Per account key (see accounts.ts). */
  looks: Record<string, AccountLook>;
  /** Account key → the account it is folded into. */
  merges: Record<string, string>;
  /** "a|b" pairs the user said are different subscriptions. */
  notSame: string[];
  set: (patch: Partial<WorkshopState>) => void;
  frame: (room: string, patch: Partial<RoomFraming>) => void;
}

export const useWorkshop = create<WorkshopState>()(
  persist(
    (set) => ({
      light: "auto",
      panels: "glass",
      room: "cabin-fire",
      framing: {},
      own: [],
      machineCodes: {},
      effects: {},
      fxAmount: 0.6,
      parallax: 1,
      hourOverride: null,
      sectionTint: "theme",
      dockOpen: false,
      dockSize: "M",
      dockTop: true,
      dockH: 32,
      lastTab: "files",
      gitOpen: false,
      gitWide: false,
      gitTarget: null,
      gitTree: true,
      gitMeta: true,
      bottomH: 420,
      bottomMax: false,
      machineFilter: [],
      looks: {},
      merges: {},
      notSame: [],
      set: (patch) => set(patch),
      frame: (room, patch) =>
        set((state) => ({
          framing: { ...state.framing, [room]: { ...state.framing[room], ...patch } },
        })),
    }),
    {
      name: "t3-workshop:v1",
      version: 2,
      // The cabin became the default room; everything else a person set up is kept.
      migrate: (stored, version) => {
        const state = (stored ?? {}) as Record<string, unknown>;
        return (version < 2 ? { ...state, room: "cabin-fire" } : state) as never;
      },
    },
  ),
);
