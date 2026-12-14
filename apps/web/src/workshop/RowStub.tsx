import { useEnvironments } from "../state/environments";
import { useWorkshop } from "./store";

export const ENV_COLORS = ["#e8972e", "#2fbfa4", "#a87ce0", "#4f95e8", "#e8588a", "#8cb834"];

export function machineCode(label: string): string {
  const words = label.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const code = words.length > 1 ? words[0]![0]! + words[1]![0]! : (words[0] ?? "?").slice(0, 2);
  return code.toUpperCase();
}

/** The stub on a thread ticket: which machine the thread runs on. */
export function RowStub({ environmentId }: { environmentId: string }) {
  const { environments } = useEnvironments();
  const custom = useWorkshop((state) => state.machineCodes[environmentId]);
  const index = environments.findIndex(
    (environment) => environment.environmentId === environmentId,
  );
  const label = environments[index]?.label ?? "";
  return (
    <span
      className="ws-stub"
      title={label}
      style={{ "--ws-env": ENV_COLORS[Math.max(0, index) % ENV_COLORS.length] } as React.CSSProperties}
    >
      {custom || machineCode(label)}
    </span>
  );
}
