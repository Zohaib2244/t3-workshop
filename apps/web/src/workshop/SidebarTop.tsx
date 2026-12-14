import { FolderIcon, MonitorIcon } from "lucide-react";

import { useEnvironments } from "../state/environments";
import { ENV_COLORS, machineCode } from "./RowStub";
import { useWorkshop } from "./store";

/** Under the clock: one chip per machine. Tap chips to show only their threads. */
export function SidebarTop() {
  const { environments } = useEnvironments();
  const filter = useWorkshop((state) => state.machineFilter);
  const codes = useWorkshop((state) => state.machineCodes);
  const set = useWorkshop((state) => state.set);
  const here = environments[0]?.environmentId;
  const toggle = (id: string) =>
    set({
      machineFilter: filter.includes(id) ? filter.filter((each) => each !== id) : [...filter, id],
    });
  const hidden = filter.length === 0 ? [] : environments.filter((env) => !filter.includes(env.environmentId));
  return (
    <div className="ws-chips">
      <button
        type="button"
        title="All machines"
        data-on={filter.length === 0 ? "" : undefined}
        onClick={() => set({ machineFilter: [] })}
      >
        <FolderIcon />
      </button>
      {here ? (
        <button
          type="button"
          title="Only this machine"
          data-on={filter.length === 1 && filter[0] === here ? "" : undefined}
          onClick={() => set({ machineFilter: [here] })}
        >
          <MonitorIcon />
        </button>
      ) : null}
      {environments.map((env, index) => (
        <button
          key={env.environmentId}
          type="button"
          title={env.label}
          data-on={filter.includes(env.environmentId) ? "" : undefined}
          onClick={() => toggle(env.environmentId)}
        >
          <i style={{ background: ENV_COLORS[index % ENV_COLORS.length] }} />
          {codes[env.environmentId] || machineCode(env.label)}
        </button>
      ))}
      {hidden.length > 0 ? (
        <style>
          {hidden
            .map((env) => `.ws-row[data-ws-env="${CSS.escape(env.environmentId)}"]{display:none!important}`)
            .join("\n")}
        </style>
      ) : null}
    </div>
  );
}
