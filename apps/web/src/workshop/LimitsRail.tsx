import { useState } from "react";

import { AccountGlyph } from "./AccountGlyph";
import { AccountsPanel } from "./AccountsPanel";
import { suggestMerges, useAccounts } from "./accounts";
import { summarizeWindows, untilReset } from "./limits";
import { useWorkshop } from "./store";
import { useNow } from "./useHour";

/** Green while there is plenty, amber getting low, red nearly out. */
function health(left: number): string {
  if (left <= 15) return "#ff5a4a";
  if (left <= 40) return "#ffb23d";
  return "#5fd37a";
}

function Meter({ label, left }: { label: string; left: number | null }) {
  const color = left === null ? "#8d8272" : health(left);
  return (
    <div className="ws-meter" style={{ "--m": color } as React.CSSProperties}>
      <div className="ws-meter-top">
        <span>{label}</span>
        <b>{left === null ? "—" : `${left}%`}</b>
      </div>
      <div className="ws-meter-bar">
        <i style={{ width: `${left ?? 0}%` }} />
      </div>
    </div>
  );
}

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
        return (
          <div
            key={account.key}
            className="ws-limit"
            style={{ "--c": account.color } as React.CSSProperties}
          >
            <div className="ws-limit-head">
              <span>
                <AccountGlyph icon={account.icon} className="ws-limit-glyph size-3.5" />
                {account.name}
              </span>
              {reset ? <small>resets in {reset}</small> : null}
            </div>
            <div className="ws-meters">
              <Meter label="5 hr" left={sessionLeft} />
              <Meter label="Week" left={weekLeft} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
