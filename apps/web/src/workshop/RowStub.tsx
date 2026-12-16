import {
  CloudIcon,
  CpuIcon,
  HardDriveIcon,
  LaptopIcon,
  MonitorIcon,
  ServerIcon,
  type LucideIcon,
} from "lucide-react";

import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { useEnvironments } from "../state/environments";
import { AccountGlyph } from "./AccountGlyph";
import { useAccountFor, useAccounts } from "./accounts";
import { DRIVER_COLORS } from "./limits";

export const ENV_COLORS = ["#e8972e", "#2fbfa4", "#a87ce0", "#4f95e8", "#e8588a", "#8cb834"];
/** Each machine keeps its own icon, in the order the app lists them. */
export const ENV_ICONS: LucideIcon[] = [
  LaptopIcon,
  ServerIcon,
  MonitorIcon,
  CpuIcon,
  HardDriveIcon,
  CloudIcon,
];

export function machineCode(label: string): string {
  const words = label.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const code = words.length > 1 ? words[0]![0]! + words[1]![0]! : (words[0] ?? "?").slice(0, 2);
  return code.toUpperCase();
}

interface StubEntry {
  instanceId: string;
  driverKind: Parameters<typeof ProviderInstanceIcon>[0]["driverKind"];
  displayName: string;
  accentColor?: string | undefined;
}

/** The letter that tells two of a provider's accounts apart: "Claude Finz" is F. */
export function accountInitial(name: string): string {
  return (name.trim().split(/\s+/).at(-1)?.[0] ?? "?").toUpperCase();
}

/**
 * The cut-off end of a thread ticket, tinted in the account's colour: the provider on top,
 * the machine's icon under it.
 */
export function RowStub({
  environmentId,
  entry,
}: {
  environmentId: string;
  entry: StubEntry | null;
}) {
  const { environments } = useEnvironments();
  const account = useAccountFor(entry?.instanceId);
  const accounts = useAccounts();
  const index = Math.max(
    0,
    environments.findIndex((environment) => environment.environmentId === environmentId),
  );
  const Machine = ENV_ICONS[index % ENV_ICONS.length]!;
  const tint =
    account?.color ?? entry?.accentColor ?? DRIVER_COLORS[entry?.driverKind ?? ""] ?? "#c9bba3";
  const name = account?.name ?? entry?.displayName ?? "";
  // A dot on the logo names the account, but only where there is something to tell apart.
  const marked =
    account !== undefined &&
    (account.icon !== undefined ||
      accounts.filter((other) => other.driver === account.driver).length > 1);
  return (
    <span
      className="ws-stub"
      style={
        {
          "--ws-tint": tint,
          "--ws-env": ENV_COLORS[index % ENV_COLORS.length],
        } as React.CSSProperties
      }
    >
      {entry ? (
        <span className="ws-stub-prov">
          <ProviderInstanceIcon
            driverKind={entry.driverKind}
            displayName={entry.displayName}
            className="size-[18px]"
            iconClassName="size-[18px]"
          />
          {marked ? (
            <span aria-hidden className="ws-stub-acct">
              {account.icon ? <AccountGlyph icon={account.icon} /> : accountInitial(name)}
            </span>
          ) : null}
          <span className="sr-only">{name}</span>
        </span>
      ) : null}
      <span className="ws-stub-mach">
        <Machine className="ws-stub-env" />
      </span>
    </span>
  );
}
