import {
  CopyIcon,
  GitBranchPlusIcon,
  GitCommitHorizontalIcon,
  TagIcon,
  Undo2Icon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "../../components/ui/button";
import { PullRequestGlyph } from "../../components/pullRequest/pullRequestIcons";
import { useAsk } from "./Ask";
import {
  git,
  parseCommitDetail,
  statusLabel,
  type CommitDetail as Detail,
  type RepoState,
} from "./gitData";
import { relativeTime } from "./GraphView";
import type { GitRepo } from "./useGitRepo";
import { T, useGT } from "gt-react";

const GitMergeIcon = PullRequestGlyph.merged;

export function CommitDetail({
  repo,
  state,
  hash,
  onOpenFile,
}: {
  repo: GitRepo;
  state: RepoState;
  hash: string;
  onOpenFile: (hash: string, path: string) => void;
}) {
  const gt = useGT();
  const ask = useAsk();
  const [detail, setDetail] = useState<Detail | null>(null);
  const busy = repo.busy !== null;
  const { read } = repo;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- loads the commit through the hidden terminal and drops a stale answer.
  useEffect(() => {
    let cancelled = false;
    // oxlint-disable-next-line react/set-state-in-effect -- clears the old commit before the new one loads.
    setDetail(null);
    void read(git.commitDetail(hash)).then((result) => {
      if (!cancelled) setDetail(parseCommitDetail(result.out));
    });
    return () => {
      cancelled = true;
    };
  }, [hash, read]);

  const commit = state.commits.find((candidate) => candidate.hash === hash);
  const isHead = hash === state.head;

  const branchHere = async () => {
    const answer = await ask({
      title: gt`New branch here`,
      fields: [{ key: "name", label: gt`Branch name` }],
      confirm: "Create and switch",
    });
    if (answer) await repo.act("New branch", git.checkoutNew(answer.name!.trim(), hash));
  };
  const tagHere = async () => {
    const answer = await ask({
      title: gt`Tag this commit`,
      fields: [
        { key: "name", label: gt`Tag name`, placeholder: "v1.0.0" },
        { key: "message", label: gt`Note (makes it an annotated tag)`, optional: true },
      ],
      confirm: "Create tag",
    });
    if (answer) await repo.act("Tag", git.tag(answer.name!.trim(), hash, answer.message ?? ""));
  };
  const reset = async (mode: "soft" | "mixed" | "hard") => {
    const answer = await ask({
      title: gt`Reset ${{ branch: state.branch }} to ${{ slice: hash.slice(0, 7) }}?`,
      note:
        mode === "hard"
          ? "Hard reset: every uncommitted change and every commit after this one is thrown away."
          : mode === "mixed"
            ? "Commits after this one are undone; their changes stay in your folder, unstaged."
            : "Commits after this one are undone; their changes stay staged.",
      confirm: `Reset (${mode})`,
      danger: true,
    });
    if (answer) await repo.act("Reset", git.reset(hash, mode));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto">
      <div className="space-y-1 border-b border-border/60 p-3">
        <div className="flex items-center gap-2 text-2xs text-muted-foreground">
          <span className="font-mono">{hash.slice(0, 10)}</span>
          {commit ? (
            <span>
              {commit.author} · {relativeTime(commit.time)} ago
            </span>
          ) : null}
          <button
            type="button"
            className="ml-auto"
            aria-label={gt`Copy hash`}
            onClick={() => void navigator.clipboard.writeText(hash)}
          >
            <CopyIcon className="size-3" />
          </button>
        </div>
        <div className="whitespace-pre-wrap text-sm font-medium">
          {detail?.message ?? commit?.subject}
        </div>
        <div className="flex flex-wrap gap-1 pt-1">
          <Button
            size="xs"
            variant="outline"
            disabled={busy || isHead}
            onClick={() => void repo.act("Check out", git.checkout(hash))}
          >
            <GitCommitHorizontalIcon />
            <T>Check out</T>
          </Button>
          <Button size="xs" variant="outline" disabled={busy} onClick={() => void branchHere()}>
            <GitBranchPlusIcon />
            <T>Branch</T>
          </Button>
          <Button size="xs" variant="outline" disabled={busy} onClick={() => void tagHere()}>
            <TagIcon />
            <T>Tag</T>
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={busy || isHead}
            onClick={() => void repo.act("Merge", git.merge(hash))}
          >
            <GitMergeIcon />
            <T>Merge here</T>
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={busy || isHead}
            onClick={() => void repo.act("Cherry-pick", git.cherryPick(hash))}
          >
            <T>Cherry-pick</T>
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={busy}
            onClick={() => void repo.act("Revert", git.revert(hash))}
          >
            <Undo2Icon />
            <T>Revert</T>
          </Button>
          <Button
            size="xs"
            variant="ghost-destructive"
            disabled={busy || isHead}
            onClick={() => void reset("mixed")}
          >
            <T>Reset…</T>
          </Button>
          <Button
            size="xs"
            variant="ghost-destructive"
            disabled={busy || isHead}
            onClick={() => void reset("hard")}
          >
            <T>Hard reset…</T>
          </Button>
        </div>
      </div>
      <div className="p-1">
        {detail === null ? (
          <div className="p-3 text-xs text-muted-foreground">
            <T>Loading…</T>
          </div>
        ) : (
          detail.files.map((file) => (
            <div key={file.path} className="ws-file">
              <button
                type="button"
                className="ws-file-main"
                onClick={() => onOpenFile(hash, file.path)}
              >
                <span
                  className="ws-letter"
                  data-l={file.status}
                  role="img"
                  aria-label={statusLabel(file.status)}
                >
                  {file.status}
                </span>
                <span className="truncate">{file.path}</span>
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
