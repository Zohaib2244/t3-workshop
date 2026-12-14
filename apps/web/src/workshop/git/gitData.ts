import { shellQuote } from "./gitExec";

/* ------------------------------------------------------------------ types */

export interface Commit {
  readonly hash: string;
  readonly parents: ReadonlyArray<string>;
  readonly author: string;
  readonly email: string;
  readonly time: number;
  /** Branch, tag and HEAD labels pointing here, as git prints them. */
  readonly refs: ReadonlyArray<Ref>;
  readonly subject: string;
}

export interface Ref {
  readonly kind: "head" | "branch" | "remote" | "tag";
  readonly name: string;
}

export interface Change {
  readonly path: string;
  readonly from?: string | undefined;
  /** Status letter in the index ("." when untouched). */
  readonly index: string;
  /** Status letter in the working tree ("." when untouched). */
  readonly tree: string;
  readonly untracked: boolean;
  readonly conflict: boolean;
}

export interface Branch {
  readonly name: string;
  readonly remote: boolean;
  readonly hash: string;
  readonly upstream: string;
  readonly track: string;
}

export interface TagInfo {
  readonly name: string;
  readonly hash: string;
}

export interface Stash {
  readonly name: string;
  readonly subject: string;
  readonly time: number;
}

export interface RepoState {
  readonly root: string;
  readonly branch: string;
  readonly detached: boolean;
  readonly head: string;
  readonly upstream: string;
  readonly ahead: number;
  readonly behind: number;
  readonly changes: ReadonlyArray<Change>;
  readonly commits: ReadonlyArray<Commit>;
  readonly branches: ReadonlyArray<Branch>;
  readonly tags: ReadonlyArray<TagInfo>;
  readonly stashes: ReadonlyArray<Stash>;
  readonly remotes: ReadonlyArray<string>;
  readonly merging: boolean;
}

/* ---------------------------------------------------------------- scripts */

export function loadScript(limit: number): string {
  return `
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || { printf '\\n@@NOREPO\\n'; exit 0; }
printf '\\n@@ROOT\\n'; git rev-parse --show-toplevel
printf '\\n@@GITDIR\\n'; git rev-parse --git-dir
printf '\\n@@STATUS\\n'; GIT_OPTIONAL_LOCKS=0 git -c core.quotepath=off status --porcelain=v2 --branch -z --untracked-files=all
printf '\\n@@LOG\\n'; git log --branches --remotes --tags HEAD --topo-order -n ${limit} --format='%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%D%x1f%s%x1e' 2>/dev/null
printf '\\n@@REFS\\n'; git for-each-ref --format='%(refname)%1f%(objectname)%1f%(*objectname)%1f%(upstream:short)%1f%(upstream:track)%1e' refs/heads refs/remotes refs/tags
printf '\\n@@STASH\\n'; git stash list --format='%gd%x1f%s%x1f%at%x1e'
printf '\\n@@REMOTES\\n'; git remote
printf '\\n@@MERGE\\n'; [ -f "$(git rev-parse --git-dir)/MERGE_HEAD" ] && echo yes || echo no
`;
}

/* ---------------------------------------------------------------- parsing */

function sections(out: string): Map<string, string> {
  const result = new Map<string, string>();
  const pattern = /(?:^|\n)@@([A-Z]+)\n/g;
  const marks: Array<{ name: string; start: number; end: number }> = [];
  for (let match = pattern.exec(out); match; match = pattern.exec(out)) {
    marks.push({ name: match[1]!, start: match.index, end: match.index + match[0].length });
  }
  marks.forEach((mark, index) => {
    result.set(mark.name, out.slice(mark.end, marks[index + 1]?.start ?? out.length));
  });
  return result;
}

function parseRefLabels(decorations: string): Ref[] {
  if (!decorations.trim()) return [];
  const refs: Ref[] = [];
  for (const part of decorations.split(", ")) {
    const label = part.trim();
    if (label.startsWith("HEAD -> ")) {
      refs.push({ kind: "head", name: label.slice(8) });
    } else if (label === "HEAD") {
      refs.push({ kind: "head", name: "HEAD" });
    } else if (label.startsWith("tag: ")) {
      refs.push({ kind: "tag", name: label.slice(5) });
    } else if (label.includes("/") && !label.startsWith("refs/")) {
      // Remote branches print as origin/main; a local branch can contain a slash too, and the
      // branch list below tells them apart.
      refs.push({ kind: "remote", name: label });
    } else {
      refs.push({ kind: "branch", name: label });
    }
  }
  return refs;
}

export function parseRepo(out: string): RepoState | null {
  const parts = sections(out);
  if (parts.has("NOREPO") || !parts.has("ROOT")) return null;

  const branches: Branch[] = [];
  const tags: TagInfo[] = [];
  for (const record of (parts.get("REFS") ?? "").split("\x1e")) {
    const [refname, hash, peeled, upstream, track] = record.trim().split("\x1f");
    if (!refname || !hash) continue;
    if (refname.startsWith("refs/heads/")) {
      branches.push({
        name: refname.slice(11),
        remote: false,
        hash,
        upstream: upstream ?? "",
        track: track ?? "",
      });
    } else if (refname.startsWith("refs/remotes/")) {
      const name = refname.slice(13);
      if (!name.endsWith("/HEAD")) {
        branches.push({ name, remote: true, hash, upstream: "", track: "" });
      }
    } else if (refname.startsWith("refs/tags/")) {
      tags.push({ name: refname.slice(10), hash: peeled || hash });
    }
  }
  const localNames = new Set(branches.filter((branch) => !branch.remote).map((b) => b.name));

  const changes: Change[] = [];
  let branch = "";
  let head = "";
  let upstream = "";
  let ahead = 0;
  let behind = 0;
  const entries = (parts.get("STATUS") ?? "").split("\0");
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]!;
    if (!entry) continue;
    if (entry.startsWith("# branch.head ")) branch = entry.slice(14).trim();
    else if (entry.startsWith("# branch.oid ")) head = entry.slice(13).trim();
    else if (entry.startsWith("# branch.upstream ")) upstream = entry.slice(18).trim();
    else if (entry.startsWith("# branch.ab ")) {
      const match = /\+(\d+) -(\d+)/.exec(entry);
      ahead = match ? Number(match[1]) : 0;
      behind = match ? Number(match[2]) : 0;
    } else if (entry.startsWith("1 ")) {
      const fields = entry.split(" ");
      const xy = fields[1] ?? "..";
      changes.push({
        path: fields.slice(8).join(" "),
        index: xy[0] ?? ".",
        tree: xy[1] ?? ".",
        untracked: false,
        conflict: false,
      });
    } else if (entry.startsWith("2 ")) {
      const fields = entry.split(" ");
      const xy = fields[1] ?? "..";
      changes.push({
        path: fields.slice(9).join(" "),
        from: entries[index + 1],
        index: xy[0] ?? ".",
        tree: xy[1] ?? ".",
        untracked: false,
        conflict: false,
      });
      index += 1;
    } else if (entry.startsWith("u ")) {
      const fields = entry.split(" ");
      changes.push({
        path: fields.slice(10).join(" "),
        index: "U",
        tree: "U",
        untracked: false,
        conflict: true,
      });
    } else if (entry.startsWith("? ")) {
      changes.push({ path: entry.slice(2), index: ".", tree: "?", untracked: true, conflict: false });
    }
  }

  const commits: Commit[] = [];
  for (const record of (parts.get("LOG") ?? "").split("\x1e")) {
    const text = record.replace(/^\n/, "");
    if (!text) continue;
    const [hash, parentText, author, email, time, decorations, subject] = text.split("\x1f");
    if (!hash) continue;
    commits.push({
      hash,
      parents: parentText ? parentText.split(" ") : [],
      author: author ?? "",
      email: email ?? "",
      time: Number(time) || 0,
      refs: parseRefLabels(decorations ?? "").map((ref) =>
        ref.kind === "remote" && localNames.has(ref.name) ? { kind: "branch", name: ref.name } : ref,
      ),
      subject: subject ?? "",
    });
  }

  const stashes: Stash[] = [];
  for (const record of (parts.get("STASH") ?? "").split("\x1e")) {
    const [name, subject, time] = record.trim().split("\x1f");
    if (name && subject !== undefined) stashes.push({ name, subject, time: Number(time) || 0 });
  }

  return {
    root: (parts.get("ROOT") ?? "").trim(),
    branch,
    detached: branch === "(detached)",
    head,
    upstream,
    ahead,
    behind,
    changes,
    commits,
    branches,
    tags,
    stashes,
    remotes: (parts.get("REMOTES") ?? "").split("\n").filter(Boolean),
    merging: (parts.get("MERGE") ?? "").trim() === "yes",
  };
}

/* ------------------------------------------------------------------ graph */

export const GRAPH_COLORS = [
  "#e8a33d",
  "#4fb3a9",
  "#d86a5a",
  "#8f9ee8",
  "#9bcf5a",
  "#d68fc8",
  "#5ab0e0",
  "#c9b458",
];

export interface GraphLine {
  readonly col: number;
  readonly color: number;
}

export interface GraphRow {
  readonly commit: Commit;
  readonly col: number;
  readonly color: number;
  /** Lanes that run straight through this row. */
  readonly through: ReadonlyArray<GraphLine>;
  /** Lanes that end at this commit, coming from above. */
  readonly ins: ReadonlyArray<GraphLine>;
  /** Lanes that leave this commit downwards (first parent, then merge parents). */
  readonly outs: ReadonlyArray<GraphLine>;
}

export interface GraphLayout {
  readonly rows: ReadonlyArray<GraphRow>;
  readonly width: number;
}

export function layoutGraph(commits: ReadonlyArray<Commit>): GraphLayout {
  type Lane = { hash: string; color: number } | null;
  let lanes: Lane[] = [];
  let nextColor = 0;
  let width = 1;
  const rows: GraphRow[] = [];

  for (const commit of commits) {
    const matching = lanes.flatMap((lane, index) => (lane?.hash === commit.hash ? [index] : []));
    let col = matching[0] ?? -1;
    let color: number;
    if (col === -1) {
      col = lanes.findIndex((lane) => lane === null);
      if (col === -1) col = lanes.length;
      color = nextColor++ % GRAPH_COLORS.length;
    } else {
      color = lanes[col]!.color;
    }

    const ins = matching.map((index) => ({ col: index, color: lanes[index]!.color }));
    const through: GraphLine[] = [];
    lanes.forEach((lane, index) => {
      if (lane && lane.hash !== commit.hash) through.push({ col: index, color: lane.color });
    });

    const next = lanes.slice();
    while (next.length <= col) next.push(null);
    for (const index of matching) next[index] = null;
    const outs: GraphLine[] = [];
    commit.parents.forEach((parent, parentIndex) => {
      const existing = next.findIndex((lane) => lane?.hash === parent);
      if (existing !== -1) {
        outs.push({ col: existing, color: next[existing]!.color });
        return;
      }
      let target: number;
      let laneColor: number;
      if (parentIndex === 0) {
        target = col;
        laneColor = color;
      } else {
        target = next.findIndex((lane) => lane === null);
        if (target === -1) target = next.length;
        laneColor = nextColor++ % GRAPH_COLORS.length;
      }
      next[target] = { hash: parent, color: laneColor };
      outs.push({ col: target, color: laneColor });
    });
    while (next.length > 0 && next[next.length - 1] === null) next.pop();
    lanes = next;

    width = Math.max(
      width,
      col + 1,
      ...ins.map((line) => line.col + 1),
      ...outs.map((line) => line.col + 1),
      ...through.map((line) => line.col + 1),
    );
    rows.push({ commit, col, color, through, ins, outs });
  }
  return { rows, width };
}

/* ------------------------------------------------------------ Unity helpers */

const JUNK: ReadonlyArray<[RegExp, string]> = [
  [/(^|\/)dump_syms[^/]*$/i, "a crash-symbol dump"],
  [/(^|\/)\.DS_Store$/, "a macOS folder file"],
  [/\.(apk|aab|ipa)$/i, "a built app"],
  [/\.(hprof|pdb|dmp)$/i, "a debug dump"],
  [/(^|\/)(Library|Temp|Logs|obj|Obj|UserSettings)\//, "a generated folder"],
  [/\.(log|tmp|swp)$/i, "a log or temp file"],
  [/(^|\/)(Thumbs\.db|\.idea\/)/, "an editor file"],
];

export function junkReason(path: string): string | null {
  for (const [pattern, reason] of JUNK) if (pattern.test(path)) return reason;
  return null;
}

/** A Unity asset and its .meta live and die together; this finds the other half in a list. */
export function metaCounterpart(path: string, all: ReadonlySet<string>): string | null {
  const other = path.endsWith(".meta") ? path.slice(0, -5) : `${path}.meta`;
  return all.has(other) ? other : null;
}

export function withMetaPairs(
  paths: ReadonlyArray<string>,
  changes: ReadonlyArray<Change>,
  enabled: boolean,
): string[] {
  const known = new Set(changes.map((change) => change.path));
  const result = new Set(paths);
  if (enabled) {
    for (const path of paths) {
      const other = metaCounterpart(path, known);
      if (other) result.add(other);
    }
  }
  return [...result];
}

/* ---------------------------------------------------------------- commands */

const q = shellQuote;

function b64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export const git = {
  stage: (paths: ReadonlyArray<string>) => `git add -A -- ${paths.map(q).join(" ")}`,
  unstage: (paths: ReadonlyArray<string>) =>
    `git reset -q -- ${paths.map(q).join(" ")} 2>/dev/null || git rm -q --cached -r -- ${paths.map(q).join(" ")}`,
  stageAll: () => "git add -A",
  unstageAll: () => "git reset -q",
  discardTracked: (paths: ReadonlyArray<string>) =>
    `git checkout HEAD -- ${paths.map(q).join(" ")}`,
  discardUntracked: (paths: ReadonlyArray<string>) => `git clean -f -d -q -- ${paths.map(q).join(" ")}`,
  commit: (message: string, amend: boolean) =>
    `msg=$(printf %s ${q(b64(message))} | base64 -d)\ngit commit ${amend ? "--amend " : ""}-m "$msg"`,
  /** Commits just these paths; anything else already staged stays staged. */
  commitOnly: (message: string, specs: ReadonlyArray<string>) =>
    `msg=$(printf %s ${q(b64(message))} | base64 -d)\ngit add -A -- ${specs.map(q).join(" ")} && git commit -m "$msg" -- ${specs.map(q).join(" ")}`,
  push: (state: Pick<RepoState, "upstream" | "remotes">, force: boolean) =>
    state.upstream
      ? `git push ${force ? "--force-with-lease " : ""}`
      : `git push ${force ? "--force-with-lease " : ""}-u ${q(state.remotes[0] ?? "origin")} HEAD`,
  pull: () => "git pull --no-edit",
  fetch: () => "git fetch --all --prune --tags",
  checkout: (ref: string) => `git checkout ${q(ref)}`,
  checkoutNew: (name: string, from: string) => `git checkout -b ${q(name)} ${q(from)}`,
  deleteBranch: (name: string, force: boolean) => `git branch ${force ? "-D" : "-d"} ${q(name)}`,
  deleteRemoteBranch: (remote: string, name: string) =>
    `git push ${q(remote)} --delete ${q(name)}`,
  merge: (ref: string) => `git merge --no-edit ${q(ref)}`,
  mergeAbort: () => "git merge --abort",
  cherryPick: (hash: string) => `git cherry-pick ${q(hash)}`,
  revert: (hash: string) => `git revert --no-edit ${q(hash)}`,
  reset: (hash: string, mode: "soft" | "mixed" | "hard") => `git reset --${mode} ${q(hash)}`,
  tag: (name: string, hash: string, message: string) =>
    message.trim()
      ? `msg=$(printf %s ${q(b64(message))} | base64 -d)\ngit tag -a ${q(name)} ${q(hash)} -m "$msg"`
      : `git tag ${q(name)} ${q(hash)}`,
  deleteTag: (name: string) => `git tag -d ${q(name)}`,
  pushTag: (remote: string, name: string) => `git push ${q(remote)} ${q(`refs/tags/${name}`)}`,
  pushAllTags: (remote: string) => `git push ${q(remote)} --tags`,
  deleteRemoteTag: (remote: string, name: string) => `git push ${q(remote)} :${q(`refs/tags/${name}`)}`,
  stashPush: (message: string, untracked: boolean) =>
    `git stash push ${untracked ? "-u " : ""}${message.trim() ? `-m ${q(message.trim())}` : ""}`,
  stashPop: (name: string) => `git stash pop ${q(name)}`,
  stashApply: (name: string) => `git stash apply ${q(name)}`,
  stashDrop: (name: string) => `git stash drop ${q(name)}`,
  ignore: (pattern: string) =>
    `printf '\\n%s\\n' ${q(pattern)} >> .gitignore && git rm -r -q --cached --ignore-unmatch -- ${q(pattern)} 2>/dev/null; true`,
  fileDiff: (path: string, kind: "staged" | "unstaged" | "untracked") =>
    kind === "untracked"
      ? `git diff --no-index --no-color -- /dev/null ${q(path)}; true`
      : `git diff --no-color ${kind === "staged" ? "--cached " : ""}-- ${q(path)}`,
  commitDetail: (hash: string) =>
    `git show -m --first-parent --no-color --format='%H%x1f%an <%ae>%x1f%at%x1f%B%x1e' --name-status ${q(hash)}`,
  commitFileDiff: (hash: string, path: string) =>
    `git show -m --first-parent --no-color --format= ${q(hash)} -- ${q(path)}`,
};

export interface CommitDetail {
  readonly hash: string;
  readonly author: string;
  readonly time: number;
  readonly message: string;
  readonly files: ReadonlyArray<{ readonly status: string; readonly path: string }>;
}

export function parseCommitDetail(out: string): CommitDetail | null {
  const [head, rest = ""] = out.split("\x1e");
  const [hash, author, time, ...message] = (head ?? "").split("\x1f");
  if (!hash) return null;
  const files = rest
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [status = "", ...path] = line.split("\t");
      return { status: status[0] ?? "M", path: path[path.length - 1] ?? "" };
    });
  return {
    hash,
    author: author ?? "",
    time: Number(time) || 0,
    message: message.join("\x1f").trim(),
    files,
  };
}

/** What a change shows as, in words. */
export function statusLabel(letter: string): string {
  switch (letter) {
    case "M":
      return "modified";
    case "A":
      return "added";
    case "D":
      return "deleted";
    case "R":
      return "renamed";
    case "C":
      return "copied";
    case "T":
      return "type changed";
    case "U":
      return "conflict";
    case "?":
      return "new";
    default:
      return "";
  }
}
