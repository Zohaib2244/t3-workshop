import type { OwnRoom, RoomFraming } from "./store";

export interface Room {
  id: string;
  name: string;
  /** Set for single paintings; the workshop blends four by the hour. */
  src: string | null;
  /** A night version of the picture, for own wallpapers. */
  night?: string | null;
  framing: RoomFraming;
  /** Painted-in details that move (snow, fire, screen). */
  fx?: "cabin";
}

const base = { dim: 0, blur: 0, tint: true, flip: false };
const art = (name: string) => `/workshop/${name}.jpg`;

export const PHASES = ["morning", "noon", "evening", "night"] as const;
export type Phase = (typeof PHASES)[number];
export const phaseArt = (phase: Phase) => art(phase);

export const BUILT_IN_ROOMS: readonly Room[] = [
  {
    id: "cabin-fire",
    name: "Cabin fire",
    src: "/workshop/cabin-fire.png",
    fx: "cabin",
    framing: {
      ...base,
      // Slightly enlarged, which trims the stray strip down the right edge.
      zoom: 1.03,
      x: 0.62,
      y: 0.55,
      fitHeight: true,
      tint: false,
      mug: [0.479, 0.64],
      lamp: [0.883, 0.745],
      cat: [0.66, 0.815],
    },
  },
  {
    id: "workshop",
    name: "Workshop",
    src: null,
    framing: {
      ...base,
      flip: true,
      zoom: 1,
      x: 0.5,
      y: 0.8,
      mug: [0.685, 0.72],
      lamp: [0.56, 0.66],
      cat: [0.4, 0.493],
    },
  },
  {
    id: "lofi-room",
    name: "Lofi room",
    src: art("lofi-room"),
    framing: {
      ...base,
      zoom: 1.2,
      x: 0.8,
      y: 0.8,
      mug: [0.865, 0.677],
      lamp: [0.158, 0.662],
      cat: [0.226, 0.8],
    },
  },
  {
    id: "night-desk",
    name: "Night desk",
    src: art("night-desk"),
    framing: {
      ...base,
      zoom: 1.1,
      x: 1,
      y: 0.45,
      mug: [0.764, 0.725],
      lamp: [0.294, 0.559],
      cat: [0.355, 0.718],
    },
  },
  {
    id: "maker-loft",
    name: "Maker loft",
    src: art("maker-loft"),
    framing: { ...base, zoom: 1.1, x: 1, y: 0.55, mug: [0.711, 0.736], lamp: [0.52, 0.75] },
  },
  {
    id: "game-corner",
    name: "Game corner",
    src: art("game-corner"),
    framing: {
      ...base,
      zoom: 1.1,
      x: 1,
      y: 0.4,
      mug: [0.67, 0.753],
      lamp: [0.779, 0.225],
      cat: [0.46, 0.636],
    },
  },
  {
    id: "pixel-city",
    name: "Pixel city",
    src: art("pixel-city"),
    framing: {
      ...base,
      zoom: 1.1,
      x: 0.8,
      y: 0.6,
      mug: [0.58, 0.756],
      lamp: [0.29, 0.7],
      cat: [0.877, 0.61],
    },
  },
  {
    id: "block-cabin",
    name: "Block cabin",
    src: art("block-cabin"),
    framing: {
      ...base,
      zoom: 1.1,
      x: 0.7,
      y: 0.6,
      mug: [0.48, 0.636],
      lamp: [0.89, 0.72],
      cat: [0.68, 0.8],
    },
  },
  {
    id: "quiet-wilds",
    name: "Quiet wilds",
    src: art("quiet-wilds"),
    framing: {
      ...base,
      zoom: 1.05,
      x: 0.8,
      y: 0.7,
      mug: [0.55, 0.76],
      lamp: [0.88, 0.68],
      cat: [0.61, 0.72],
    },
  },
  {
    id: "star-nook",
    name: "Star nook",
    src: art("star-nook"),
    framing: {
      ...base,
      zoom: 1.05,
      x: 0.8,
      y: 0.6,
      mug: [0.18, 0.64],
      lamp: [0.064, 0.7],
      cat: [0.62, 0.766],
    },
  },
];

export const ownRoom = (own: OwnRoom): Room => ({
  id: own.id,
  name: own.name,
  src: own.src,
  night: own.night ?? null,
  framing: { ...base, zoom: 1, x: 0.5, y: 0.5 },
});

export function allRooms(own: readonly OwnRoom[]): Room[] {
  return [...BUILT_IN_ROOMS, ...own.map(ownRoom)];
}
