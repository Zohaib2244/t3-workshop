import { T, useGT, Var } from "gt-react";
import { RefreshCwIcon } from "lucide-react";
import { useState } from "react";

import { useEnvironments } from "~/state/environments";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";

import { AccountGlyph } from "./AccountGlyph";
import { AccountsPanel } from "./AccountsPanel";
import { suggestMerges, useAccounts } from "./accounts";
import { limitColor, summarizeWindows, untilReset } from "./limits";
import { useWorkshop } from "./store";
import { useNow } from "./useHour";

function Num({ label, left, color }: { label: string; left: number | null; color: string }) {
  return (
    <span style={{ "--m": left === null ? "#8d8272" : color } as React.CSSProperties}>
      {label}
      <b>{left === null ? "-" : `${left}%`}</b>
    </span>
  );
}

const LEDS = 18;

/** Every account's room, always on screen. */
export function LimitsRail() {
  const gt = useGT();
  const accounts = useAccounts();
  const notSame = useWorkshop((state) => state.notSame);
  const [managing, setManaging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { environments } = useEnvironments();
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  /** Asks every connected server to read its limits again now, not on its own schedule. */
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    await Promise.all(
      environments
        .filter((environment) => environment.connection.phase === "connected")
        .map((environment) =>
          refreshProviders({
            environmentId: environment.environmentId,
            input: { limitsOnly: true, fresh: true },
          }),
        ),
    );
    setRefreshing(false);
  };
  const now = useNow().getTime();
  if (accounts.length === 0) return null;
  const duplicates = suggestMerges(accounts, notSame).length;
  return (
    <div className="ws-limits">
      <div className="ws-limits-bar">
        <span className="ws-limits-title">
          <T>LIMITS</T>
          <button
            type="button"
            className="ws-limits-refresh"
            data-busy={refreshing ? "" : undefined}
            disabled={refreshing}
            onClick={() => void refresh()}
            aria-label={gt`Refresh limits`}
          >
            <RefreshCwIcon />
          </button>
        </span>
        <button
          type="button"
          data-hot={duplicates > 0 ? "" : undefined}
          onClick={() => setManaging(true)}
          aria-label={gt`Rename, recolour and merge your subscriptions`}
        >
          {duplicates > 0
            ? `${duplicates > 1 ? gt`${{ count: duplicates }} duplicates` : gt`1 duplicate`} · `
            : ""}
          <T>Accounts</T>
        </button>
      </div>
      <AccountsPanel open={managing} onClose={() => setManaging(false)} />
      {accounts.map((account) => {
        const { session, sessionLeft, weekLeft } = summarizeWindows(account.shown.limits.windows);
        const reset = untilReset(session?.resetsAt, now);
        const shown = sessionLeft ?? weekLeft;
        const lit = Math.ceil(((shown ?? 0) / 100) * LEDS);
        return (
          <div
            key={account.key}
            className="ws-limit"
            style={{ "--c": limitColor(account.color, shown) } as React.CSSProperties}
          >
            <div className="ws-limit-head">
              <span>
                <AccountGlyph icon={account.icon} className="ws-limit-glyph size-3" />
                {account.name}
              </span>
              {reset ? (
                <small data-short={reset.replace(" ", "")}>
                  <T>
                    resets in <Var>{reset}</Var>
                  </T>
                </small>
              ) : null}
            </div>
            <div className="ws-leds">
              {Array.from({ length: LEDS }, (_, index) => (
                <i key={index} data-on={index < lit ? "" : undefined} />
              ))}
            </div>
            {shown === null ? (
              <div className="ws-limit-none">
                <T>No limit data yet</T>
              </div>
            ) : (
              <div className="ws-nums">
                <Num label={gt`5 hr`} left={sessionLeft} color={account.color} />
                <Num label={gt`Week`} left={weekLeft} color={account.color} />
              </div>
            )}
            {weekLeft === null ? null : (
              <div
                className="ws-week"
                style={{ "--c": limitColor(account.color, weekLeft) } as React.CSSProperties}
              >
                <i style={{ width: `${weekLeft}%` }} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
