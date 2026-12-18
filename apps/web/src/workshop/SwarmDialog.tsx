import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { threadKey } from "@t3tools/client-runtime/state/entities";
import { formatSubagentDisplayTitle } from "@t3tools/client-runtime/state/subagent-display";
import { promptTitle } from "@t3tools/client-runtime/state/subagentRuntime";
import {
  deriveThreadSubagentsOverview,
  type ThreadSubagentOverviewRow,
} from "@t3tools/client-runtime/state/thread-subagents";
import { threadFamilyRead } from "@t3tools/client-runtime/state/threads";
import {
  AuthOrchestrationOperateScope,
  isOrchestrationV2WorkActive,
  type OrchestrationV2TurnItemStatus,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import {
  ArrowUpRightIcon,
  BotIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleXIcon,
  PauseCircleIcon,
  PlayCircleIcon,
  SquareIcon,
} from "lucide-react";
import { useState } from "react";

import { AgentElapsed } from "../components/chat/AgentElapsed";
import {
  resolvePanelSubagentStopTarget,
  toSubagentElapsedInput,
} from "../components/chat/threadSubagentsPanel.logic";
import { EnvironmentSubagentAvatar } from "../components/chat/V2LifecycleRow";
import { useOpenThreadFamily } from "../components/ThreadRouteView";
import { Dialog, DialogPopup, DialogTitle } from "../components/ui/dialog";
import { Button } from "../components/ui/button";
import { toastManager } from "../components/ui/toast";
import {
  useDescendantSubagentShells,
  useHiddenThreadKeys,
  useQuietThreadProjection,
  useQuietThreadShell,
  useReopenedRemoteTasks,
} from "~/state/entities";
import { useEnvironmentProviders } from "~/state/environments";
import { orchestrationEnvironment } from "~/state/orchestration";
import { useEnvironmentScope } from "~/state/session";
import { threadEnvironment, threadFamilies } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { buildThreadRouteParams } from "~/threadRoutes";

type Tone = "run" | "wait" | "done" | "fail" | "rest";
type Filter = "all" | "live" | "done" | "fail";

function toneOf(status: OrchestrationV2TurnItemStatus): Tone {
  if (status === "running" || status === "pending") return "run";
  if (status === "waiting") return "wait";
  if (status === "completed") return "done";
  if (status === "failed") return "fail";
  return "rest";
}

/** What one card needs, whether it comes from a real agent or from the sample swarm. */
type Item = {
  key: string;
  tone: Tone;
  depth: number;
  title: string;
  sub: string;
  statusLabel: string;
  avatar: React.ReactNode;
  time: React.ReactNode;
  openable: boolean;
  stoppable: boolean;
  onOpen: () => void;
  onStop: () => void;
};

const SAMPLE: Array<[string, Tone, number, string, string, string]> = [
  ["Map the sidebar components", "done", 0, "claude-sonnet-5-5", "2m 14s", ""],
  ["Write the todo store", "done", 0, "claude-sonnet-5-5", "3m 02s", ""],
  ["Build the swarm dialog", "run", 0, "claude-opus-5-5", "4m 41s", "2 below"],
  ["Lay out the tree list", "run", 1, "claude-sonnet-5-5", "1m 08s", ""],
  ["Write the status colours", "wait", 1, "claude-haiku-5-5", "0m 37s", ""],
  ["Run the browser checks", "fail", 0, "claude-sonnet-5-5", "5m 20s", ""],
  ["Draft the release notes", "rest", 0, "claude-haiku-5-5", "0m 00s", ""],
];

const ICONS = {
  run: PlayCircleIcon,
  wait: PauseCircleIcon,
  done: CircleCheckIcon,
  fail: CircleXIcon,
  rest: CircleDashedIcon,
} as const;

/** Every subagent of a chat on one sheet: who is running, who is done, and a way into each one. */
export function SwarmDialog({
  threadRef,
  open,
  onClose,
}: {
  threadRef: ScopedThreadRef;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPopup className="max-w-3xl">
        {open ? <Swarm threadRef={threadRef} onClose={onClose} /> : null}
      </DialogPopup>
    </Dialog>
  );
}

function Swarm({ threadRef, onClose }: { threadRef: ScopedThreadRef; onClose: () => void }) {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const { environmentId, threadId } = threadRef;
  useOpenThreadFamily(threadRef, true);
  const familyState = threadFamilyRead(
    useAtomValue(threadFamilies.familyAtom(environmentId, threadId)),
  );
  const projection = useQuietThreadProjection(threadRef)?.projection ?? null;
  const shell = useQuietThreadShell(threadRef);
  const descendants = useDescendantSubagentShells(threadRef);
  const hidden = useHiddenThreadKeys();
  const reopened = useReopenedRemoteTasks(threadRef);
  const providers = useEnvironmentProviders().get(environmentId);
  const interruptTurn = useAtomCommand(threadEnvironment.interruptTurn);
  const stopWorkflow = useAtomCommand(orchestrationEnvironment.stopWorkflow);
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const canOperateWorkflow = useAtomValue(
    orchestrationEnvironment.stopWorkflow.permissionAtom(environmentId),
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [stopping, setStopping] = useState<string | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const [sample, setSample] = useState(false);

  const overview = deriveThreadSubagentsOverview({
    currentThreadId: threadId,
    projection,
    shells: descendants,
    reopenedRemoteTaskIds: reopened,
    isThreadHidden: (id) => hidden.has(threadKey({ environmentId, threadId: id })),
    resolve: m,
  });

  const titleOf = (row: ThreadSubagentOverviewRow) =>
    formatSubagentDisplayTitle(
      row.workflowGroup?.workflow.workflowName?.trim() ||
        row.childShell?.title?.trim() ||
        row.subagent?.title?.trim() ||
        (row.subagent && row.subagent.prompt.trim() ? promptTitle(row.subagent.prompt) : null) ||
        gt`Subagent`,
    );
  const open = (row: ThreadSubagentOverviewRow) => {
    if (!row.childThreadId || row.childThreadId === threadId) return;
    onClose();
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(environmentId, row.childThreadId)),
    });
  };
  const stop = async (row: ThreadSubagentOverviewRow) => {
    const target = resolvePanelSubagentStopTarget({
      subagent: row.rawSubagent ?? row.subagent,
      childThreadId: row.childThreadId,
      childThread: row.childShell,
      active: row.active,
      canOperate,
      canOperateWorkflow,
    });
    if (!target || stopping) return;
    setStopping(row.key);
    const result =
      target.kind === "workflow"
        ? await stopWorkflow({ environmentId, input: target.input })
        : await interruptTurn({ environmentId, input: target.input });
    setStopping(null);
    if (result._tag === "Failure")
      toastManager.add({ type: "error", title: gt`Could not stop it` });
  };
  const canStop = (row: ThreadSubagentOverviewRow) =>
    row.active &&
    resolvePanelSubagentStopTarget({
      subagent: row.rawSubagent ?? row.subagent,
      childThreadId: row.childThreadId,
      childThread: row.childShell,
      active: row.active,
      canOperate,
      canOperateWorkflow,
    }) !== null;

  const realItems: Item[] = overview.rows.map((row) => {
    const model = row.subagent?.model ?? row.childShell?.modelSelection?.model ?? null;
    const instanceId =
      row.childShell?.modelSelection?.instanceId ?? row.subagent?.providerInstanceId;
    const driver = providers?.find((entry) => entry.instanceId === instanceId)?.driver;
    return {
      key: row.key,
      tone: toneOf(row.status),
      depth: row.depth,
      title: titleOf(row),
      sub: [model, row.childCount > 0 ? gt`${{ n: row.childCount }} below` : null]
        .filter(Boolean)
        .join(" · "),
      statusLabel: isOrchestrationV2WorkActive(row.status) ? gt`working` : row.status,
      avatar: instanceId ? (
        <EnvironmentSubagentAvatar
          environmentId={environmentId}
          providerInstanceId={instanceId}
          driver={driver}
          remote={row.subagent?.remoteChild}
        />
      ) : (
        <BotIcon className="size-5" />
      ),
      time: <AgentElapsed agent={toSubagentElapsedInput(row)} compact />,
      openable: Boolean(row.childThreadId),
      stoppable: canStop(row),
      onOpen: () => open(row),
      onStop: () => void stop(row),
    };
  });
  const sampleItems: Item[] = SAMPLE.map(([title, tone, depth, model, time, below], at) => ({
    key: `sample-${at}`,
    tone,
    depth,
    title,
    sub: [model, below].filter(Boolean).join(" · "),
    statusLabel: {
      run: "working",
      wait: "waiting",
      done: "completed",
      fail: "failed",
      rest: "idle",
    }[tone],
    avatar: <BotIcon className="size-5" />,
    time,
    openable: false,
    stoppable: tone === "run",
    onOpen: () => {},
    onStop: () => {},
  }));
  const items = sample ? sampleItems : realItems;
  const tones = items.map((item) => item.tone);
  const count = (tone: Tone) => tones.filter((value) => value === tone).length;
  const shown = items.filter((item) => {
    if (filter === "live") return item.tone === "run" || item.tone === "wait";
    if (filter === "done") return item.tone === "done";
    if (filter === "fail") return item.tone === "fail";
    return true;
  });

  const chips: Array<[Filter, string, number]> = [
    ["all", gt`All`, items.length],
    ["live", gt`Working`, count("run") + count("wait")],
    ["done", gt`Done`, count("done")],
    ["fail", gt`Failed`, count("fail")],
  ];

  return (
    <div className="flex min-h-0 flex-col gap-3 p-4">
      <DialogTitle>{gt`Swarm`}</DialogTitle>
      <div className="ws-swarm-top">
        <div className="ws-swarm-hub">
          <BotIcon />
          <span>{shell?.title ?? gt`This chat`}</span>
        </div>
        <div className="ws-swarm-cells" role="list" aria-label={gt`Every agent at a glance`}>
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              role="listitem"
              className="ws-swarm-cell"
              data-tone={item.tone}
              data-lit={lit === item.key ? "" : undefined}
              aria-label={item.title}
              onMouseEnter={() => setLit(item.key)}
              onMouseLeave={() => setLit(null)}
              onClick={() => {
                setFilter("all");
                setLit(item.key);
                document
                  .querySelector(`[data-swarm-row="${CSS.escape(item.key)}"]`)
                  ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
              }}
            />
          ))}
        </div>
      </div>
      <div className="ws-swarm-filters">
        {chips.map(([key, label, total]) => (
          <button
            key={key}
            type="button"
            data-on={filter === key ? "" : undefined}
            onClick={() => setFilter(key)}
          >
            {label} <b>{total}</b>
          </button>
        ))}
      </div>
      <ul className="ws-swarm-tree">
        {items.length === 0 ? (
          <li className="ws-swarm-empty">
            <BotIcon />
            {familyState === "pending" ? <T>Loading...</T> : <T>No subagents in this chat yet.</T>}
            {familyState === "pending" ? null : (
              <Button size="xs" variant="outline" onClick={() => setSample(true)}>
                <T>Show a sample swarm</T>
              </Button>
            )}
          </li>
        ) : null}
        {shown.map((item) => {
          const Icon = ICONS[item.tone];
          return (
            <li
              key={item.key}
              data-swarm-row={item.key}
              data-tone={item.tone}
              data-lit={lit === item.key ? "" : undefined}
              className="ws-swarm-node"
              style={{ "--d": Math.min(item.depth, 3) } as React.CSSProperties}
              onMouseEnter={() => setLit(item.key)}
              onMouseLeave={() => setLit(null)}
            >
              <button
                type="button"
                className="ws-swarm-card"
                disabled={!item.openable}
                onClick={item.onOpen}
              >
                {item.avatar}
                <span className="ws-swarm-text">
                  <b>{item.title}</b>
                  <small>{item.sub}</small>
                </span>
                <span className="ws-swarm-time">{item.time}</span>
                <span className="ws-swarm-state">
                  <Icon />
                  {item.statusLabel}
                </span>
                {item.openable ? <ArrowUpRightIcon className="ws-swarm-go" /> : null}
              </button>
              {item.stoppable ? (
                <button
                  type="button"
                  className="ws-swarm-stop"
                  disabled={stopping !== null}
                  aria-label={gt`Stop this agent`}
                  onClick={item.onStop}
                >
                  <SquareIcon />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
