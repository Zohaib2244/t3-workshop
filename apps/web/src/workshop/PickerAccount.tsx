import type { CSSProperties } from "react";

import { AccountGlyph } from "./AccountGlyph";
import { useAccountFor } from "./accounts";

/** In the model button: whose subscription this is, by the user's own name, icon and colour. */
export function PickerAccount({
  instanceId,
  fallbackName,
}: {
  instanceId: string;
  fallbackName: string;
}) {
  const account = useAccountFor(instanceId);
  return (
    <span
      className="ws-pick-account"
      style={{ "--ws-account": account?.color } as CSSProperties}
    >
      <AccountGlyph icon={account?.icon} className="size-3" />
      {account?.name ?? fallbackName}
    </span>
  );
}

/** On a provider in the picker rail: a small mark of the subscription's own icon and colour. */
export function PickerCorner({ instanceId }: { instanceId: string }) {
  const account = useAccountFor(instanceId);
  if (!account) return null;
  return (
    <span className="ws-pick-corner" style={{ "--ws-account": account.color } as CSSProperties}>
      <AccountGlyph icon={account.icon} className="size-2.5" />
    </span>
  );
}
