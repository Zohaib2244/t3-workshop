import { CopyIcon, GitBranchPlusIcon, GitCommitHorizontalIcon, GitMergeIcon, TagIcon, Undo2Icon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "../../components/ui/button";
import { useAsk } from "./Ask";
import { git, parseCommitDetail, statusLabel, type CommitDetail as Detail, type RepoState } from "./gitData";
import { relativeTime } from "./GraphView";
import type { GitRepo } from "./useGitRepo";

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
  const ask = useAsk();
  const [detail, setDetail] = useState<Detail | null>(null);
  const busy = repo.busy !== null;
  const { read } = repo;

  useEffect(() => {
    let cancelled = false;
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
      title: "New branch here",
      fields: [{ key: "name", label: "Branch name" }],
      confirm: "Create and switch",
    });
    if (answer) await repo.act("New branch", git.checkoutNew(answer.name!.trim(), hash));
  };
  const tagHere = async () => {
    const answer = await ask({
      title: "Tag this commit",
      fields: [
        { key: "name", label: "Tag name", placeholder: "v1.0.0" },
        { key: "message", label: "Note (makes it an annotated tag)", optional: true },
      ],
      confirm: "Create tag",
    });
    if (answer) await repo.act("Tag", git.tag(answer.name!.trim(), hash, answer.message ?? ""));
  };
  const reset = async (mode: "soft" | "mixed" | "hard") => {
    const answer = await ask({
      title: `Reset ${state.branch} to ${hash.slice(0, 7)}?`,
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
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="font-mono">{hash.slice(0, 10)}</span>
          {commit ? (
            <span>
              {commit.author} · {relativeTime(commit.time)} ago
            </span>
          ) : null}
          <button
            type="button"
            className="ml-auto"
            aria-label="Copy hash"
            title="Copy full hash"
            onClick={() => void navigator.clipboard.writeText(hash)}
          >
            <CopyIcon className="size-3" />
          </button>
        </div>
        <div className="whitespace-pre-wrap text-sm font-medium">{detail?.message ?? commit?.subject}</div>
        <div className="flex flex-wrap gap-1 pt-1">
          <Button size="xs" variant="outline" disabled={busy || isHead} onClick={() => void repo.act("Check out", git.checkout(hash))}>
            <GitCommitHorizontalIcon />
            Check out
          </Button>
          <Button size="xs" variant="outline" disabled={busy} onClick={() => void branchHere()}>
            <GitBranchPlusIcon />
            Branch
          </Button>
          <Button size="xs" variant="outline" disabled={busy} onClick={() => void tagHere()}>
            <TagIcon />
            Tag
          </Button>
          <Button size="xs" variant="outline" disabled={busy || isHead} onClick={() => void repo.act("Merge", git.merge(hash))}>
            <GitMergeIcon />
            Merge here
          </Button>
          <Button size="xs" variant="outline" disabled={busy || isHead} onClick={() => void repo.act("Cherry-pick", git.cherryPick(hash))}>
            Cherry-pick
          </Button>
          <Button size="xs" variant="outline" disabled={busy} onClick={() => void repo.act("Revert", git.revert(hash))}>
            <Undo2Icon />
            Revert
          </Button>
          <Button size="xs" variant="ghost-destructive" disabled={busy || isHead} onClick={() => void reset("mixed")}>
            Reset…
          </Button>
          <Button size="xs" variant="ghost-destructive" disabled={busy || isHead} onClick={() => void reset("hard")}>
            Hard reset…
          </Button>
        </div>
      </div>
      <div className="p-1">
        {detail === null ? (
          <div className="p-3 text-xs text-muted-foreground">Loading…</div>
        ) : (
          detail.files.map((file) => (
            <div key={file.path} className="ws-file">
              <button type="button" className="ws-file-main" title={file.path} onClick={() => onOpenFile(hash, file.path)}>
                <span className="ws-letter" data-l={file.status} title={statusLabel(file.status)}>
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
