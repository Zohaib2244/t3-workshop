import type { ReactNode } from "react";
import type { ServerProviderUsageWindow } from "@t3tools/contracts";

import type { ProviderInstanceEntry } from "../providerInstances";
import { AccountGlyph } from "./AccountGlyph";
import { useAccountFor } from "./accounts";
import { DRIVER_COLORS, limitColor, summarizeWindows, tightestLeft, untilReset } from "./limits";
import { useNow } from "./useHour";

type Windows = ReadonlyArray<ServerProviderUsageWindow> | undefined;

/** A ring around the account's logo: what is left of its five hours. */
export function LimitRing({
  windows,
  color,
  children,
}: {
  windows: Windows;
  color: string | undefined;
  children: ReactNode;
}) {
  const { sessionLeft } = summarizeWindows(windows ?? []);
  if (sessionLeft === null) return <>{children}</>;
  return (
    <span
      className="relative z-30 grid size-8 place-items-center rounded-full"
      style={{
        background: `conic-gradient(${color ?? "var(--primary)"} ${sessionLeft}%, var(--border) 0)`,
      }}
    >
      <span className="grid size-7 place-items-center rounded-full bg-popover">{children}</span>
    </span>
  );
}

/** On each model row: the tighter of the account's two limits. */
export function LimitMeter({ windows, color }: { windows: Windows; color: string | undefined }) {
  const left = tightestLeft(windows ?? []);
  if (left === null) return null;
  return (
    <span
      className="flex items-center gap-1 text-2xs tabular-nums text-muted-foreground"
      title={`${left}% left`}
    >
      <span className="h-1 w-6 overflow-hidden rounded-full bg-border">
        <span
          className="block h-full"
          style={{ width: `${left}%`, background: limitColor(color ?? "var(--primary)", left) }}
        />
      </span>
      <span className={left <= 10 ? "w-7 text-right font-bold text-destructive" : "w-7 text-right"}>
        {left}%
      </span>
    </span>
  );
}

/** Under the list: both limits for the account being looked at. */
export function LimitStrip({ entry }: { entry: ProviderInstanceEntry | undefined }) {
  const now = useNow().getTime();
  const account = useAccountFor(entry?.instanceId);
  const { session, weekly, sessionLeft, weekLeft } = summarizeWindows(
    entry?.snapshot.usageLimits?.windows ?? [],
  );
  if (!entry || (sessionLeft === null && weekLeft === null)) return null;
  const color = account?.color ?? entry.accentColor ?? DRIVER_COLORS[entry.driverKind] ?? "var(--primary)";
  const bars = [
    ["5h", sessionLeft, untilReset(session?.resetsAt, now)],
    ["Week", weekLeft, untilReset(weekly?.resetsAt, now)],
  ] as const;
  return (
    <div className="flex items-center gap-3 border-t border-border px-3 py-2 text-2xs">
      <span className="max-w-16 shrink-0 truncate font-bold" style={{ color }}>
        <AccountGlyph icon={account?.icon} className="mr-1 inline size-3" />
        {account?.name ?? entry.displayName}
      </span>
      {bars.map(([label, left, reset]) =>
        left === null ? null : (
          <span key={label} className="min-w-0 flex-1">
            <span className="flex justify-between gap-1 text-muted-foreground">
              <span className="truncate">
                {label}
                {reset ? ` · ${reset}` : ""}
              </span>
              <b className="text-foreground">{left}%</b>
            </span>
            <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-border">
              <span
                className="block h-full rounded-full"
                style={{ width: `${left}%`, background: limitColor(color, left) }}
              />
            </span>
          </span>
        ),
      )}
    </div>
  );
}
