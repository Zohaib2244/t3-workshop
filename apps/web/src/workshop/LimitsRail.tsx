import { useState } from "react";

import { AccountGlyph } from "./AccountGlyph";
import { AccountsPanel } from "./AccountsPanel";
import { suggestMerges, useAccounts } from "./accounts";
import { limitColor, summarizeWindows, untilReset } from "./limits";
import { useWorkshop } from "./store";
import { useNow } from "./useHour";

const LEDS = 18;

/** Every account's room, always on screen. */
export function LimitsRail() {
  const accounts = useAccounts();
  const notSame = useWorkshop((state) => state.notSame);
  const [managing, setManaging] = useState(false);
  const now = useNow().getTime();
  if (accounts.length === 0) return null;
  const duplicates = suggestMerges(accounts, notSame).length;
  return (
    <div className="ws-limits">
      <div className="ws-limits-bar">
        <span>LIMITS</span>
        <button
          type="button"
          data-hot={duplicates > 0 ? "" : undefined}
          onClick={() => setManaging(true)}
          title="Rename, recolour and merge your subscriptions"
        >
          {duplicates > 0 ? `${duplicates} duplicate${duplicates > 1 ? "s" : ""} · ` : ""}
          Accounts
        </button>
      </div>
      <AccountsPanel open={managing} onClose={() => setManaging(false)} />
      {accounts.map((account) => {
        const { session, sessionLeft, weekLeft } = summarizeWindows(account.shown.limits.windows);
        const color = account.color;
        const shown = sessionLeft ?? weekLeft ?? 0;
        const lit = Math.ceil((shown / 100) * LEDS);
        const reset = untilReset(session?.resetsAt, now);
        return (
          <div
            key={account.key}
            className="ws-limit"
            style={{ "--c": color } as React.CSSProperties}
          >
            <div className="ws-limit-head">
              <span>
                <AccountGlyph icon={account.icon} className="ws-limit-glyph size-3" />
                {account.name}
              </span>
              <small>
                {sessionLeft === null ? "" : `${sessionLeft}%`}
                {weekLeft === null ? "" : ` · wk ${weekLeft}%`}
                {reset ? ` · ↻${reset}` : ""}
              </small>
            </div>
            <div className="ws-leds">
              {Array.from({ length: LEDS }, (_, index) => (
                <i key={index} data-on={index < lit ? "" : undefined} />
              ))}
            </div>
            {weekLeft === null ? null : (
              <div
                className="ws-week"
                style={{ "--c": limitColor(color, weekLeft) } as React.CSSProperties}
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
