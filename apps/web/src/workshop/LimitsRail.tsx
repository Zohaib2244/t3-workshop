import { useState } from "react";

import { AccountGlyph } from "./AccountGlyph";
import { AccountsPanel } from "./AccountsPanel";
import { suggestMerges, useAccounts } from "./accounts";
import { limitColor, summarizeWindows, untilReset } from "./limits";
import { useWorkshop } from "./store";
import { useNow } from "./useHour";

/** Green while there is plenty, amber getting low, red nearly out. */
function health(left: number): string {
  if (left <= 15) return "#ff5a4a";
  if (left <= 40) return "#ffb23d";
  return "#5fd37a";
}

function Num({ label, left }: { label: string; left: number | null }) {
  return (
    <span style={{ "--m": left === null ? "#8d8272" : health(left) } as React.CSSProperties}>
      {label}
      <b>{left === null ? "—" : `${left}%`}</b>
    </span>
  );
}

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
                <small data-short={reset.replace(" ", "")}>resets in {reset}</small>
              ) : null}
            </div>
            <div className="ws-leds">
              {Array.from({ length: LEDS }, (_, index) => (
                <i key={index} data-on={index < lit ? "" : undefined} />
              ))}
            </div>
            {shown === null ? (
              <div className="ws-limit-none">No limit data yet</div>
            ) : (
              <div className="ws-nums">
                <Num label="5 hr" left={sessionLeft} />
                <Num label="Week" left={weekLeft} />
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
