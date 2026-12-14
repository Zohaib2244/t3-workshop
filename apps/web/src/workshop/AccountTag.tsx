import type { CSSProperties } from "react";

import { AccountGlyph } from "./AccountGlyph";
import { useAccountFor } from "./accounts";

/** The subscription's name on a thread ticket, in the user's own name, icon and colour. */
export function AccountTag({
  instanceId,
  name,
  color,
}: {
  instanceId: string;
  name: string;
  color: string | undefined;
}) {
  const account = useAccountFor(instanceId);
  return (
    <span
      className="ws-account"
      style={{ "--ws-account": account?.color ?? color } as CSSProperties}
    >
      <AccountGlyph icon={account?.icon} className="mr-0.5 inline size-3" />
      {account?.name ?? name}
    </span>
  );
}
