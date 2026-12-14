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
import { useAccountFor } from "./accounts";
import { DRIVER_COLORS } from "./limits";
import { useWorkshop } from "./store";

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
  const custom = useWorkshop((state) => state.machineCodes[environmentId]);
  const index = Math.max(
    0,
    environments.findIndex((environment) => environment.environmentId === environmentId),
  );
  const label = environments[index]?.label ?? "";
  const Machine = ENV_ICONS[index % ENV_ICONS.length]!;
  const tint = account?.color ?? entry?.accentColor ?? DRIVER_COLORS[entry?.driverKind ?? ""] ?? "#c9bba3";
  return (
    <span
      className="ws-stub"
      title={`${label}${custom ? ` (${custom})` : ""}`}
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
        </span>
      ) : null}
      <span className="ws-stub-mach">
        <Machine className="ws-stub-env" />
      </span>
    </span>
  );
}
