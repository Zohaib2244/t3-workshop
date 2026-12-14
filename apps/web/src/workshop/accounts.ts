import { useEffect } from "react";
import { create } from "zustand";
import { remainingPercent, type LimitAccount } from "@t3tools/shared/usageLimits";

import { DRIVER_COLORS, accountName, summarizeWindows, useLimitAccounts } from "./limits";
import { useWorkshop, type AccountLook } from "./store";

export const ACCOUNT_COLORS = [
  "#ed9700",
  "#25cfeb",
  "#e8588a",
  "#a87ce0",
  "#2fbfa4",
  "#8cb834",
  "#4f95e8",
  "#e8d05a",
];

/** One subscription as the user sees it: possibly several of T3's accounts folded together. */
export interface ResolvedAccount {
  key: string;
  members: ReadonlyArray<LimitAccount>;
  /** The member whose numbers are shown: the one checked most recently. */
  shown: LimitAccount;
  driver: LimitAccount["driver"];
  autoName: string;
  name: string;
  color: string;
  icon: string | undefined;
  look: AccountLook;
}

export interface Suggestion {
  a: ResolvedAccount;
  b: ResolvedAccount;
  why: string;
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function primaryOf(key: string, merges: Record<string, string>, known: Set<string>): string {
  let current = key;
  for (let hop = 0; hop < 8; hop++) {
    const next = merges[current];
    if (!next || !known.has(next) || next === current) break;
    current = next;
  }
  return current;
}

export function resolveAccounts(
  raw: ReadonlyArray<LimitAccount>,
  looks: Record<string, AccountLook>,
  merges: Record<string, string>,
): ResolvedAccount[] {
  const known = new Set(raw.map((account) => account.key));
  const groups = new Map<string, LimitAccount[]>();
  for (const account of raw) {
    const primary = primaryOf(account.key, merges, known);
    groups.set(primary, [...(groups.get(primary) ?? []), account]);
  }
  return [...groups].map(([key, members]) => {
    const shown = members.reduce((best, next) =>
      Date.parse(next.limits.checkedAt) > Date.parse(best.limits.checkedAt) ? next : best,
    );
    const first = members.find((member) => member.key === key) ?? members[0]!;
    const look = looks[key] ?? {};
    const autoName = accountName(first);
    return {
      key,
      members,
      shown,
      driver: first.driver,
      autoName,
      name: look.name?.trim() || autoName,
      color: look.color || first.accentColor || DRIVER_COLORS[first.driver] || "#c9bba3",
      icon: look.icon,
      look,
    };
  });
}

const near = (a: string | undefined, b: string | undefined) =>
  a !== undefined && b !== undefined && Math.abs(Date.parse(a) - Date.parse(b)) < 120_000;

/**
 * The same subscription often shows up twice (two machines, two logins that were never matched
 * by e-mail). Same service, same weekly reset moment, same amount used: that is one subscription.
 */
export function suggestMerges(
  accounts: ReadonlyArray<ResolvedAccount>,
  notSame: ReadonlyArray<string>,
): Suggestion[] {
  const out: Suggestion[] = [];
  for (let i = 0; i < accounts.length; i++) {
    for (let j = i + 1; j < accounts.length; j++) {
      const a = accounts[i]!;
      const b = accounts[j]!;
      if (a.driver !== b.driver || notSame.includes(pairKey(a.key, b.key))) continue;
      const emailA = a.shown.email?.toLowerCase();
      const emailB = b.shown.email?.toLowerCase();
      if (emailA && emailA === emailB) {
        out.push({ a, b, why: `same e-mail (${emailA})` });
        continue;
      }
      const wa = summarizeWindows(a.shown.limits.windows);
      const wb = summarizeWindows(b.shown.limits.windows);
      if (!wa.weekly || !wb.weekly) continue;
      const sameReset = near(wa.weekly.resetsAt, wb.weekly.resetsAt);
      const sameUsed =
        Math.abs(remainingPercent(wa.weekly) - remainingPercent(wb.weekly)) <= 1;
      if (sameReset && sameUsed) {
        out.push({ a, b, why: "same weekly reset time and same amount used" });
      }
    }
  }
  return out;
}

interface Index {
  accounts: ResolvedAccount[];
  /** Provider instance id → its subscription. */
  byInstance: Record<string, ResolvedAccount>;
}

export const useAccountIndex = create<Index>(() => ({ accounts: [], byInstance: {} }));

/** Folds T3's account list through the user's names and merges; mount once. */
export function AccountSync() {
  const raw = useLimitAccounts();
  const looks = useWorkshop((state) => state.looks);
  const merges = useWorkshop((state) => state.merges);
  useEffect(() => {
    const accounts = resolveAccounts(raw, looks, merges);
    const byInstance: Record<string, ResolvedAccount> = {};
    for (const account of accounts) {
      for (const member of account.members) {
        const at = member.key.indexOf(":");
        if (at >= 0) byInstance[member.key.slice(at + 1)] = account;
      }
    }
    useAccountIndex.setState({ accounts, byInstance });
  }, [raw, looks, merges]);
  return null;
}

export function useAccounts(): ResolvedAccount[] {
  return useAccountIndex((state) => state.accounts);
}

/** The user's name, colour and icon for a provider instance, when it is one of their subscriptions. */
export function useAccountFor(instanceId: string | undefined): ResolvedAccount | undefined {
  return useAccountIndex((state) => (instanceId ? state.byInstance[instanceId] : undefined));
}
