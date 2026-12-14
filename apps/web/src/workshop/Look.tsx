import { useState } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";

import { Button } from "../components/ui/button";
import { setTheme } from "../hooks/useTheme";
import { useCustomThemes } from "../hooks/useCustomThemes";
import { useEnvironments } from "../state/environments";
import { allRooms, phaseArt } from "./rooms";
import {
  useWorkshop,
  type LightMode,
  type PanelStyle,
  type Point,
  type RoomFraming,
} from "./store";

const LIGHTS: ReadonlyArray<readonly [LightMode, string]> = [
  ["auto", "Auto"],
  ["day", "Day"],
  ["night", "Night"],
  ["late", "Late"],
  ["off", "Manual"],
];
const PANELS: ReadonlyArray<readonly [PanelStyle, string]> = [
  ["glass", "Glass"],
  ["clear", "Clear"],
  ["solid", "Solid"],
];
const SLIDERS = [
  ["zoom", "Zoom", 1, 2, 0.01],
  ["x", "Left right", 0, 1, 0.01],
  ["y", "Up down", 0, 1, 0.01],
  ["dim", "Dim", 0, 0.7, 0.01],
  ["blur", "Blur", 0, 8, 0.5],
] as const;

function Segment<T extends string>(props: {
  value: T;
  options: ReadonlyArray<readonly [T, string]>;
  onPick: (value: T) => void;
}) {
  return (
    <div className="flex gap-1">
      {props.options.map(([value, label]) => (
        <Button
          key={value}
          size="xs"
          className="flex-1"
          variant={props.value === value ? "default" : "outline"}
          onClick={() => props.onPick(value)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}

/** Shrinks a picked picture so it fits in local storage. */
async function readPicture(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

/** Lets the next click on the painting say where the steam or the lamp is. */
function placeSpot(spot: "mug" | "lamp", save: (point: Point) => void, flip: boolean) {
  const veil = document.createElement("div");
  veil.style.cssText =
    "position:fixed;inset:0;z-index:2147483647;cursor:crosshair;background:#0001";
  veil.title = `Click where the ${spot === "mug" ? "steam" : "lamp glow"} goes`;
  veil.addEventListener(
    "click",
    (event) => {
      const box = document.querySelector(".ws-scene")?.getBoundingClientRect();
      veil.remove();
      if (!box) return;
      const x = (event.clientX - box.left) / box.width;
      save([flip ? 1 - x : x, (event.clientY - box.top) / box.height]);
    },
    { once: true },
  );
  document.body.append(veil);
}

export function Look({
  onRepaint,
  onHide,
}: {
  onRepaint: (request: string) => void;
  onHide: () => void;
}) {
  const state = useWorkshop();
  const themes = useCustomThemes();
  const { environments } = useEnvironments();
  const [ask, setAsk] = useState("");
  const rooms = allRooms(state.own);
  const room = rooms.find((candidate) => candidate.id === state.room) ?? rooms[0]!;
  const framing: RoomFraming = { ...room.framing, ...state.framing[room.id] };
  const own = state.own.some((candidate) => candidate.id === room.id);
  const palettes = themes.filter((theme) => /nutmeg|slate/i.test(theme.id));

  return (
    <div className="flex max-h-[70vh] flex-col gap-2.5 overflow-y-auto p-1 text-xs">
      <b className="text-muted-foreground">LIGHT</b>
      <Segment value={state.light} options={LIGHTS} onPick={(light) => state.set({ light })} />
      <b className="text-muted-foreground">PANELS</b>
      <Segment value={state.panels} options={PANELS} onPick={(panels) => state.set({ panels })} />
      {palettes.length > 1 ? (
        <>
          <b className="text-muted-foreground">COLOURS</b>
          <div className="flex gap-1">
            {palettes.map((theme) => (
              <Button
                key={theme.id}
                size="xs"
                className="flex-1"
                variant="outline"
                onClick={() => setTheme(theme.id)}
              >
                {theme.label}
              </Button>
            ))}
          </div>
        </>
      ) : null}
      <b className="text-muted-foreground">ROOM</b>
      <div className="grid grid-cols-5 gap-1.5">
        {rooms.map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            title={candidate.name}
            onClick={() => state.set({ room: candidate.id })}
            className={`aspect-[3/4] cursor-pointer overflow-hidden rounded-md border-2 ${candidate.id === room.id ? "border-primary" : "border-border"}`}
          >
            <img
              src={candidate.src ?? phaseArt("noon")}
              alt={candidate.name}
              className="size-full object-cover object-[50%_70%]"
            />
          </button>
        ))}
        <label
          className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed border-border"
          title="Your own picture"
        >
          <PlusIcon className="size-4" />
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              void readPicture(file).then((src) => {
                const id = `own-${Date.now()}`;
                state.set({ own: [...state.own, { id, name: file.name, src }], room: id });
              });
            }}
          />
        </label>
      </div>
      {SLIDERS.map(([key, label, min, max, step]) => (
        <label key={key} className="grid grid-cols-[4.5rem_1fr] items-center gap-2">
          {label}
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={framing[key]}
            onChange={(event) => state.frame(room.id, { [key]: Number(event.target.value) })}
          />
        </label>
      ))}
      <div className="flex flex-wrap gap-1">
        <Button
          size="xs"
          variant={framing.flip ? "default" : "outline"}
          onClick={() => state.frame(room.id, { flip: !framing.flip })}
        >
          Mirror
        </Button>
        {room.src === null ? null : (
          <Button
            size="xs"
            variant={framing.tint ? "default" : "outline"}
            onClick={() => state.frame(room.id, { tint: !framing.tint })}
          >
            Tint by time
          </Button>
        )}
        {(["mug", "lamp"] as const).map((spot) => (
          <Button
            key={spot}
            size="xs"
            variant="outline"
            onClick={() => {
              onHide();
              placeSpot(spot, (point) => state.frame(room.id, { [spot]: point }), framing.flip);
            }}
          >
            {spot === "mug" ? "Set steam spot" : "Set lamp spot"}
          </Button>
        ))}
        <Button
          size="xs"
          variant="outline"
          onClick={() => state.set({ framing: { ...state.framing, [room.id]: {} } })}
        >
          Reset
        </Button>
        {own ? (
          <Button
            size="xs"
            variant="outline"
            onClick={() =>
              state.set({
                own: state.own.filter((candidate) => candidate.id !== room.id),
                room: "workshop",
              })
            }
          >
            <Trash2Icon /> Remove
          </Button>
        ) : null}
      </div>
      <form
        className="flex gap-1"
        onSubmit={(event) => {
          event.preventDefault();
          if (ask.trim())
            onRepaint(
              `Repaint my "${room.name}" desktop background: ${ask.trim()}. Portrait 9:16, calm, lots of empty space. Save it to ~/Pictures/AI Images/workshop/rooms/ and show it to me.`,
            );
        }}
      >
        <input
          value={ask}
          onChange={(event) => setAsk(event.target.value)}
          placeholder="Change it with words…"
          className="min-w-0 flex-1 rounded-md border border-border bg-transparent px-2 py-1 outline-none"
        />
        <Button size="xs" type="submit">
          Ask
        </Button>
      </form>
      {environments.length > 1 ? (
        <>
          <b className="text-muted-foreground">MACHINE CODES ON THREADS</b>
          {environments.map((environment) => (
            <label key={environment.environmentId} className="flex items-center gap-2">
              <span className="flex-1 truncate">{environment.label}</span>
              <input
                maxLength={3}
                value={state.machineCodes[environment.environmentId] ?? ""}
                placeholder="auto"
                onChange={(event) =>
                  state.set({
                    machineCodes: {
                      ...state.machineCodes,
                      [environment.environmentId]: event.target.value.toUpperCase(),
                    },
                  })
                }
                className="w-14 rounded-md border border-border bg-transparent px-2 py-0.5 uppercase outline-none"
              />
            </label>
          ))}
        </>
      ) : null}
    </div>
  );
}
