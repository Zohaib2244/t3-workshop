import type { OwnRoom, RoomFraming } from "./store";

export interface Room {
  id: string;
  name: string;
  src: string;
  framing: RoomFraming;
}

/**
 * A painted scene, saved as `public/workshop/<id>.jpg`, with where its mug, lamp and cat are.
 * `y` keeps those three in view when the window is wide.
 */
function scene(
  id: string,
  name: string,
  y: number,
  spots: Pick<RoomFraming, "mug" | "lamp" | "cat">,
): Room {
  const framing = { dim: 0, flip: false, zoom: 1.05, x: 0.75, y, ...spots };
  return { id, name, src: `/workshop/${id}.jpg`, framing };
}

export const BUILT_IN_ROOMS: readonly Room[] = [
  scene("rainy-forest", "Rainy forest", 0.72, {
    mug: [0.807, 0.526],
    lamp: [0.945, 0.475],
    cat: [0.494, 0.777],
  }),
  scene("blossom-veranda", "Blossom veranda", 0.8, {
    mug: [0.395, 0.772],
    lamp: [0.864, 0.621],
    cat: [0.643, 0.742],
  }),
  scene("seaside-cottage", "Seaside cottage", 0.92, {
    mug: [0.615, 0.853],
    lamp: [0.775, 0.865],
    cat: [0.696, 0.734],
  }),
  scene("snow-lodge", "Snow lodge", 0.8, {
    mug: [0.77, 0.736],
    lamp: [0.86, 0.737],
    cat: [0.69, 0.745],
  }),
  scene("desert-camp", "Desert camp", 0.85, {
    mug: [0.836, 0.8],
    lamp: [0.739, 0.753],
    cat: [0.634, 0.807],
  }),
  scene("lavender-window", "Lavender window", 0.84, {
    mug: [0.308, 0.782],
    lamp: [0.931, 0.671],
    cat: [0.575, 0.76],
  }),
  scene("autumn-dock", "Autumn dock", 0.78, {
    mug: [0.813, 0.701],
    lamp: [0.916, 0.664],
    cat: [0.694, 0.692],
  }),
  scene("bamboo-tea", "Bamboo tea room", 0.62, {
    mug: [0.56, 0.625],
    lamp: [0.77, 0.38],
    cat: [0.738, 0.646],
  }),
  scene("aurora-dome", "Aurora dome", 0.82, {
    mug: [0.818, 0.755],
    lamp: [0.926, 0.727],
    cat: [0.654, 0.744],
  }),
  scene("sunflower-greenhouse", "Sunflower glasshouse", 0.82, {
    mug: [0.814, 0.739],
    lamp: [0.879, 0.749],
    cat: [0.658, 0.739],
  }),
];

export const ownRoom = (own: OwnRoom): Room => ({
  id: own.id,
  name: own.name,
  src: own.src,
  framing: { dim: 0, flip: false, zoom: 1, x: 0.5, y: 0.5 },
});

export function allRooms(own: readonly OwnRoom[]): Room[] {
  return [...BUILT_IN_ROOMS, ...own.map(ownRoom)];
}
