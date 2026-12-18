import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  CheckIcon,
  CircleAlertIcon,
  CloudDownloadIcon,
  GitBranchIcon,
  EllipsisIcon,
  RefreshCwIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { EnvironmentId } from "@t3tools/contracts";

import { ProjectFavicon } from "../../components/ProjectFavicon";
import { Button } from "../../components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../../components/ui/popover";
import { useThreadRouteRef } from "../../hooks/useThreadRouteTarget";
import { useProjects, useThreadShell, useThreadShells } from "../../state/entities";
import { useEnvironments } from "../../state/environments";
import { observeResize } from "~/lib/observeResize";
import { useWorkshop } from "../store";
import { AskHost, useAsk } from "./Ask";
import { ChangesView } from "./ChangesView";
import { CommitDetail } from "./CommitDetail";
import { DiffView } from "./DiffView";
import { git } from "./gitData";
import { GraphView } from "./GraphView";
import { RefsView } from "./RefsView";
import { useGitRepo, type GitRepo, type GitTarget } from "./useGitRepo";
import { T, useGT } from "gt-react";

interface Target extends GitTarget {
  readonly key: string;
  readonly label: string;
  readonly sub: string;
  readonly project: ReturnType<typeof useProjects>[number];
}

const keyOf = (environmentId: string, cwd: string) => `${environmentId}|${cwd}`;
const baseName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

function useTargets(): { targets: Target[]; current: Target | null; follow: boolean } {
  const ref = useThreadRouteRef();
  const thread = useThreadShell(ref);
  const projects = useProjects();
  const shells = useThreadShells();
  const { environments } = useEnvironments();
  const pinned = useWorkshop((state) => state.gitTarget);

  return (() => {
    const machine = new Map(environments.map((env) => [env.environmentId, env.label]));
    const targets: Target[] = [];
    const seen = new Set<string>();
    for (const project of projects) {
      const key = keyOf(project.environmentId, project.workspaceRoot);
      if (seen.has(key)) continue;
      seen.add(key);
      targets.push({
        key,
        environmentId: project.environmentId as EnvironmentId,
        cwd: project.workspaceRoot,
        label: project.title,
        sub: machine.get(project.environmentId) ?? "",
        project,
      });
    }
    for (const shell of shells) {
      if (!shell.worktreePath) continue;
      const key = keyOf(shell.environmentId, shell.worktreePath);
      if (seen.has(key)) continue;
      const project = projects.find(
        (candidate) =>
          candidate.environmentId === shell.environmentId && candidate.id === shell.projectId,
      );
      if (!project) continue;
      seen.add(key);
      targets.push({
        key,
        environmentId: shell.environmentId as EnvironmentId,
        cwd: shell.worktreePath,
        label: `${project.title} · ${baseName(shell.worktreePath)}`,
        sub: machine.get(shell.environmentId) ?? "",
        project,
      });
    }
    let current: Target | null = null;
    if (pinned) current = targets.find((target) => target.key === pinned) ?? null;
    if (!current && thread) {
      const project = projects.find(
        (candidate) =>
          candidate.environmentId === thread.environmentId && candidate.id === thread.projectId,
      );
      const cwd = thread.worktreePath ?? project?.workspaceRoot;
      if (cwd)
        current = targets.find((target) => target.key === keyOf(thread.environmentId, cwd)) ?? null;
    }
    current ??= targets[0] ?? null;
    return { targets, current, follow: !pinned };
  })();
}

/** The panel lives in the bottom region, which the bottom bar keeps in the main column. */
export function GitPanel() {
  const open = useWorkshop((state) => state.gitOpen);
  const [host, setHost] = useState<HTMLElement | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the bottom region's DOM node as it mounts and unmounts.
  useEffect(() => {
    const read = () => setHost(document.getElementById("ws-bottom"));
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  if (!open || !host) return null;
  return createPortal(<GitPanelOpen />, host);
}

function GitPanelOpen() {
  const gt = useGT();
  const { targets, current, follow } = useTargets();
  const repo = useGitRepo(current);
  const [tab, setTab] = useState<"changes" | "graph" | "refs">("changes");
  const [selected, setSelected] = useState<string | null>(null);
  const [diff, setDiff] = useState<{ title: string; script: string } | null>(null);
  // Three columns need room; a portrait window gets the tabbed layout instead.
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [wide, setWide] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- watches the panel's width in the DOM to pick the layout.
  useEffect(() => {
    if (!box) return;
    const read = () => setWide(box.clientWidth >= 980);
    read();
    return observeResize(box, read);
  }, [box]);

  const [seenKey, setSeenKey] = useState(current?.key);
  if (seenKey !== current?.key) {
    setSeenKey(current?.key);
    setSelected(null);
    setDiff(null);
  }

  return (
    <AskHost>
      <aside ref={setBox} className="ws-git" data-wide={wide ? "" : undefined} aria-label={gt`Git`}>
        <Header repo={repo} targets={targets} current={current} follow={follow} />
        {repo.error ? (
          <div className="ws-note m-2">
            <CircleAlertIcon className="size-3.5" /> {repo.error}
            <Button
              size="xs"
              variant="outline"
              className="ml-auto"
              onClick={() => void repo.reload()}
            >
              <T>Try again</T>
            </Button>
          </div>
        ) : null}
        {!current ? (
          <Empty>
            <T>Add a project to see its git history here.</T>
          </Empty>
        ) : repo.loading && !repo.state ? (
          <Empty>
            <T>Reading the repository…</T>
          </Empty>
        ) : repo.notRepo ? (
          <NotRepo repo={repo} />
        ) : repo.state ? (
          <Body
            repo={repo}
            wide={wide}
            tab={tab}
            setTab={setTab}
            selected={selected}
            setSelected={setSelected}
            diff={diff}
            setDiff={setDiff}
          />
        ) : null}
        <LogBar repo={repo} />
      </aside>
    </AskHost>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid flex-1 place-items-center p-6 text-sm text-muted-foreground">
      {children}
    </div>
  );
}

function NotRepo({ repo }: { repo: GitRepo }) {
  return (
    <Empty>
      <div className="space-y-2 text-center">
        <p>
          <T>This folder isn't a git repository yet.</T>
        </p>
        <Button
          size="sm"
          disabled={repo.busy !== null}
          onClick={() => void repo.act("Start repository", "git init")}
        >
          <T>Start one here</T>
        </Button>
      </div>
    </Empty>
  );
}

function Header({
  repo,
  targets,
  current,
  follow,
}: {
  repo: GitRepo;
  targets: Target[];
  current: Target | null;
  follow: boolean;
}) {
  const gt = useGT();
  const set = useWorkshop((state) => state.set);
  const ask = useAsk();
  const state = repo.state;
  const busy = repo.busy !== null;
  const [pickOpen, setPickOpen] = useState(false);

  const forcePush = async () => {
    if (!state) return;
    const answer = await ask({
      title: gt`Force push?`,
      note: "Overwrites the branch on the server with yours. It refuses if someone else pushed in between (force with lease).",
      confirm: "Force push",
      danger: true,
    });
    if (answer) await repo.act("Force push", git.push(state, true));
  };

  return (
    <header className="ws-git-head">
      <Popover open={pickOpen} onOpenChange={setPickOpen}>
        <PopoverTrigger
          render={
            <button type="button" className="ws-pick" aria-label={gt`Choose project`}>
              {current ? <ProjectFavicon project={current.project} className="size-4" /> : null}
              <span className="truncate">{current?.label ?? gt`No project`}</span>
            </button>
          }
        />
        <PopoverPopup side="bottom" align="start" className="w-72">
          <div className="max-h-72 space-y-0.5 overflow-auto">
            <button
              type="button"
              className="ws-opt"
              data-on={follow ? "" : undefined}
              onClick={() => {
                set({ gitTarget: null });
                setPickOpen(false);
              }}
            >
              <T>Follow the open thread</T>
              {follow ? <CheckIcon className="size-3" /> : null}
            </button>
            {targets.map((target) => (
              <button
                key={target.key}
                type="button"
                className="ws-opt"
                data-on={!follow && current?.key === target.key ? "" : undefined}
                onClick={() => {
                  set({ gitTarget: target.key });
                  setPickOpen(false);
                }}
              >
                <ProjectFavicon project={target.project} className="size-4" />
                <span className="truncate">{target.label}</span>
                <span className="ws-chip ml-auto">{target.sub}</span>
              </button>
            ))}
          </div>
        </PopoverPopup>
      </Popover>

      {state ? <BranchPicker repo={repo} /> : null}

      <span className="ws-git-sync">
        {state ? (
          <>
            <button
              type="button"
              className="ws-sync"
              disabled={busy}
              onClick={() => void repo.act("Fetch", git.fetch())}
            >
              <CloudDownloadIcon />
              <T>Fetch</T>
            </button>
            <button
              type="button"
              className="ws-sync"
              disabled={busy}
              onClick={() => void repo.act("Pull", git.pull())}
            >
              <ArrowDownIcon />
              <T>Pull</T>
              {state.behind ? <b>{state.behind}</b> : null}
            </button>
            <button
              type="button"
              className="ws-sync"
              data-hot={state.ahead ? "" : undefined}
              disabled={busy}
              onClick={() => void repo.act("Push", git.push(state, false))}
            >
              <ArrowUpIcon />
              <T>Push</T>
              {state.ahead ? <b>{state.ahead}</b> : null}
            </button>
            <Popover>
              <PopoverTrigger
                render={
                  <button type="button" className="ws-sync ws-sync-icon" aria-label={gt`More`}>
                    <EllipsisIcon />
                  </button>
                }
              />
              <PopoverPopup side="bottom" align="end" className="w-48">
                <button
                  type="button"
                  className="ws-opt"
                  disabled={busy}
                  onClick={() => void forcePush()}
                >
                  <TriangleAlertIcon className="size-3.5 text-destructive" />
                  <T>Force push</T>
                </button>
              </PopoverPopup>
            </Popover>
          </>
        ) : null}
        <button
          type="button"
          className="ws-sync ws-sync-icon"
          aria-label={gt`Refresh`}
          disabled={busy}
          onClick={() => void repo.reload()}
        >
          <RefreshCwIcon className={busy ? "animate-spin" : undefined} />
        </button>
      </span>
    </header>
  );
}

function BranchPicker({ repo }: { repo: GitRepo }) {
  const gt = useGT();
  const state = repo.state!;
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState(false);
  const ask = useAsk();
  const list = state.branches
    .filter((branch) => branch.name.toLowerCase().includes(filter.toLowerCase()))
    .toSorted((a, b) => Number(a.remote) - Number(b.remote) || a.name.localeCompare(b.name));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button type="button" className="ws-pick" aria-label={gt`Switch branch`}>
            <GitBranchIcon className="size-3.5" />
            <span className="truncate font-semibold">
              {state.detached ? `(${state.head.slice(0, 7)})` : state.branch}
            </span>
            {state.ahead || state.behind ? (
              <span className="ws-chip">
                {state.ahead ? `↑${state.ahead}` : ""}
                {state.behind ? `↓${state.behind}` : ""}
              </span>
            ) : null}
          </button>
        }
      />
      <PopoverPopup side="bottom" align="start" className="w-72">
        <input
          autoFocus
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={gt`Find a branch`}
          className="mb-1 w-full rounded-md border border-border bg-transparent px-2 py-1 text-xs outline-none focus:border-primary"
        />
        <div className="max-h-64 overflow-auto">
          {list.map((branch) => (
            <button
              key={`${branch.remote}:${branch.name}`}
              type="button"
              className="ws-opt"
              data-on={branch.name === state.branch ? "" : undefined}
              disabled={repo.busy !== null}
              onClick={() => {
                setOpen(false);
                void repo.act(
                  "Switch branch",
                  git.checkout(
                    branch.remote ? branch.name.split("/").slice(1).join("/") : branch.name,
                  ),
                );
              }}
            >
              <span className="truncate">{branch.name}</span>
              {branch.remote ? <span className="ws-chip ml-auto">server</span> : null}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="ws-opt mt-1 border-t border-border/60"
          onClick={async () => {
            setOpen(false);
            const answer = await ask({
              title: gt`New branch`,
              note: `Starts from ${state.branch} and switches to it.`,
              fields: [{ key: "name", label: gt`Branch name`, placeholder: "feature/…" }],
              confirm: "Create and switch",
            });
            if (answer) await repo.act("New branch", git.checkoutNew(answer.name!.trim(), "HEAD"));
          }}
        >
          <T>+ New branch…</T>
        </button>
      </PopoverPopup>
    </Popover>
  );
}

function Body({
  repo,
  wide,
  tab,
  setTab,
  selected,
  setSelected,
  diff,
  setDiff,
}: {
  repo: GitRepo;
  wide: boolean;
  tab: "changes" | "graph" | "refs";
  setTab: (tab: "changes" | "graph" | "refs") => void;
  selected: string | null;
  setSelected: (value: string | null) => void;
  diff: { title: string; script: string } | null;
  setDiff: (value: { title: string; script: string } | null) => void;
}) {
  const state = repo.state!;
  const openWorkingDiff = (path: string, kind: "staged" | "unstaged" | "untracked") =>
    setDiff({ title: path, script: git.fileDiff(path, kind) });
  const openCommitDiff = (hash: string, path: string) =>
    setDiff({ title: `${path} @ ${hash.slice(0, 7)}`, script: git.commitFileDiff(hash, path) });

  const graph = (
    <GraphView
      repo={state}
      selected={selected}
      onSelect={(value) => {
        setSelected(value);
        if (!wide) setTab("graph");
      }}
      rowHeight={wide ? 28 : 24}
      canLoadMore={repo.canLoadMore}
      onLoadMore={repo.loadMore}
      uncommitted={state.changes.length}
    />
  );
  const changes = <ChangesView repo={repo} state={state} onOpenDiff={openWorkingDiff} />;
  const refs = <RefsView repo={repo} state={state} />;
  const detail =
    selected && selected !== "working" ? (
      <CommitDetail repo={repo} state={state} hash={selected} onOpenFile={openCommitDiff} />
    ) : null;

  const diffPane = diff ? <DiffPane repo={repo} diff={diff} onBack={() => setDiff(null)} /> : null;

  if (wide) {
    return (
      <div className="ws-git-wide">
        <div className="ws-col ws-col-refs">{refs}</div>
        <div className="ws-col ws-col-graph">{diffPane ?? graph}</div>
        <div className="ws-col ws-col-side">
          {detail ? (
            <>
              <button type="button" className="ws-back" onClick={() => setSelected("working")}>
                <ArrowLeftIcon className="size-3" /> <T>Back to changes</T>
              </button>
              {detail}
            </>
          ) : (
            changes
          )}
        </div>
      </div>
    );
  }

  const tabs = [
    ["changes", `Changes${state.changes.length ? ` ${state.changes.length}` : ""}`],
    ["graph", "Graph"],
    ["refs", "Branches & tags"],
  ] as const;
  return (
    <>
      <nav className="ws-tabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => {
              setTab(id);
              setDiff(null);
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      {diffPane ??
        (tab === "changes" ? (
          changes
        ) : tab === "graph" ? (
          selected && selected !== "working" ? (
            <>
              <button type="button" className="ws-back" onClick={() => setSelected(null)}>
                <ArrowLeftIcon className="size-3" /> <T>Back to the graph</T>
              </button>
              {detail}
            </>
          ) : selected === "working" ? (
            changes
          ) : (
            graph
          )
        ) : (
          refs
        ))}
    </>
  );
}

function DiffPane({
  repo,
  diff,
  onBack,
}: {
  repo: GitRepo;
  diff: { title: string; script: string };
  onBack: () => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const { read } = repo;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- loads the diff text through the hidden terminal and drops a stale answer.
  useEffect(() => {
    let cancelled = false;
    // oxlint-disable-next-line react/set-state-in-effect -- clears the old text before the new diff loads.
    setText(null);
    void read(diff.script).then((result) => {
      if (!cancelled) setText(result.out);
    });
    return () => {
      cancelled = true;
    };
  }, [diff.script, read]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <button type="button" className="ws-back" onClick={onBack}>
        <ArrowLeftIcon className="size-3" />
        <span className="truncate">{diff.title}</span>
      </button>
      <div className="min-h-0 flex-1 overflow-auto">
        {text === null ? (
          <div className="p-3 text-xs text-muted-foreground">
            <T>Loading…</T>
          </div>
        ) : (
          <DiffView text={text} />
        )}
      </div>
    </div>
  );
}

function LogBar({ repo }: { repo: GitRepo }) {
  const gt = useGT();
  const { log } = repo;
  if (!log && !repo.busy) return null;
  return (
    <div className="ws-log" data-ok={log ? (log.ok ? "yes" : "no") : "busy"}>
      <div className="flex items-center gap-1.5 font-semibold">
        {repo.busy ? (
          <>
            <RefreshCwIcon className="size-3 animate-spin" /> {repo.busy}…
          </>
        ) : log ? (
          <>
            {log.ok ? <CheckIcon className="size-3" /> : <CircleAlertIcon className="size-3" />}
            {log.title} {log.ok ? "done" : "failed"}
            <button
              type="button"
              className="ml-auto"
              aria-label={gt`Dismiss`}
              onClick={repo.clearLog}
            >
              <XIcon className="size-3" />
            </button>
          </>
        ) : null}
      </div>
      {!repo.busy && log?.out ? <pre>{log.out.slice(-2000)}</pre> : null}
    </div>
  );
}
