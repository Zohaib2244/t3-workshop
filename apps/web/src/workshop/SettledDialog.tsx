import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import type { OlderSettledScope } from "@t3tools/client-runtime/state/threads";
import type { EnvironmentId, ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { ArchiveRestoreIcon } from "lucide-react";
import { useState } from "react";

import { ProjectFavicon } from "../components/ProjectFavicon";
import { Button } from "../components/ui/button";
import { Dialog, DialogPopup, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { useOlderSettledShelf, useOlderSettledShelfGrowth } from "../state/olderSettledShelf";
import { formatRelativeTimeLabel } from "../timestampFormat";

const PAGE = 50;

interface SettledProps {
  /** Settled threads this client holds, newest first. Older ones load while the list is open. */
  threads: ReadonlyArray<EnvironmentThreadShell>;
  scopes: ReadonlyArray<OlderSettledScope>;
  total: number;
  projectByKey: ReadonlyMap<string, EnvironmentProject>;
  environmentLabelById: ReadonlyMap<EnvironmentId, string>;
  onOpen: (threadRef: ScopedThreadRef) => void;
  onRestore: (threadRef: ScopedThreadRef) => void;
}

/** Every settled thread on its own sheet, so the sidebar only carries the count. */
export function SettledDialog({
  open,
  onClose,
  ...props
}: SettledProps & { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPopup className="max-w-2xl">
        {open ? <SettledList {...props} onClose={onClose} /> : null}
      </DialogPopup>
    </Dialog>
  );
}

function SettledList({
  threads,
  scopes,
  total,
  projectByKey,
  environmentLabelById,
  onOpen,
  onRestore,
  onClose,
}: SettledProps & { onClose: () => void }) {
  const gt = useGT();
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(PAGE);
  const needle = query.trim().toLowerCase();
  // A search has to see every thread, so it loads all the older pages.
  const shelf = useOlderSettledShelf({
    scopes,
    expanded: true,
    visibleCount: needle ? Number.MAX_SAFE_INTEGER : count,
  });
  const listed = threads.filter(shelf.isListed);
  useOlderSettledShelfGrowth(shelf, listed);

  const rows = threads.map((thread) => {
    const project = projectByKey.get(`${thread.environmentId}:${thread.projectId}`);
    return { thread, project, machine: environmentLabelById.get(thread.environmentId) ?? "" };
  });
  const shown = needle
    ? rows.filter(({ thread, project, machine }) =>
        `${thread.title} ${project?.title ?? ""} ${machine}`.toLowerCase().includes(needle),
      )
    : rows.filter(({ thread }) => shelf.isListed(thread)).slice(0, count);
  const more = !needle && total > shown.length;

  return (
    <div className="flex min-h-0 flex-col gap-3 p-4">
      <DialogTitle>
        {gt`Settled threads`} <span className="text-muted-foreground tabular-nums">{total}</span>
      </DialogTitle>
      <Input
        autoFocus
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={gt`Search by title, project or machine`}
        aria-label={gt`Search settled threads`}
      />
      <ul className="ws-settled">
        {shown.map(({ thread, project, machine }) => {
          const ref = scopeThreadRef(thread.environmentId, thread.id);
          return (
            <li key={`${thread.environmentId}:${thread.id}`}>
              <button
                type="button"
                className="ws-settled-open"
                onClick={() => {
                  onClose();
                  onOpen(ref);
                }}
              >
                {project ? <ProjectFavicon project={project} className="size-4 shrink-0" /> : null}
                <span className="min-w-0 flex-1">
                  <b>{thread.title}</b>
                  <small>{[project?.title, machine].filter(Boolean).join(" · ")}</small>
                </span>
                <time>{formatRelativeTimeLabel(thread.settledAt ?? thread.updatedAt)}</time>
              </button>
              <Button size="xs" variant="outline" onClick={() => onRestore(ref)}>
                <ArchiveRestoreIcon />
                {gt`Bring back`}
              </Button>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && !shelf.loading ? (
        <p className="py-4 text-center text-sm text-muted-foreground">
          {needle ? gt`Nothing matches` : gt`Nothing settled yet`}
        </p>
      ) : null}
      {shelf.loading ? (
        <p className="text-center text-xs text-muted-foreground">{gt`Loading`}</p>
      ) : null}
      {shelf.failed ? (
        <Button variant="ghost" size="sm" onClick={shelf.retry}>
          {gt`Could not load older threads. Retry`}
        </Button>
      ) : more ? (
        <Button variant="ghost" size="sm" onClick={() => setCount(count + PAGE)}>
          {gt`Show more`}
        </Button>
      ) : null}
    </div>
  );
}
