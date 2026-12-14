import { useState } from "react";
import { MoonIcon, PlusIcon, Trash2Icon } from "lucide-react";

import { Button } from "../components/ui/button";
import { setTheme } from "../hooks/useTheme";
import { useCustomThemes } from "../hooks/useCustomThemes";
import { useEnvironments } from "../state/environments";
import { allRooms, phaseArt } from "./rooms";
import {
  useWorkshop,
  type LightMode,
  type PanelStyle,
  EFFECTS,
  type EffectId,
  type RoomFraming,
} from "./store";

const LIGHTS: ReadonlyArray<readonly [LightMode, string]> = [
  ["auto", "Auto"],
  ["day", "Day"],
  ["night", "Night"],
  ["late", "Late"],
  ["off", "Manual"],
];
const PANELS: ReadonlyArray<readonly [PanelStyle, string, string]> = [
  ["glass", "Glass", "See-through with a soft blur"],
  ["frosted", "Frosted", "Heavy blur, nearly opaque"],
  ["clear", "Clear", "Barely there, the picture shows"],
  ["solid", "Solid", "No see-through at all"],
];
const TABS = ["Wallpaper", "Effects", "Time", "Style", "Video", "Machines"] as const;
type Tab = (typeof TABS)[number];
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


const EFFECT_LABEL: Record<EffectId, string> = {
  rain: "Rain",
  snow: "Snow",
  fireflies: "Fireflies",
  dust: "Dust in the light",
  embers: "Embers",
  stars: "Twinkling stars",
  fog: "Drifting fog",
  rays: "Light rays",
};

const hourLabel = (hour: number) =>
  `${String(Math.floor(hour)).padStart(2, "0")}:${String(Math.round((hour % 1) * 60) % 60).padStart(2, "0")}`;

function Heading({ children }: { children: string }) {
  return <b className="text-[10px] tracking-wider text-muted-foreground">{children}</b>;
}

export function Look({ onRepaint }: { onRepaint: (request: string) => void; onHide: () => void }) {
  const state = useWorkshop();
  const themes = useCustomThemes();
  const { environments } = useEnvironments();
  const [tab, setTab] = useState<Tab>("Wallpaper");
  const [ask, setAsk] = useState("");
  const rooms = allRooms(state.own);
  const room = rooms.find((candidate) => candidate.id === state.room) ?? rooms[0]!;
  const framing: RoomFraming = { ...room.framing, ...state.framing[room.id] };
  const own = state.own.find((candidate) => candidate.id === room.id);
  const palettes = themes.filter((theme) => /nutmeg|slate/i.test(theme.id));
  const active = state.effects[room.id] ?? [];
  const toggleEffect = (id: EffectId) =>
    state.set({
      effects: {
        ...state.effects,
        [room.id]: active.includes(id) ? active.filter((each) => each !== id) : [...active, id],
      },
    });
  const nowHour = new Date().getHours() + new Date().getMinutes() / 60;

  return (
    <div className="flex max-h-[72vh] flex-col gap-3 text-xs">
      <div className="ws-look-tabs" role="tablist">
        {TABS.filter((name) => name !== "Machines" || environments.length > 1).map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            data-on={tab === name ? "" : undefined}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-0.5">
        {tab === "Wallpaper" ? (
          <>
            <div className="grid grid-cols-5 gap-1.5">
              {rooms.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  aria-label={candidate.name}
                  onClick={() => state.set({ room: candidate.id })}
                  className={`aspect-[3/4] cursor-pointer overflow-hidden rounded-md border-2 transition-colors ${candidate.id === room.id ? "border-primary" : "border-border"}`}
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
                aria-label="Add your own picture"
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
            <div className="flex flex-wrap items-center gap-1">
              <Button
                size="xs"
                variant={framing.flip ? "default" : "outline"}
                onClick={() => state.frame(room.id, { flip: !framing.flip })}
              >
                Mirror
              </Button>
              {own ? (
                <>
                  <label className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border border-border px-2">
                    <MoonIcon className="size-3" />
                    {own.night ? "Replace night version" : "Add night version"}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        void readPicture(file).then((night) =>
                          state.set({
                            own: state.own.map((candidate) =>
                              candidate.id === own.id ? { ...candidate, night } : candidate,
                            ),
                          }),
                        );
                      }}
                    />
                  </label>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      state.set({
                        own: state.own.filter((candidate) => candidate.id !== room.id),
                        room: "cabin-fire",
                      })
                    }
                  >
                    <Trash2Icon /> Remove
                  </Button>
                </>
              ) : null}
            </div>
            <Heading>CREATE ONE WITH WORDS</Heading>
            <form
              className="flex flex-col gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                if (ask.trim())
                  onRepaint(
                    `Make me a new desktop wallpaper: ${ask.trim()}. Use the avn-image-gen skill. Portrait 9:16, calm, lots of quiet space for UI. Also make a matching night version of the same scene. Save both to ~/Pictures/AI Images/workshop/rooms/ and show them to me.`,
                  );
              }}
            >
              <textarea
                value={ask}
                onChange={(event) => setAsk(event.target.value)}
                rows={2}
                placeholder="A rainy attic window with a sleeping cat…"
                className="min-w-0 resize-none rounded-md border border-border bg-transparent px-2 py-1.5 outline-none focus:border-primary"
              />
              <Button size="xs" type="submit" className="self-end">
                Start a thread to make it
              </Button>
              <span className="text-muted-foreground">
                An agent paints it and saves the pictures; add them here with the + tile.
              </span>
            </form>
          </>
        ) : null}

        {tab === "Effects" ? (
          <>
            <Heading>MOVING DETAILS ON THIS WALLPAPER</Heading>
            <div className="flex flex-wrap gap-1.5">
              {EFFECTS.map((id) => (
                <Button
                  key={id}
                  size="xs"
                  variant={active.includes(id) ? "default" : "outline"}
                  onClick={() => toggleEffect(id)}
                >
                  {EFFECT_LABEL[id]}
                </Button>
              ))}
            </div>
            <label className="grid grid-cols-[4.5rem_1fr] items-center gap-2">
              Amount
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={state.fxAmount}
                onChange={(event) => state.set({ fxAmount: Number(event.target.value) })}
              />
            </label>
            <Heading>PARALLAX</Heading>
            <Segment
              value={String(state.parallax) as "0" | "1" | "2"}
              options={[
                ["0", "Off"],
                ["1", "Subtle"],
                ["2", "Strong"],
              ]}
              onPick={(value) => state.set({ parallax: Number(value) as 0 | 1 | 2 })}
            />
            <span className="text-muted-foreground">
              The picture drifts against your pointer, and the effects drift further for depth.
            </span>
          </>
        ) : null}

        {tab === "Time" ? (
          <>
            <Heading>LIGHT</Heading>
            <Segment
              value={state.light}
              options={LIGHTS}
              onPick={(light) => state.set({ light, hourOverride: null })}
            />
            {room.src !== null ? (
              <Button
                size="xs"
                variant={framing.tint ? "default" : "outline"}
                className="self-start"
                onClick={() => state.frame(room.id, { tint: !framing.tint })}
              >
                Day–night cycle: {framing.tint ? "on" : "off"}
              </Button>
            ) : null}
            <span className="text-muted-foreground">
              {room.night
                ? "Fades between the day and night pictures through the day."
                : room.src === null
                  ? "This room has four paintings that fade through the day."
                  : "Tints this wallpaper warm at dawn and dusk and cool at night. Add a night version in Wallpaper for a true cross-fade."}
            </span>
            <Heading>SCRUB THE DAY</Heading>
            <label className="grid grid-cols-[3rem_1fr_auto] items-center gap-2">
              {hourLabel(state.hourOverride ?? nowHour)}
              <input
                type="range"
                min={0}
                max={24}
                step={0.25}
                value={state.hourOverride ?? nowHour}
                onChange={(event) => state.set({ hourOverride: Number(event.target.value) })}
              />
              <Button
                size="xs"
                variant="outline"
                disabled={state.hourOverride === null}
                onClick={() => state.set({ hourOverride: null })}
              >
                Live
              </Button>
            </label>
          </>
        ) : null}

        {tab === "Style" ? (
          <>
            <Heading>PANELS</Heading>
            <div className="grid grid-cols-2 gap-1.5">
              {PANELS.map(([value, label, hint]) => (
                <button
                  key={value}
                  type="button"
                  data-on={state.panels === value ? "" : undefined}
                  className="ws-preset"
                  onClick={() => state.set({ panels: value })}
                >
                  <span className="ws-preset-swatch" data-style={value} />
                  <b>{label}</b>
                  <small>{hint}</small>
                </button>
              ))}
            </div>
            <Heading>PROJECT SECTIONS</Heading>
            <Segment
              value={state.sectionTint}
              options={[
                ["theme", "Theme colour"],
                ["icon", "Project icon colour"],
              ]}
              onPick={(sectionTint) => state.set({ sectionTint })}
            />
            {palettes.length > 1 ? (
              <>
                <Heading>COLOURS</Heading>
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
          </>
        ) : null}

        {tab === "Video" ? (
          <>
            <Heading>VIDEO CARD</Heading>
            <label className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2">
              Height
              <input
                type="range"
                min={18}
                max={60}
                step={1}
                value={state.dockH}
                onChange={(event) => state.set({ dockH: Number(event.target.value) })}
              />
              <span className="text-right text-muted-foreground">{state.dockH}%</span>
            </label>
            <Heading>POSITION</Heading>
            <Segment
              value={state.dockTop ? "top" : "bottom"}
              options={[
                ["top", "Above the chat"],
                ["bottom", "Very bottom"],
              ]}
              onPick={(value) => state.set({ dockTop: value === "top" })}
            />
            <Button
              size="xs"
              variant={state.dockOpen ? "default" : "outline"}
              className="self-start"
              onClick={() => state.set({ dockOpen: !state.dockOpen })}
            >
              {state.dockOpen ? "Video card is open" : "Open the video card"}
            </Button>
            <span className="text-muted-foreground">
              The height is a share of the window, so it follows portrait and landscape.
            </span>
          </>
        ) : null}

        {tab === "Machines" ? (
          <>
            <Heading>MACHINE CODES ON THREADS</Heading>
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
    </div>
  );
}
