import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  CheckIcon,
  CircleAlertIcon,
  CloudDownloadIcon,
  GitBranchIcon,
  Maximize2Icon,
  Minimize2Icon,
  RefreshCwIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { EnvironmentId } from "@t3tools/contracts";

import { ProjectFavicon } from "../../components/ProjectFavicon";
import { Button } from "../../components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../../components/ui/popover";
import { useThreadRouteRef } from "../../hooks/useThreadRouteTarget";
import { useProjects, useThreadShell, useThreadShells } from "../../state/entities";
import { useEnvironments } from "../../state/environments";
import { useWorkshop } from "../store";
import { AskHost, useAsk } from "./Ask";
import { ChangesView } from "./ChangesView";
import { CommitDetail } from "./CommitDetail";
import { DiffView } from "./DiffView";
import { git } from "./gitData";
import { GraphView } from "./GraphView";
import { RefsView } from "./RefsView";
import { useGitRepo, type GitRepo, type GitTarget } from "./useGitRepo";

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

  return useMemo(() => {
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
      if (cwd) current = targets.find((target) => target.key === keyOf(thread.environmentId, cwd)) ?? null;
    }
    current ??= targets[0] ?? null;
    return { targets, current, follow: !pinned };
  }, [projects, shells, environments, pinned, thread]);
}

/** The panel's rectangle: the main column of the window, so the sidebar stays usable. */
function useMainRect() {
  const [rect, setRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useEffect(() => {
    let observed: Element | null = null;
    const resize = new ResizeObserver(() => measure());
    function measure() {
      const main = document.querySelector(".ws-main");
      const app = document.querySelector(".ws-app");
      if (!main || !app) return setRect(null);
      if (main !== observed) {
        if (observed) resize.unobserve(observed);
        resize.observe(main);
        observed = main;
      }
      const a = app.getBoundingClientRect();
      const m = main.getBoundingClientRect();
      setRect((previous) => {
        const next = { left: m.left - a.left, top: m.top - a.top, width: m.width, height: m.height };
        return previous &&
          previous.left === next.left &&
          previous.top === next.top &&
          previous.width === next.width &&
          previous.height === next.height
          ? previous
          : next;
      });
    }
    measure();
    const mutations = new MutationObserver(measure);
    mutations.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", measure);
    return () => {
      resize.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return rect;
}

const COMPACT_WIDTH = 460;

export function GitPanel() {
  const open = useWorkshop((state) => state.gitOpen);
  const wide = useWorkshop((state) => state.gitWide);
  // Reserve the room beside the chat so a compact panel pushes it aside instead of covering it.
  useEffect(() => {
    const app = document.querySelector<HTMLElement>(".ws-app");
    if (!app) return;
    app.style.setProperty("--ws-git-w", open && !wide ? `${COMPACT_WIDTH}px` : "0px");
    return () => {
      app.style.removeProperty("--ws-git-w");
    };
  }, [open, wide]);
  // The window frame is not in the page yet on the very first render, so look for it afterwards.
  const [app, setApp] = useState<Element | null>(null);
  useEffect(() => {
    setApp(document.querySelector(".ws-app"));
  }, []);
  if (!open || !app) return null;
  // The panel sits over the window's main area, outside the chat column, but inside the router.
  return createPortal(<GitPanelOpen />, app);
}

function GitPanelOpen() {
  const wide = useWorkshop((state) => state.gitWide);
  const set = useWorkshop((state) => state.set);
  const rect = useMainRect();
  const { targets, current, follow } = useTargets();
  const repo = useGitRepo(current);
  const [tab, setTab] = useState<"changes" | "graph" | "refs">("changes");
  const [selected, setSelected] = useState<string | null>(null);
  const [diff, setDiff] = useState<{ title: string; script: string } | null>(null);

  useEffect(() => {
    setSelected(null);
    setDiff(null);
  }, [current?.key]);

  const style = rect
    ? wide
      ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
      : {
          left: rect.left + rect.width - COMPACT_WIDTH,
          top: rect.top,
          width: COMPACT_WIDTH,
          height: rect.height,
        }
    : { right: 0, top: 0, bottom: 0, width: COMPACT_WIDTH };

  return (
    <AskHost>
      <aside className="ws-git" data-wide={wide ? "" : undefined} style={style} aria-label="Git">
        <Header
          repo={repo}
          targets={targets}
          current={current}
          follow={follow}
          onClose={() => set({ gitOpen: false })}
        />
        {repo.error ? (
          <div className="ws-note m-2">
            <CircleAlertIcon className="size-3.5" /> {repo.error}
            <Button size="xs" variant="outline" className="ml-auto" onClick={() => void repo.reload()}>
              Try again
            </Button>
          </div>
        ) : null}
        {!current ? (
          <Empty>Add a project to see its git history here.</Empty>
        ) : repo.loading && !repo.state ? (
          <Empty>Reading the repository…</Empty>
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
  return <div className="grid flex-1 place-items-center p-6 text-sm text-muted-foreground">{children}</div>;
}

function NotRepo({ repo }: { repo: GitRepo }) {
  return (
    <Empty>
      <div className="space-y-2 text-center">
        <p>This folder isn't a git repository yet.</p>
        <Button size="sm" disabled={repo.busy !== null} onClick={() => void repo.act("Start repository", "git init")}>
          Start one here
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
  onClose,
}: {
  repo: GitRepo;
  targets: Target[];
  current: Target | null;
  follow: boolean;
  onClose: () => void;
}) {
  const wide = useWorkshop((state) => state.gitWide);
  const set = useWorkshop((state) => state.set);
  const ask = useAsk();
  const state = repo.state;
  const busy = repo.busy !== null;
  const [pickOpen, setPickOpen] = useState(false);

  const forcePush = async () => {
    if (!state) return;
    const answer = await ask({
      title: "Force push?",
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
            <button type="button" className="ws-pick" aria-label="Choose project">
              {current ? <ProjectFavicon project={current.project} className="size-4" /> : null}
              <span className="truncate" title={current?.sub}>
                {current?.label ?? "No project"}
              </span>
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
              Follow the open thread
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

      <span className="ml-auto flex items-center gap-0.5">
        {state ? (
          <>
            <Button size="xs" variant="ghost" disabled={busy} title="Fetch from every remote" onClick={() => void repo.act("Fetch", git.fetch())}>
              <CloudDownloadIcon />
              Fetch
            </Button>
            <Button size="xs" variant="ghost" disabled={busy} title="Pull" onClick={() => void repo.act("Pull", git.pull())}>
              <ArrowDownIcon />
              {state.behind || ""}
            </Button>
            <Button size="xs" variant="ghost" disabled={busy} title="Push" onClick={() => void repo.act("Push", git.push(state, false))}>
              <ArrowUpIcon />
              {state.ahead || ""}
            </Button>
            <Button size="xs" variant="ghost-destructive" disabled={busy} title="Force push (asks first)" onClick={() => void forcePush()}>
              !
            </Button>
          </>
        ) : null}
        <Button size="icon-xs" variant="ghost" aria-label="Refresh" disabled={busy} onClick={() => void repo.reload()}>
          <RefreshCwIcon className={busy ? "animate-spin" : undefined} />
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={wide ? "Make compact" : "Expand to full window"}
          title={wide ? "Make compact" : "Expand to full window"}
          onClick={() => set({ gitWide: !wide })}
        >
          {wide ? <Minimize2Icon /> : <Maximize2Icon />}
        </Button>
        <Button size="icon-xs" variant="ghost" aria-label="Close Git" onClick={onClose}>
          <XIcon />
        </Button>
      </span>
    </header>
  );
}

function BranchPicker({ repo }: { repo: GitRepo }) {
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
          <button type="button" className="ws-pick" aria-label="Switch branch">
            <GitBranchIcon className="size-3.5" />
            <span className="truncate font-semibold">{state.detached ? `(${state.head.slice(0, 7)})` : state.branch}</span>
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
          placeholder="Find a branch"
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
                  git.checkout(branch.remote ? branch.name.split("/").slice(1).join("/") : branch.name),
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
              title: "New branch",
              note: `Starts from ${state.branch} and switches to it.`,
              fields: [{ key: "name", label: "Branch name", placeholder: "feature/…" }],
              confirm: "Create and switch",
            });
            if (answer) await repo.act("New branch", git.checkoutNew(answer.name!.trim(), "HEAD"));
          }}
        >
          + New branch…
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
                <ArrowLeftIcon className="size-3" /> Back to changes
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
                <ArrowLeftIcon className="size-3" /> Back to the graph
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
  useEffect(() => {
    let cancelled = false;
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
        {text === null ? <div className="p-3 text-xs text-muted-foreground">Loading…</div> : <DiffView text={text} />}
      </div>
    </div>
  );
}

function LogBar({ repo }: { repo: GitRepo }) {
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
            <button type="button" className="ml-auto" aria-label="Dismiss" onClick={repo.clearLog}>
              <XIcon className="size-3" />
            </button>
          </>
        ) : null}
      </div>
      {!repo.busy && log?.out ? <pre>{log.out.slice(-2000)}</pre> : null}
    </div>
  );
}
