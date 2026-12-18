import {
  ArchiveIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  EyeOffIcon,
  FolderIcon,
  ListIcon,
  ListTreeIcon,
  MinusIcon,
  PlusIcon,
  SplitIcon,
  TriangleAlertIcon,
  Undo2Icon,
} from "lucide-react";
import { useState } from "react";

import { Button } from "../../components/ui/button";
import { useWorkshop } from "../store";
import { useAsk } from "./Ask";
import { CommitByFeature } from "./CommitByFeature";
import { CommitTypeChips } from "./CommitTypeChips";
import { scopesFrom } from "./commitStyle";
import {
  git,
  junkReason,
  statusLabel,
  withMetaPairs,
  type Change,
  type RepoState,
} from "./gitData";
import type { GitRepo } from "./useGitRepo";
import { T, useGT } from "gt-react";

type Kind = "staged" | "unstaged" | "untracked" | "conflict";

interface Entry {
  readonly path: string;
  readonly letter: string;
  readonly kind: Kind;
  readonly change: Change;
  /** The .meta that travels with this asset, folded into its row. */
  readonly meta: boolean;
}

interface Node {
  readonly name: string;
  readonly path: string;
  readonly folders: Map<string, Node>;
  readonly files: Entry[];
  meta: boolean;
}

function newNode(name: string, path: string): Node {
  return { name, path, folders: new Map(), files: [], meta: false };
}

function entriesOf(changes: ReadonlyArray<Change>, fold: boolean) {
  const all = new Set(changes.map((change) => change.path));
  const folderMeta = (path: string) =>
    path.endsWith(".meta") &&
    !all.has(path.slice(0, -5)) &&
    changes.some((other) => other.path.startsWith(`${path.slice(0, -5)}/`));
  const build = (kind: Kind, list: ReadonlyArray<Change>, letterOf: (c: Change) => string) => {
    const paths = new Set(list.map((change) => change.path));
    const folderMetas = new Set<string>();
    const entries: Entry[] = [];
    for (const change of list) {
      if (fold && change.path.endsWith(".meta")) {
        if (paths.has(change.path.slice(0, -5))) continue;
        if (folderMeta(change.path)) {
          folderMetas.add(change.path.slice(0, -5));
          continue;
        }
      }
      entries.push({
        path: change.path,
        letter: letterOf(change),
        kind,
        change,
        meta: fold && paths.has(`${change.path}.meta`),
      });
    }
    return { entries, folderMetas };
  };
  return build;
}

function buildTree(entries: ReadonlyArray<Entry>, folderMetas: ReadonlySet<string>): Node {
  const root = newNode("", "");
  for (const entry of entries) {
    const parts = entry.path.split("/");
    let node = root;
    for (let index = 0; index < parts.length - 1; index += 1) {
      const name = parts[index]!;
      let child = node.folders.get(name);
      if (!child) {
        child = newNode(name, parts.slice(0, index + 1).join("/"));
        child.meta = folderMetas.has(child.path);
        node.folders.set(name, child);
      }
      node = child;
    }
    node.files.push(entry);
  }
  return root;
}

function collect(node: Node): Entry[] {
  return [...node.files, ...[...node.folders.values()].flatMap(collect)];
}

export function ChangesView({
  repo,
  state,
  onOpenDiff,
}: {
  repo: GitRepo;
  state: RepoState;
  onOpenDiff: (path: string, kind: "staged" | "unstaged" | "untracked") => void;
}) {
  const gt = useGT();
  const ask = useAsk();
  const tree = useWorkshop((s) => s.gitTree);
  const fold = useWorkshop((s) => s.gitMeta);
  const set = useWorkshop((s) => s.set);
  const [message, setMessage] = useState("");
  const [amend, setAmend] = useState(false);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [splitOpen, setSplitOpen] = useState(false);
  const busy = repo.busy !== null;

  const groups = (() => {
    const build = entriesOf(state.changes, fold);
    const real = state.changes.filter((change) => !junkReason(change.path));
    const junk = state.changes.filter((change) => junkReason(change.path));
    const conflicts = build(
      "conflict",
      real.filter((change) => change.conflict),
      () => "U",
    );
    const staged = build(
      "staged",
      real.filter((change) => !change.conflict && !change.untracked && change.index !== "."),
      (change) => change.index,
    );
    const unstaged = build(
      "unstaged",
      real.filter((change) => !change.conflict && !change.untracked && change.tree !== "."),
      (change) => change.tree,
    );
    const untracked = build(
      "untracked",
      real.filter((change) => change.untracked),
      () => "?",
    );
    const junkEntries = build("untracked", junk, (change) => change.tree);
    return { conflicts, staged, unstaged, untracked, junk: junkEntries };
  })();

  const total = state.changes.length;
  const stagedCount = groups.staged.entries.length;
  const waiting = groups.unstaged.entries.length + groups.untracked.entries.length;
  const junkPaths = groups.junk.entries.map((entry) => entry.path);

  const pairs = (paths: ReadonlyArray<string>) => withMetaPairs(paths, state.changes, fold);

  const stage = (paths: ReadonlyArray<string>) => repo.act("Stage", git.stage(pairs(paths)));
  const unstage = (paths: ReadonlyArray<string>) => repo.act("Unstage", git.unstage(pairs(paths)));

  const discard = async (entries: ReadonlyArray<Entry>) => {
    const answer = await ask({
      title:
        entries.length === 1
          ? gt`Discard ${{ path: entries[0]!.path }}?`
          : gt`Discard ${{ length: entries.length }} files?`,
      note: "Your edits to these files are thrown away. New files are deleted. This can't be undone.",
      confirm: "Discard",
      danger: true,
    });
    if (!answer) return;
    const tracked = pairs(entries.filter((entry) => entry.kind !== "untracked").map((e) => e.path));
    const fresh = pairs(entries.filter((entry) => entry.kind === "untracked").map((e) => e.path));
    const script = [
      tracked.length ? git.discardTracked(tracked) : "",
      fresh.length ? git.discardUntracked(fresh) : "",
    ]
      .filter(Boolean)
      .join("\n");
    await repo.act("Discard", script);
  };

  const ignore = async (entry: Entry) => {
    const answer = await ask({
      title: gt`Ignore this?`,
      note: "Adds the pattern to .gitignore and stops tracking it.",
      fields: [{ key: "pattern", label: gt`Pattern`, initial: entry.path }],
      confirm: "Ignore",
    });
    if (answer) await repo.act("Ignore", git.ignore(answer.pattern!.trim()));
  };

  const commit = async (andPush: boolean) => {
    const text = message.trim();
    if (!text) return;
    const stageFirst =
      stagedCount === 0 && !amend
        ? ["git add -A", junkPaths.length ? git.unstage(junkPaths) : ""].filter(Boolean).join("\n")
        : "";
    const script = [stageFirst, git.commit(text, amend), andPush ? git.push(state, false) : ""]
      .filter(Boolean)
      .join("\n");
    const result = await repo.act(andPush ? "Commit and push" : "Commit", script);
    if (result?.code === 0) {
      setMessage("");
      setAmend(false);
    }
  };

  const stash = async () => {
    const answer = await ask({
      title: gt`Stash changes`,
      note: "Puts your changes on a shelf and leaves the folder clean.",
      fields: [{ key: "message", label: gt`Label (optional)`, optional: true }],
      confirm: "Stash",
    });
    if (answer) await repo.act("Stash", git.stashPush(answer.message ?? "", true));
  };

  const toggle = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const canCommit = message.trim().length > 0 && (amend || stagedCount > 0 || waiting > 0);
  const commitLabel =
    stagedCount > 0 || amend ? "Commit" : waiting > 0 ? `Commit all ${waiting}` : "Commit";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="ws-commitbox">
        <textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") void commit(false);
          }}
          rows={2}
          placeholder={gt`Commit message (⌘↵ to commit)`}
        />
        <CommitTypeChips
          message={message}
          scopes={scopesFrom(state.commits.map((commit) => commit.subject))}
          onChange={setMessage}
        />
        <div className="flex flex-wrap items-center gap-1">
          <Button size="xs" disabled={busy || !canCommit} onClick={() => void commit(false)}>
            {commitLabel}
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={busy || !canCommit}
            onClick={() => void commit(true)}
          >
            <T>Commit & push</T>
          </Button>
          <label className="ml-1 flex items-center gap-1 text-2xs text-muted-foreground">
            <input type="checkbox" checked={amend} onChange={(e) => setAmend(e.target.checked)} />
            <T>Amend</T>
          </label>
          <span className="ml-auto flex items-center gap-0.5">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={gt`Commit by feature`}
              title={gt`Commit by feature: one commit per group of files`}
              disabled={busy || waiting + stagedCount === 0}
              onClick={() => setSplitOpen(true)}
            >
              <SplitIcon />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={gt`Stash`}
              title={gt`Stash changes`}
              disabled={busy || total === 0}
              onClick={() => void stash()}
            >
              <ArchiveIcon />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={tree ? gt`Show as list` : gt`Show as tree`}
              title={tree ? gt`Show as list` : gt`Show as tree`}
              onClick={() => set({ gitTree: !tree })}
            >
              {tree ? <ListIcon /> : <ListTreeIcon />}
            </Button>
          </span>
        </div>
        <label className="flex items-center gap-1 text-2xs text-muted-foreground">
          <input
            type="checkbox"
            checked={fold}
            onChange={(e) => set({ gitMeta: e.target.checked })}
          />
          <T>Keep each .meta with its asset</T>
        </label>
        {state.merging ? (
          <div className="ws-note">
            <T>A merge is in progress.</T>
            <Button
              size="xs"
              variant="outline"
              className="ml-2"
              onClick={() => void repo.act("Abort merge", git.mergeAbort())}
            >
              <T>Abort merge</T>
            </Button>
          </div>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-auto pb-3">
        {total === 0 ? (
          <div className="p-4 text-center text-xs text-muted-foreground">
            <T>Nothing to commit. The folder matches the last commit.</T>
          </div>
        ) : null}
        <Section
          title={gt`Merge conflicts`}
          group={groups.conflicts}
          tree={tree}
          collapsed={collapsed}
          toggle={toggle}
          busy={busy}
          onOpen={onOpenDiff}
          onStage={stage}
          onUnstage={unstage}
          onDiscard={discard}
          onIgnore={ignore}
          onCommitFolder={undefined}
          bulk={[
            {
              label: gt`Stage all`,
              icon: <PlusIcon />,
              run: () => void stage(groups.conflicts.entries.map((e) => e.path)),
            },
          ]}
        />
        <Section
          title={gt`Staged`}
          group={groups.staged}
          tree={tree}
          collapsed={collapsed}
          toggle={toggle}
          busy={busy}
          onOpen={onOpenDiff}
          onStage={stage}
          onUnstage={unstage}
          onDiscard={discard}
          onIgnore={ignore}
          onCommitFolder={undefined}
          bulk={[
            {
              label: gt`Unstage all`,
              icon: <MinusIcon />,
              run: () => void repo.act("Unstage all", git.unstageAll()),
            },
          ]}
        />
        <Section
          title={gt`Changes`}
          group={groups.unstaged}
          tree={tree}
          collapsed={collapsed}
          toggle={toggle}
          busy={busy}
          onOpen={onOpenDiff}
          onStage={stage}
          onUnstage={unstage}
          onDiscard={discard}
          onIgnore={ignore}
          onCommitFolder={(paths, name) => void commitFolder(paths, name)}
          bulk={[
            {
              label: gt`Stage all`,
              icon: <PlusIcon />,
              run: () => void repo.act("Stage all", git.stageAll()),
            },
          ]}
        />
        <Section
          title={gt`New files`}
          group={groups.untracked}
          tree={tree}
          collapsed={collapsed}
          toggle={toggle}
          busy={busy}
          onOpen={onOpenDiff}
          onStage={stage}
          onUnstage={unstage}
          onDiscard={discard}
          onIgnore={ignore}
          onCommitFolder={(paths, name) => void commitFolder(paths, name)}
          bulk={[
            {
              label: gt`Stage all`,
              icon: <PlusIcon />,
              run: () => void stage(groups.untracked.entries.map((e) => e.path)),
            },
          ]}
        />
        {groups.junk.entries.length > 0 ? (
          <Section
            title={gt`Probably junk`}
            warn
            group={groups.junk}
            tree={false}
            collapsed={collapsed}
            toggle={toggle}
            busy={busy}
            onOpen={onOpenDiff}
            onStage={stage}
            onUnstage={unstage}
            onDiscard={discard}
            onIgnore={ignore}
            onCommitFolder={undefined}
            bulk={[]}
          />
        ) : null}
      </div>

      <CommitByFeature
        open={splitOpen}
        onClose={() => setSplitOpen(false)}
        state={state}
        junk={junkPaths}
        repo={repo}
      />
    </div>
  );

  async function commitFolder(paths: ReadonlyArray<string>, name: string) {
    const answer = await ask({
      title: gt`Commit ${{ name: name }}`,
      note: `Commits only what changed in this folder${fold ? " (each .meta travels with its asset)" : ""}. Everything else stays as it is.`,
      fields: [{ key: "message", label: gt`Message`, multiline: true }],
      confirm: "Commit",
    });
    if (!answer) return;
    const specs = [
      `${name}/`,
      ...(state.changes.some((c) => c.path === `${name}.meta`) ? [`${name}.meta`] : []),
    ];
    void paths;
    await repo.act(`Commit ${name}`, git.commitOnly(answer.message!.trim(), specs));
  }
}

interface Bulk {
  readonly label: string;
  readonly icon: React.ReactNode;
  readonly run: () => void;
}

function Section({
  title,
  warn,
  group,
  tree,
  collapsed,
  toggle,
  busy,
  onOpen,
  onStage,
  onUnstage,
  onDiscard,
  onIgnore,
  onCommitFolder,
  bulk,
}: {
  title: string;
  warn?: boolean;
  group: { entries: Entry[]; folderMetas: Set<string> };
  tree: boolean;
  collapsed: ReadonlySet<string>;
  toggle: (key: string) => void;
  busy: boolean;
  onOpen: (path: string, kind: "staged" | "unstaged" | "untracked") => void;
  onStage: (paths: ReadonlyArray<string>) => unknown;
  onUnstage: (paths: ReadonlyArray<string>) => unknown;
  onDiscard: (entries: ReadonlyArray<Entry>) => unknown;
  onIgnore: (entry: Entry) => unknown;
  onCommitFolder: ((paths: ReadonlyArray<string>, name: string) => void) | undefined;
  bulk: ReadonlyArray<Bulk>;
}) {
  const gt = useGT();
  const root = buildTree(group.entries, group.folderMetas);
  if (group.entries.length === 0) return null;
  const key = `section:${title}`;
  const open = !collapsed.has(key);

  const fileRow = (entry: Entry, depth: number) => {
    const junk = junkReason(entry.path);
    const name = tree ? entry.path.split("/").pop()! : entry.path;
    return (
      <div
        key={`${entry.kind}:${entry.path}`}
        className="ws-file"
        style={{ paddingLeft: 8 + depth * 12 }}
        data-warn={junk ? "" : undefined}
      >
        <button
          type="button"
          className="ws-file-main"
          onClick={() =>
            onOpen(
              entry.path,
              entry.kind === "staged"
                ? "staged"
                : entry.kind === "untracked"
                  ? "untracked"
                  : "unstaged",
            )
          }
        >
          <span
            className="ws-letter"
            data-l={entry.letter}
            role="img"
            aria-label={statusLabel(entry.letter)}
          >
            {entry.letter}
          </span>
          <span className="truncate">{name}</span>
          {entry.meta ? (
            <span className="ws-chip">
              <T>+ .meta</T>
            </span>
          ) : null}
          {junk ? (
            <span className="ws-chip" data-warn="">
              <TriangleAlertIcon className="size-2.5" />
              {junk}
            </span>
          ) : null}
        </button>
        <span className="ws-file-actions">
          {junk ? (
            <IconAct label={gt`Ignore`} disabled={busy} onClick={() => void onIgnore(entry)}>
              <EyeOffIcon />
            </IconAct>
          ) : null}
          {entry.kind === "unstaged" || entry.kind === "untracked" ? (
            <IconAct label={gt`Discard`} disabled={busy} onClick={() => void onDiscard([entry])}>
              <Undo2Icon />
            </IconAct>
          ) : null}
          {entry.kind === "staged" ? (
            <IconAct
              label={gt`Unstage`}
              disabled={busy}
              onClick={() => void onUnstage([entry.path])}
            >
              <MinusIcon />
            </IconAct>
          ) : (
            <IconAct label={gt`Stage`} disabled={busy} onClick={() => void onStage([entry.path])}>
              <PlusIcon />
            </IconAct>
          )}
        </span>
      </div>
    );
  };

  const renderNode = (node: Node, depth: number): React.ReactNode => {
    const folders = [...node.folders.values()].sort((a, b) => a.name.localeCompare(b.name));
    return (
      <>
        {folders.map((folder) => {
          // Fold a chain of single-child folders into one row, like VS Code does.
          let shown = folder;
          let label = folder.name;
          while (shown.files.length === 0 && shown.folders.size === 1 && !shown.meta) {
            shown = [...shown.folders.values()][0]!;
            label += `/${shown.name}`;
          }
          const folderKey = `${title}:${shown.path}`;
          const isOpen = !collapsed.has(folderKey);
          const inside = collect(shown);
          const first = inside[0]!;
          return (
            <div key={folderKey}>
              <div className="ws-file ws-folder" style={{ paddingLeft: 4 + depth * 12 }}>
                <button type="button" className="ws-file-main" onClick={() => toggle(folderKey)}>
                  {isOpen ? (
                    <ChevronDownIcon className="size-3" />
                  ) : (
                    <ChevronRightIcon className="size-3" />
                  )}
                  <FolderIcon className="size-3 text-muted-foreground" />
                  <span className="truncate">{label}</span>
                  {shown.meta ? (
                    <span className="ws-chip">
                      <T>+ .meta</T>
                    </span>
                  ) : null}
                  <span className="ws-count">{inside.length}</span>
                </button>
                <span className="ws-file-actions">
                  {onCommitFolder ? (
                    <IconAct
                      label={gt`Commit this folder`}
                      disabled={busy}
                      onClick={() =>
                        onCommitFolder(
                          inside.map((e) => e.path),
                          shown.path,
                        )
                      }
                    >
                      <SplitIcon />
                    </IconAct>
                  ) : null}
                  {first.kind === "untracked" || first.kind === "unstaged" ? (
                    <IconAct
                      label={gt`Discard folder`}
                      disabled={busy}
                      onClick={() => void onDiscard(inside)}
                    >
                      <Undo2Icon />
                    </IconAct>
                  ) : null}
                  {first.kind === "staged" ? (
                    <IconAct
                      label={gt`Unstage folder`}
                      disabled={busy}
                      onClick={() => void onUnstage(folderPaths(inside, shown))}
                    >
                      <MinusIcon />
                    </IconAct>
                  ) : (
                    <IconAct
                      label={gt`Stage folder`}
                      disabled={busy}
                      onClick={() => void onStage(folderPaths(inside, shown))}
                    >
                      <PlusIcon />
                    </IconAct>
                  )}
                </span>
              </div>
              {isOpen ? renderNode(shown, depth + 1) : null}
            </div>
          );
        })}
        {node.files
          .toSorted((a, b) => a.path.localeCompare(b.path))
          .map((entry) => fileRow(entry, depth))}
      </>
    );
  };

  return (
    <section className="ws-section" data-warn={warn ? "" : undefined}>
      <div className="ws-section-head">
        <button type="button" onClick={() => toggle(key)} className="flex items-center gap-1">
          {open ? <ChevronDownIcon className="size-3" /> : <ChevronRightIcon className="size-3" />}
          {warn ? <TriangleAlertIcon className="size-3" /> : null}
          {title}
          <span className="ws-count">{group.entries.length}</span>
        </button>
        <span className="flex items-center">
          {bulk.map((action) => (
            <IconAct key={action.label} label={action.label} disabled={busy} onClick={action.run}>
              {action.icon}
            </IconAct>
          ))}
        </span>
      </div>
      {open
        ? tree
          ? renderNode(root, 0)
          : group.entries
              .toSorted((a, b) => a.path.localeCompare(b.path))
              .map((entry) => fileRow(entry, 0))
        : null}
    </section>
  );
}

/** Everything under a folder, plus the folder's own .meta when it sits beside it. */
function folderPaths(inside: ReadonlyArray<Entry>, folder: Node): string[] {
  return [...inside.map((entry) => entry.path), ...(folder.meta ? [`${folder.path}.meta`] : [])];
}

function IconAct({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      size="icon-xs"
      variant="ghost"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      {children}
    </Button>
  );
}
