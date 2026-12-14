import { useState, type ReactNode } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useGT } from "gt-react";

import { Button } from "../components/ui/button";
import { setTheme } from "../hooks/useTheme";
import { useCustomThemes } from "../hooks/useCustomThemes";
import { useEnvironments } from "../state/environments";
import { allRooms } from "./rooms";
import { DEFAULT_ROOM, EFFECTS, useWorkshop, type EffectId, type RoomFraming } from "./store";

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

function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-semibold text-foreground text-sm">{title}</h3>
        {aside ? <span className="truncate text-muted-foreground">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** One choice out of a few, all visible at once. */
function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: ReadonlyArray<readonly [T, string]>;
  onPick: (value: T) => void;
}) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label={props.label}>
      {props.options.map(([value, label]) => (
        <Button
          key={value}
          size="xs"
          className="flex-1"
          role="radio"
          aria-checked={props.value === value}
          variant={props.value === value ? "default" : "outline"}
          onClick={() => props.onPick(value)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}

function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
      {props.label}
      <input
        type="range"
        className="accent-primary"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(event) => props.onChange(Number(event.target.value))}
      />
    </label>
  );
}

type Tab = "wallpaper" | "effects" | "style" | "video" | "machines";

export function Look({ onRepaint }: { onRepaint: (request: string) => void }) {
  const gt = useGT();
  const state = useWorkshop();
  const themes = useCustomThemes();
  const { environments } = useEnvironments();
  const [tab, setTab] = useState<Tab>("wallpaper");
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
  const effectNames: Record<EffectId, string> = {
    rain: gt`Rain`,
    snow: gt`Snow`,
    fireflies: gt`Fireflies`,
    dust: gt`Dust`,
    embers: gt`Embers`,
    stars: gt`Stars`,
    fog: gt`Fog`,
    rays: gt`Sun rays`,
  };

  const tabs: ReadonlyArray<readonly [Tab, string]> = [
    ["wallpaper", gt`Wallpaper`],
    ["effects", gt`Effects`],
    ["style", gt`Style`],
    ["video", gt`Video`],
    ...(environments.length > 1 ? [["machines", gt`Machines`] as const] : []),
  ];

  return (
    <div className="ws-look flex flex-col gap-3 text-xs">
      <div className="ws-look-tabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            data-on={tab === id ? "" : undefined}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-4">
        {tab === "wallpaper" ? (
          <>
            <div className="flex justify-end text-muted-foreground">{room.name}</div>
            <div className="grid grid-cols-5 gap-1.5">
              {rooms.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  aria-label={candidate.name}
                  aria-pressed={candidate.id === room.id}
                  onClick={() => state.set({ room: candidate.id })}
                  className={`aspect-[3/4] cursor-pointer overflow-hidden rounded-md border-2 transition-colors ${candidate.id === room.id ? "border-primary" : "border-transparent hover:border-border"}`}
                >
                  <img
                    src={candidate.src}
                    alt=""
                    className="size-full object-cover object-[50%_70%]"
                  />
                </button>
              ))}
            </div>
            <div className="flex gap-1">
              <label className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border border-border px-2">
                <PlusIcon className="size-3" />
                {gt`Add your own picture`}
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
              {own ? (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    state.set({
                      own: state.own.filter((candidate) => candidate.id !== room.id),
                      room: DEFAULT_ROOM,
                    })
                  }
                >
                  <Trash2Icon /> {gt`Remove`}
                </Button>
              ) : null}
            </div>
            <Slider
              label={gt`Brightness`}
              min={0.3}
              max={1}
              step={0.05}
              value={1 - framing.dim}
              onChange={(value) => state.frame(room.id, { dim: 1 - value })}
            />
            <Button
              size="xs"
              className="self-start"
              aria-pressed={framing.flip}
              variant={framing.flip ? "default" : "outline"}
              onClick={() => state.frame(room.id, { flip: !framing.flip })}
            >
              {gt`Mirror the wallpaper`}
            </Button>
            <Section title={gt`New wallpaper from words`}>
              <form
                className="flex flex-col gap-1.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (ask.trim())
                    onRepaint(
                      `Make me a new desktop wallpaper: ${ask.trim()}. Use the avn-image-gen skill. Portrait 9:16, calm, lots of quiet space for UI. Save it to ~/Pictures/AI Images/workshop/rooms/ and show it to me.`,
                    );
                }}
              >
                <textarea
                  value={ask}
                  onChange={(event) => setAsk(event.target.value)}
                  rows={2}
                  aria-label={gt`Describe the wallpaper`}
                  placeholder={gt`A rainy attic window with a sleeping cat…`}
                  className="min-w-0 resize-none rounded-md border border-border bg-transparent px-2 py-1.5 outline-none focus:border-primary"
                />
                <Button size="xs" type="submit" className="self-end" disabled={!ask.trim()}>
                  {gt`Start a thread to make it`}
                </Button>
              </form>
            </Section>
          </>
        ) : null}
        {tab === "effects" ? (
          <>
            <Section title={gt`On this wallpaper`}>
              <div className="grid grid-cols-4 gap-1">
                {EFFECTS.map((id) => (
                  <Button
                    key={id}
                    size="xs"
                    aria-pressed={active.includes(id)}
                    variant={active.includes(id) ? "default" : "outline"}
                    onClick={() => toggleEffect(id)}
                  >
                    {effectNames[id]}
                  </Button>
                ))}
              </div>
              {active.length > 0 ? (
                <Slider
                  label={gt`Strength`}
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={state.fxAmount}
                  onChange={(fxAmount) => state.set({ fxAmount })}
                />
              ) : null}
            </Section>
            <Section title={gt`Movement with the mouse`}>
              <Choice
                label={gt`Movement with the mouse`}
                value={String(state.parallax) as "0" | "1" | "2"}
                options={[
                  ["0", gt`Off`],
                  ["1", gt`A little`],
                  ["2", gt`A lot`],
                ]}
                onPick={(value) => state.set({ parallax: Number(value) as 0 | 1 | 2 })}
              />
            </Section>
          </>
        ) : null}
        {tab === "style" ? (
          <>
            <Section title={gt`Panels`}>
              <Choice
                label={gt`Panels`}
                value={state.panels}
                options={[
                  ["clear", gt`See-through`],
                  ["glass", gt`Soft`],
                  ["solid", gt`Solid`],
                ]}
                onPick={(panels) => state.set({ panels })}
              />
            </Section>
            <Section title={gt`Project section colour`}>
              <Choice
                label={gt`Project section colour`}
                value={state.sectionTint}
                options={[
                  ["theme", gt`Match the theme`],
                  ["icon", gt`Match the project icon`],
                ]}
                onPick={(sectionTint) => state.set({ sectionTint })}
              />
            </Section>

            {palettes.length > 1 ? (
              <Section title={gt`Colours`}>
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
              </Section>
            ) : null}
          </>
        ) : null}
        {tab === "video" ? (
          <>
            <Section title={gt`Video card`}>
              <Choice
                label={gt`Video card position`}
                value={state.dockTop ? "top" : "bottom"}
                options={[
                  ["top", gt`Above the chat`],
                  ["bottom", gt`At the bottom`],
                ]}
                onPick={(value) => state.set({ dockTop: value === "top" })}
              />
              <Slider
                label={gt`Height`}
                min={18}
                max={60}
                step={1}
                value={state.dockH}
                onChange={(dockH) => state.set({ dockH })}
              />
            </Section>
          </>
        ) : null}
        {tab === "machines" ? (
          <>
            <Section title={gt`Machine codes on threads`}>
              {environments.map((environment) => (
                <label key={environment.environmentId} className="flex items-center gap-2">
                  <span className="flex-1 truncate">{environment.label}</span>
                  <input
                    maxLength={3}
                    value={state.machineCodes[environment.environmentId] ?? ""}
                    placeholder={gt`auto`}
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
            </Section>
          </>
        ) : null}
      </div>
    </div>
  );
}
