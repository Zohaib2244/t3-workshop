import { useAtomValue } from "@effect/atom-react";
import {
  collectLimitAccounts,
  remainingPercent,
  type LimitAccount,
} from "@t3tools/shared/usageLimits";
import type { ServerProviderUsageWindow } from "@t3tools/contracts";

import { environmentPresentations } from "../state/presentation";

export const DRIVER_COLORS: Record<string, string> = { codex: "#25cfeb", claudeAgent: "#ed9700" };

export function summarizeWindows(windows: ReadonlyArray<ServerProviderUsageWindow>) {
  const general = windows.filter((window) => !window.modelIds?.length);
  const session = general.find((window) => window.kind === "session");
  const weekly = general.find((window) => window.kind === "weekly");
  return {
    session,
    weekly,
    sessionLeft: session ? remainingPercent(session) : null,
    weekLeft: weekly ? remainingPercent(weekly) : null,
  };
}

/** The tightest of the general limits, or null when none are reported. */
export function tightestLeft(windows: ReadonlyArray<ServerProviderUsageWindow>): number | null {
  const { sessionLeft, weekLeft } = summarizeWindows(windows);
  const known = [sessionLeft, weekLeft].filter((value): value is number => value !== null);
  return known.length === 0 ? null : Math.min(...known);
}

export function limitColor(color: string, left: number | null): string {
  return left !== null && left <= 10 ? "#ff5a4a" : color;
}

/** "3h 22m", "2d 4h" — how long until a window resets. */
export function untilReset(resetsAt: string | undefined, now: number): string | null {
  if (!resetsAt) return null;
  const ms = Date.parse(resetsAt) - now;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return days > 0 ? `${days}d ${hours}h` : `${hours}h ${minutes % 60}m`;
}

export function accountName(account: LimitAccount): string {
  return (
    account.displayName ?? (account.driver === "claudeAgent" ? "Claude" : String(account.driver))
  );
}

export function useLimitAccounts(): ReadonlyArray<LimitAccount> {
  return collectLimitAccounts(
    useAtomValue(environmentPresentations.presentationsWithProvidersAtom),
  );
}
