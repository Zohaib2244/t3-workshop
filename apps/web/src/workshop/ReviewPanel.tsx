import { CheckIcon, ClipboardCopyIcon, Columns2Icon, Grid2x2Icon, StarIcon, XIcon } from "lucide-react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import { useAssetUrlState } from "../assets/assetUrls";
import type { ExpandedImageItem } from "../components/chat/ExpandedImagePreview";
import { Button } from "../components/ui/button";

/** How you judged a picture. Stored on this computer, so it survives reloads. */
export type Verdict = "keep" | "star" | "reject";

interface ReviewState {
  verdicts: Record<string, Verdict>;
  set: (key: string, verdict: Verdict | null) => void;
}

export const useReview = create<ReviewState>()(
  persist(
    (set) => ({
      verdicts: {},
      set: (key, verdict) =>
        set((state) => {
          const next = { ...state.verdicts };
          if (verdict === null) delete next[key];
          else next[key] = verdict;
          return { verdicts: next };
        }),
    }),
    { name: "t3-workshop:review:v1" },
  ),
);

/** Same picture, same key, even when its temporary link changes. */
export function imageKey(item: ExpandedImageItem): string {
  const source = item.actionsSource;
  const asset = source?.asset;
  return JSON.stringify(source?.reference ?? (asset ? [asset.environmentId, asset.resource] : item.name));
}

export type ReviewMode = "single" | "grid" | "compare";

/** Keys that rate the picture on screen. */
export function verdictForKey(key: string): Verdict | "clear" | null {
  switch (key) {
    case "k":
    case "1":
      return "keep";
    case "s":
    case "2":
      return "star";
    case "x":
    case "3":
      return "reject";
    case "u":
    case "0":
      return "clear";
    default:
      return null;
  }
}

function useItemSrc(item: ExpandedImageItem): string | null {
  const asset = item.actionsSource?.asset;
  const state = useAssetUrlState(asset?.environmentId ?? null, asset?.resource ?? null);
  if (asset) return state._tag === "Success" ? state.url : null;
  return item.src;
}

const COLORS: Record<Verdict, string> = {
  keep: "#4caf6d",
  star: "#e8a33d",
  reject: "#d9534f",
};

function Badge({ verdict }: { verdict: Verdict | undefined }) {
  if (!verdict) return null;
  return (
    <span
      className="absolute top-1 right-1 grid size-5 place-items-center rounded-full text-white shadow"
      style={{ background: COLORS[verdict] }}
    >
      {verdict === "keep" ? (
        <CheckIcon className="size-3" />
      ) : verdict === "star" ? (
        <StarIcon className="size-3" />
      ) : (
        <XIcon className="size-3" />
      )}
    </span>
  );
}

function Thumb({
  item,
  active,
  verdict,
  onClick,
  large,
}: {
  item: ExpandedImageItem;
  active: boolean;
  verdict: Verdict | undefined;
  onClick: () => void;
  large?: boolean;
}) {
  const src = useItemSrc(item);
  return (
    <button
      type="button"
      onClick={onClick}
      title={item.name}
      className="relative shrink-0 overflow-hidden rounded-md bg-black/60 outline-none"
      style={{
        width: large ? "100%" : 56,
        aspectRatio: large ? "1 / 1" : undefined,
        height: large ? undefined : 56,
        opacity: verdict === "reject" ? 0.45 : 1,
        boxShadow: active ? "0 0 0 2px var(--primary)" : "0 0 0 1px #fff3",
      }}
    >
      {src ? (
        <img src={src} alt={item.name} loading="lazy" className="size-full object-cover" />
      ) : (
        <span className="grid size-full place-items-center text-[10px] text-white/60">…</span>
      )}
      <Badge verdict={verdict} />
    </button>
  );
}

/** Every picture of the set at once, with what you decided on each. Click one to look closer. */
export function ReviewGrid({
  items,
  index,
  onPick,
}: {
  items: ReadonlyArray<ExpandedImageItem>;
  index: number;
  onPick: (index: number) => void;
}) {
  const verdicts = useReview((state) => state.verdicts);
  return (
    <div
      className="grid max-h-[var(--media-height)] w-[min(var(--media-width),64rem)] gap-2 overflow-auto rounded-lg bg-black/70 p-3"
      style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}
    >
      {items.map((item, itemIndex) => (
        <div key={`${itemIndex}:${item.name}`} className="space-y-1">
          <Thumb
            large
            item={item}
            active={itemIndex === index}
            verdict={verdicts[imageKey(item)]}
            onClick={() => onPick(itemIndex)}
          />
          <div className="truncate text-center text-[10px] text-white/70">{item.name}</div>
        </div>
      ))}
    </div>
  );
}

/** The picture you pinned, kept beside the one you are flipping through. */
export function ComparePane({ item }: { item: ExpandedImageItem }) {
  const src = useItemSrc(item);
  return (
    <div className="flex max-h-[var(--media-height)] w-[calc((92vw-96px)/2-8px)] flex-col items-center gap-1">
      <div className="text-[10px] font-bold tracking-wide text-white/70 uppercase">Pinned</div>
      {src ? (
        <img
          src={src}
          alt={item.name}
          className="max-h-[calc(100vh-290px)] max-w-full rounded-lg border border-white/20 object-contain shadow-2xl"
        />
      ) : null}
      <div className="max-w-full truncate text-xs text-white/80">{item.name}</div>
    </div>
  );
}

/** Keep, star or reject; see them all; line two up. The keys do the same, so a set goes quickly. */
export function ReviewBar({
  items,
  index,
  mode,
  setMode,
  pinned,
  setPinned,
  onJump,
  onRated,
}: {
  items: ReadonlyArray<ExpandedImageItem>;
  index: number;
  mode: ReviewMode;
  setMode: (mode: ReviewMode) => void;
  pinned: number | null;
  setPinned: (index: number | null) => void;
  onJump: (index: number) => void;
  onRated: () => void;
}) {
  const verdicts = useReview((state) => state.verdicts);
  const rate = useReview((state) => state.set);
  const item = items[index];
  if (!item || items.length < 1) return null;
  const key = imageKey(item);
  const current = verdicts[key];
  const counts = { keep: 0, star: 0, reject: 0 };
  for (const each of items) {
    const verdict = verdicts[imageKey(each)];
    if (verdict) counts[verdict] += 1;
  }
  const chosen = items.filter((each) => {
    const verdict = verdicts[imageKey(each)];
    return verdict === "keep" || verdict === "star";
  });

  const button = (verdict: Verdict, label: string, hint: string, icon: React.ReactNode) => (
    <Button
      size="xs"
      variant={current === verdict ? "default" : "overlay"}
      aria-pressed={current === verdict}
      title={`${label} (${hint})`}
      onClick={() => {
        rate(key, current === verdict ? null : verdict);
        if (current !== verdict) onRated();
      }}
      style={current === verdict ? { background: COLORS[verdict], borderColor: COLORS[verdict] } : undefined}
    >
      {icon}
      {label}
      <span className="opacity-60">{counts[verdict] || ""}</span>
    </Button>
  );

  return (
    <div className="mt-2 flex w-full max-w-[var(--media-width)] flex-col items-center gap-1.5">
      {items.length > 1 && mode === "single" ? (
        <div className="flex max-w-full gap-1 overflow-x-auto p-1">
          {items.map((each, itemIndex) => (
            <Thumb
              key={`${itemIndex}:${each.name}`}
              item={each}
              active={itemIndex === index}
              verdict={verdicts[imageKey(each)]}
              onClick={() => onJump(itemIndex)}
            />
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-center gap-1">
        {button("keep", "Keep", "K", <CheckIcon />)}
        {button("star", "Favourite", "S", <StarIcon />)}
        {button("reject", "Reject", "X", <XIcon />)}
        {items.length > 1 ? (
          <>
            <span className="mx-1 h-4 w-px bg-white/25" />
            <Button
              size="xs"
              variant={mode === "grid" ? "default" : "overlay"}
              title="See them all (G)"
              onClick={() => setMode(mode === "grid" ? "single" : "grid")}
            >
              <Grid2x2Icon />
              All
            </Button>
            <Button
              size="xs"
              variant={mode === "compare" ? "default" : "overlay"}
              title="Compare with a pinned picture (C pins this one)"
              onClick={() => {
                if (mode === "compare") {
                  setMode("single");
                  setPinned(null);
                } else {
                  setPinned(index);
                  setMode("compare");
                }
              }}
            >
              <Columns2Icon />
              Compare
            </Button>
          </>
        ) : null}
        {chosen.length > 0 ? (
          <Button
            size="xs"
            variant="overlay"
            title="Copy the names of what you kept"
            onClick={() => void navigator.clipboard.writeText(chosen.map((each) => each.name).join("\n"))}
          >
            <ClipboardCopyIcon />
            Copy {chosen.length} kept
          </Button>
        ) : null}
      </div>
      {mode === "compare" && pinned !== null ? (
        <div className="text-[10px] text-white/60">
          Pinned: {items[pinned]?.name}. Use ← → to flip the right side; press C to pin this one instead.
        </div>
      ) : null}
    </div>
  );
}
