import {
  ArchiveRestoreIcon,
  CheckIcon,
  GitBranchIcon,
  PlusIcon,
  TagIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "../../components/ui/button";
import { PullRequestGlyph } from "../../components/pullRequest/pullRequestIcons";
import { useAsk } from "./Ask";
import { git, type RepoState } from "./gitData";
import type { GitRepo } from "./useGitRepo";
import { useGT } from "gt-react";

const GitMergeIcon = PullRequestGlyph.merged;

function Act({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Button
      size="icon-xs"
      variant="ghost"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

function Head({ title, count, children }: { title: string; count: number; children?: ReactNode }) {
  return (
    <div className="ws-section-head">
      <span className="flex items-center gap-1">
        {title}
        <span className="ws-count">{count}</span>
      </span>
      <span className="flex">{children}</span>
    </div>
  );
}

export function RefsView({ repo, state }: { repo: GitRepo; state: RepoState }) {
  const gt = useGT();
  const ask = useAsk();
  const busy = repo.busy !== null;
  const remote = state.remotes[0] ?? "origin";
  const local = state.branches.filter((branch) => !branch.remote);
  const remotes = state.branches.filter((branch) => branch.remote);

  const newBranch = async () => {
    const answer = await ask({
      title: gt`New branch`,
      note: `Starts from ${state.branch} and switches to it.`,
      fields: [{ key: "name", label: gt`Branch name`, placeholder: "feature/…" }],
      confirm: "Create and switch",
    });
    if (answer) await repo.act("New branch", git.checkoutNew(answer.name!.trim(), "HEAD"));
  };
  const newTag = async () => {
    const answer = await ask({
      title: gt`New tag`,
      note: "Tags the current commit.",
      fields: [
        { key: "name", label: gt`Tag name`, placeholder: "v1.0.0" },
        { key: "message", label: gt`Note (makes it an annotated tag)`, optional: true },
      ],
      confirm: "Create tag",
    });
    if (answer) {
      await repo.act("New tag", git.tag(answer.name!.trim(), "HEAD", answer.message ?? ""));
    }
  };
  const deleteBranch = async (name: string) => {
    const answer = await ask({
      title: gt`Delete branch ${{ name: name }}?`,
      note: "Commits only on this branch can be lost if they are not merged.",
      confirm: "Delete",
      danger: true,
    });
    if (answer) await repo.act("Delete branch", git.deleteBranch(name, true));
  };
  const deleteRemoteBranch = async (full: string) => {
    const [name, ...rest] = full.split("/");
    const answer = await ask({
      title: gt`Delete ${{ full: full }} on the server?`,
      note: "This removes the branch for everyone.",
      confirm: "Delete on server",
      danger: true,
    });
    if (answer)
      await repo.act("Delete remote branch", git.deleteRemoteBranch(name!, rest.join("/")));
  };
  const deleteRemoteTag = async (name: string) => {
    const answer = await ask({
      title: gt`Delete tag ${{ name: name }} on the server?`,
      note: "This removes the tag for everyone.",
      confirm: "Delete on server",
      danger: true,
    });
    if (answer) await repo.act("Delete remote tag", git.deleteRemoteTag(remote, name));
  };
  const dropStash = async (name: string) => {
    const answer = await ask({
      title: gt`Drop this stash?`,
      note: "The stashed changes are lost.",
      confirm: "Drop",
      danger: true,
    });
    if (answer) await repo.act("Drop stash", git.stashDrop(name));
  };

  return (
    <div className="min-h-0 flex-1 overflow-auto pb-3">
      <Head title={gt`Branches`} count={local.length}>
        <Act label={gt`New branch`} onClick={() => void newBranch()} disabled={busy}>
          <PlusIcon />
        </Act>
      </Head>
      {local.map((branch) => {
        const current = branch.name === state.branch;
        return (
          <div key={branch.name} className="ws-file" data-current={current ? "" : undefined}>
            <span className="ws-file-main cursor-default">
              {current ? (
                <CheckIcon className="size-3 text-primary" />
              ) : (
                <GitBranchIcon className="size-3" />
              )}
              <span className="truncate font-medium">{branch.name}</span>
              {branch.track ? (
                <span className="ws-chip">{branch.track.replace(/[[\]]/g, "")}</span>
              ) : null}
            </span>
            <span className="ws-file-actions">
              {current ? null : (
                <>
                  <Act
                    label={gt`Switch to this branch`}
                    disabled={busy}
                    onClick={() => void repo.act("Switch", git.checkout(branch.name))}
                  >
                    <CheckIcon />
                  </Act>
                  <Act
                    label={gt`Merge into ${{ branch: state.branch }}`}
                    disabled={busy}
                    onClick={() => void repo.act("Merge", git.merge(branch.name))}
                  >
                    <GitMergeIcon />
                  </Act>
                  <Act
                    label="Delete"
                    disabled={busy}
                    onClick={() => void deleteBranch(branch.name)}
                  >
                    <Trash2Icon />
                  </Act>
                </>
              )}
            </span>
          </div>
        );
      })}

      <Head title={gt`On the server`} count={remotes.length} />
      {remotes.map((branch) => (
        <div key={branch.name} className="ws-file">
          <span className="ws-file-main cursor-default text-muted-foreground">
            <GitBranchIcon className="size-3" />
            <span className="truncate">{branch.name}</span>
          </span>
          <span className="ws-file-actions">
            <Act
              label={gt`Check out (tracks this branch)`}
              disabled={busy}
              onClick={() =>
                void repo.act("Check out", git.checkout(branch.name.split("/").slice(1).join("/")))
              }
            >
              <CheckIcon />
            </Act>
            <Act
              label={gt`Merge into ${{ branch: state.branch }}`}
              disabled={busy}
              onClick={() => void repo.act("Merge", git.merge(branch.name))}
            >
              <GitMergeIcon />
            </Act>
            <Act
              label={gt`Delete on server`}
              disabled={busy}
              onClick={() => void deleteRemoteBranch(branch.name)}
            >
              <Trash2Icon />
            </Act>
          </span>
        </div>
      ))}

      <Head title={gt`Tags`} count={state.tags.length}>
        <Act label={gt`New tag`} onClick={() => void newTag()} disabled={busy}>
          <PlusIcon />
        </Act>
        <Act
          label={gt`Push all tags`}
          onClick={() => void repo.act("Push tags", git.pushAllTags(remote))}
          disabled={busy || state.tags.length === 0}
        >
          <UploadIcon />
        </Act>
      </Head>
      {state.tags
        .toSorted((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }))
        .map((tag) => (
          <div key={tag.name} className="ws-file">
            <span className="ws-file-main cursor-default">
              <TagIcon className="size-3" />
              <span className="truncate">{tag.name}</span>
              <span className="ws-chip font-mono">{tag.hash.slice(0, 7)}</span>
            </span>
            <span className="ws-file-actions">
              <Act
                label={gt`Push this tag`}
                disabled={busy}
                onClick={() => void repo.act("Push tag", git.pushTag(remote, tag.name))}
              >
                <UploadIcon />
              </Act>
              <Act
                label={gt`Delete here`}
                disabled={busy}
                onClick={() => void repo.act("Delete tag", git.deleteTag(tag.name))}
              >
                <Trash2Icon />
              </Act>
              <Act
                label={gt`Delete on server`}
                disabled={busy}
                onClick={() => void deleteRemoteTag(tag.name)}
              >
                <Trash2Icon className="text-destructive" />
              </Act>
            </span>
          </div>
        ))}

      <Head title={gt`Stashes`} count={state.stashes.length} />
      {state.stashes.map((stash) => (
        <div key={stash.name} className="ws-file">
          <span className="ws-file-main cursor-default">
            <ArchiveRestoreIcon className="size-3" />
            <span className="truncate">{stash.subject}</span>
          </span>
          <span className="ws-file-actions">
            <Act
              label={gt`Apply and keep`}
              disabled={busy}
              onClick={() => void repo.act("Apply stash", git.stashApply(stash.name))}
            >
              <CheckIcon />
            </Act>
            <Act
              label={gt`Pop (apply and remove)`}
              disabled={busy}
              onClick={() => void repo.act("Pop stash", git.stashPop(stash.name))}
            >
              <ArchiveRestoreIcon />
            </Act>
            <Act label={gt`Drop`} disabled={busy} onClick={() => void dropStash(stash.name)}>
              <Trash2Icon />
            </Act>
          </span>
        </div>
      ))}
    </div>
  );
}
