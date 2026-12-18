import { T, useGT } from "gt-react";
import { ClipboardCopyIcon, MinusIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../../components/ui/dialog";
import { toastManager } from "../../components/ui/toast";
import { COMMIT_TYPES, scopesFrom } from "./commitStyle";
import { git, type Change, type RepoState } from "./gitData";
import type { GitRepo } from "./useGitRepo";

interface Group {
  key: string;
  recursive: boolean;
  paths: string[];
}

interface Edit {
  type?: string;
  scope?: string;
  detail: string;
}

const LONG_DASH = String.fromCharCode(0x2014);
const GENERIC = new Set([
  "src",
  "app",
  "apps",
  "web",
  "components",
  "packages",
  "assets",
  "scripts",
  "lib",
]);

/** Which group a changed path belongs to, folding a folder's .meta into the folder. */
function groupKey(
  path: string,
  depth: number,
  known: ReadonlySet<string>,
  all: ReadonlyArray<Change>,
) {
  let target = path;
  if (path.endsWith(".meta") && !known.has(path.slice(0, -5))) {
    const folder = path.slice(0, -5);
    target = all.some((change) => change.path.startsWith(`${folder}/`)) ? `${folder}/x` : folder;
  } else if (path.endsWith(".meta")) {
    target = path.slice(0, -5);
  }
  const parts = target.split("/").slice(0, -1);
  if (parts.length === 0) return { key: "(top level)", recursive: false };
  return { key: parts.slice(0, depth).join("/"), recursive: parts.length >= depth };
}

function guessType(paths: ReadonlyArray<string>): string {
  if (paths.every((path) => /\.(md|txt)$/i.test(path))) return "docs";
  if (paths.every((path) => /(test|spec)\./i.test(path))) return "test";
  if (paths.every((path) => /\.(png|jpg|psd|fbx|wav|mp3|ogg)(\.meta)?$/i.test(path))) return "art";
  return "feat";
}

function guessScope(key: string): string {
  const parts = key.split("/").filter((part) => !GENERIC.has(part.toLowerCase()));
  return (parts.at(-1) ?? "").toLowerCase().replace(/[^a-z0-9-]+/g, "-");
}

function compose(edit: Edit | undefined, type: string, scope: string): string {
  const detail = (edit?.detail ?? "").trim();
  if (!detail) return "";
  return `${type}${scope ? `(${scope})` : ""}: ${detail}`;
}

/** One commit per feature: pick a type and scope for each group of files, then commit them all. */
export function CommitByFeature({
  open,
  onClose,
  state,
  junk,
  repo,
}: {
  open: boolean;
  onClose: () => void;
  state: RepoState;
  junk: ReadonlyArray<string>;
  repo: GitRepo;
}) {
  const gt = useGT();
  const [picked, setPicked] = useState<number | null>(null);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const known = new Set(state.changes.map((change) => change.path));
  const groupsAt = (at: number) => {
    const map = new Map<string, Group>();
    for (const change of state.changes) {
      if (junk.includes(change.path)) continue;
      const { key, recursive } = groupKey(change.path, at, known, state.changes);
      const slot = map.get(key) ?? { key, recursive, paths: [] };
      slot.paths.push(change.path);
      map.set(key, slot);
    }
    return [...map.values()].toSorted((a, b) => b.paths.length - a.paths.length);
  };
  // Start at the shallowest depth that splits the changes into a few groups.
  const autoDepth = [1, 2, 3, 4, 5].find((at) => groupsAt(at).length >= 3) ?? 4;
  const depth = picked ?? autoDepth;
  const setDepth = (update: (value: number) => number) => setPicked(update(depth));
  const groups = groupsAt(depth);
  const scopes = scopesFrom(state.commits.map((commit) => commit.subject)).slice(0, 40);

  const rows = groups.map((group) => {
    const edit = edits[group.key];
    const type = edit?.type ?? guessType(group.paths);
    const scope = edit?.scope ?? guessScope(group.key);
    return { group, type, scope, message: compose(edit, type, scope) };
  });
  const chosen = rows.filter((row) => row.message);
  const patch = (key: string, next: Partial<Edit>) =>
    setEdits((current) => ({ ...current, [key]: { detail: "", ...current[key], ...next } }));

  const run = async (andPush: boolean) => {
    const script = chosen
      .map(({ group, message }) => {
        const specs = group.recursive
          ? [`${group.key}/`, ...(known.has(`${group.key}.meta`) ? [`${group.key}.meta`] : [])]
          : group.paths;
        return git.commitOnly(message, specs);
      })
      .concat(andPush ? [git.push(state, false)] : [])
      .join("\n");
    const result = await repo.act(
      andPush ? gt`Commit ${{ n: chosen.length }} and push` : gt`Commit ${{ n: chosen.length }}`,
      script,
    );
    if (result?.code === 0) {
      setEdits({});
      onClose();
    }
  };
  const copyPrompt = async () => {
    const list = groups.map((group) => `- ${group.key} (${group.paths.length} files)`).join("\n");
    await navigator.clipboard.writeText(
      `Write one commit message per group below, as "type(scope): detail". ` +
        `Types: ${COMMIT_TYPES.join(", ")}. Scopes in use here: ${scopes.slice(0, 12).join(", ")}. ` +
        `Keep the detail short, plain words, no em dashes.\n\n${list}`,
    );
    toastManager.add({ type: "success", title: gt`Prompt copied` });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPopup className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            <T>Commit by feature</T>
          </DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <p className="mb-2 text-sm text-muted-foreground">
            <T>
              One commit per group. Write what changed for each one you want; the rest stay
              uncommitted.
            </T>
          </p>
          <div className="ws-cbf-depth">
            <T>Group by the first</T>
            <Button
              size="icon-xs"
              variant="outline"
              aria-label={gt`Fewer folders`}
              onClick={() => setDepth((d) => Math.max(1, d - 1))}
            >
              <MinusIcon />
            </Button>
            <b>{depth}</b>
            <Button
              size="icon-xs"
              variant="outline"
              aria-label={gt`More folders`}
              onClick={() => setDepth((d) => Math.min(6, d + 1))}
            >
              <PlusIcon />
            </Button>
            <T>folders of each path</T>
          </div>
          <datalist id="ws-cbf-scopes">
            {scopes.map((scope) => (
              <option key={scope} value={scope} />
            ))}
          </datalist>
          <div className="ws-cbf-list">
            {rows.map(({ group, type, scope, message }) => (
              <div key={group.key} className="ws-cbf-row" data-on={message ? "" : undefined}>
                <div className="ws-cbf-head">
                  <span className="ws-cbf-key">{group.key}</span>
                  <span className="ws-count">{group.paths.length}</span>
                </div>
                <div className="ws-cbf-fields">
                  <select
                    className="ws-ct ws-cbf-type"
                    data-type={type}
                    value={type}
                    aria-label={gt`Type`}
                    onChange={(event) => patch(group.key, { type: event.target.value })}
                  >
                    {COMMIT_TYPES.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  <input
                    className="ws-cbf-scope"
                    list="ws-cbf-scopes"
                    value={scope}
                    placeholder={gt`scope`}
                    aria-label={gt`Scope`}
                    onChange={(event) => patch(group.key, { scope: event.target.value })}
                  />
                  <input
                    className="ws-cbf-detail"
                    value={edits[group.key]?.detail ?? ""}
                    placeholder={gt`what changed`}
                    aria-label={gt`What changed`}
                    onChange={(event) => patch(group.key, { detail: event.target.value })}
                  />
                </div>
                {message && (message.length > 72 || message.includes(LONG_DASH)) ? (
                  <p className="ws-cbf-warn">
                    {message.includes(LONG_DASH) ? (
                      <T>Avoid the long dash.</T>
                    ) : (
                      <T>Long for a subject line.</T>
                    )}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button variant="ghost" className="mr-auto" onClick={() => void copyPrompt()}>
            <ClipboardCopyIcon />
            <T>Copy a prompt for a chat</T>
          </Button>
          <Button variant="ghost" onClick={onClose}>
            <T>Cancel</T>
          </Button>
          <Button
            variant="outline"
            disabled={chosen.length === 0 || repo.busy !== null}
            onClick={() => void run(false)}
          >
            {gt`Commit ${{ n: chosen.length || "" }}`}
          </Button>
          <Button
            disabled={chosen.length === 0 || repo.busy !== null}
            onClick={() => void run(true)}
          >
            {gt`Commit ${{ n: chosen.length || "" }} and push`}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
