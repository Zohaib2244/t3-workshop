import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import type { ProviderInstanceId } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { SearchIcon } from "lucide-react";
import { type KeyboardEvent, useRef, useState } from "react";

import { ProjectFavicon } from "../components/ProjectFavicon";
import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { Button } from "../components/ui/button";
import { Dialog, DialogPopup, DialogTitle } from "../components/ui/dialog";
import { useComposerDraftStore } from "../composerDraftStore";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { deriveProviderInstanceEntries, isProviderInstancePickerReady } from "../providerInstances";
import { useProjects, useThreadShells } from "../state/entities";
import { useEnvironmentProviders, useEnvironments } from "../state/environments";
import { AccountGlyph } from "./AccountGlyph";
import { useAccountIndex } from "./accounts";
import { tightestLeft } from "./limits";

const RECENT_COUNT = 3;

const keyOf = (environmentId: string, projectId: string) => `${environmentId}:${projectId}`;

/** One sheet: the project you last used is already picked, so is the account with the most room. */
export function NewChat({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPopup className="max-w-2xl">
        {open ? <NewChatForm onClose={onClose} /> : null}
      </DialogPopup>
    </Dialog>
  );
}

/**
 * Type to narrow the projects, arrows to move, Enter to go on to the message, Enter to open.
 */
function NewChatForm({ onClose }: { onClose: () => void }) {
  const gt = useGT();
  const projects = useProjects();
  const threads = useThreadShells();
  const providersByEnvironment = useEnvironmentProviders();
  const { environments } = useEnvironments();
  const byInstance = useAccountIndex((state) => state.byInstance);
  const newThread = useNewThreadHandler();

  const [query, setQuery] = useState("");
  const [projectKey, setProjectKey] = useState<string | null>(null);
  const [instanceId, setInstanceId] = useState<ProviderInstanceId | null>(null);
  const [task, setTask] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const taskRef = useRef<HTMLTextAreaElement>(null);

  const machine = new Map(
    environments.map((environment) => [environment.environmentId, environment.label]),
  );
  const byKey = new Map(
    projects.map((project) => [keyOf(project.environmentId, project.id), project]),
  );

  const needle = query.trim().toLowerCase();
  const sections: { title: string; items: EnvironmentProject[] }[] = [];
  if (needle) {
    const items = projects.filter((project) =>
      `${project.title} ${machine.get(project.environmentId) ?? ""}`.toLowerCase().includes(needle),
    );
    if (items.length > 0) sections.push({ title: gt`Matches`, items });
  } else {
    const recentKeys = new Set(
      threads
        .toSorted((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .map((thread) => keyOf(thread.environmentId, thread.projectId))
        .filter((key) => byKey.has(key)),
    );
    const recent = [...recentKeys].slice(0, RECENT_COUNT);
    if (recent.length > 0) {
      sections.push({ title: gt`Recent`, items: recent.map((key) => byKey.get(key)!) });
    }
    for (const environment of environments) {
      const items = projects
        .filter(
          (project) =>
            project.environmentId === environment.environmentId &&
            !recent.includes(keyOf(project.environmentId, project.id)),
        )
        .toSorted((a, b) => a.title.localeCompare(b.title));
      if (items.length > 0) {
        sections.push({
          title: environments.length > 1 ? environment.label : gt`All projects`,
          items,
        });
      }
    }
  }
  const visible = sections.flatMap((section) => section.items);
  const project =
    visible.find((candidate) => keyOf(candidate.environmentId, candidate.id) === projectKey) ??
    visible[0];

  const accounts = deriveProviderInstanceEntries(
    project ? (providersByEnvironment.get(project.environmentId) ?? []) : [],
  )
    .filter((entry) => entry.enabled && isProviderInstancePickerReady(entry))
    .map((entry) => ({ entry, left: tightestLeft(entry.snapshot.usageLimits?.windows ?? []) }));
  const best = accounts.toSorted((a, b) => (b.left ?? -1) - (a.left ?? -1))[0];
  const chosen = accounts.find((account) => account.entry.instanceId === instanceId) ?? best;

  if (projects.length === 0) {
    return (
      <div className="p-4">
        <DialogTitle>
          <T>Add a project first</T>
        </DialogTitle>
      </div>
    );
  }

  const start = async () => {
    if (!project) return;
    const opened = await newThread(
      scopeProjectRef(project.environmentId, project.id),
      task.trim() ? { prompt: task.trim() } : undefined,
    );
    const model = chosen?.entry.models[0];
    if (opened && chosen && model) {
      useComposerDraftStore.getState().setModelSelection(opened.draftId, {
        instanceId: chosen.entry.instanceId,
        model: model.slug,
      });
    }
    onClose();
  };

  const onSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      taskRef.current?.focus();
      return;
    }
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step === 0 || !project) return;
    event.preventDefault();
    const next = visible[(visible.indexOf(project) + step + visible.length) % visible.length]!;
    const key = keyOf(next.environmentId, next.id);
    setProjectKey(key);
    listRef.current
      ?.querySelector(`[data-key="${CSS.escape(key)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="flex min-h-0 flex-col gap-3 p-4">
      <DialogTitle>
        <T>New chat</T>
      </DialogTitle>
      <div className="grid min-h-0 gap-3 sm:grid-cols-[1.1fr_1fr]">
        <div className="ws-nc-pane">
          <label className="ws-nc-search">
            <SearchIcon aria-hidden className="size-4 shrink-0 opacity-60" />
            <input
              autoFocus
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setProjectKey(null);
              }}
              onKeyDown={onSearchKey}
              placeholder={gt`Find a project`}
              aria-label={gt`Find a project`}
            />
          </label>
          <div ref={listRef} role="listbox" aria-label={gt`Projects`} className="ws-nc-list">
            {sections.map((section) => (
              <div key={section.title} role="group" aria-label={section.title}>
                <div className="ws-nc-title">{section.title}</div>
                {section.items.map((candidate) => {
                  const key = keyOf(candidate.environmentId, candidate.id);
                  return (
                    <button
                      key={key}
                      type="button"
                      role="option"
                      data-key={key}
                      aria-selected={candidate === project}
                      className="ws-nc-row"
                      onClick={() => {
                        setProjectKey(key);
                        taskRef.current?.focus();
                      }}
                    >
                      <ProjectFavicon project={candidate} className="size-4" />
                      <span className="min-w-0 flex-1 truncate">{candidate.title}</span>
                      {environments.length > 1 && (needle || section === sections[0]) ? (
                        <small>{machine.get(candidate.environmentId)}</small>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))}
            {project ? null : (
              <div className="ws-nc-title">
                <T>No project matches</T>
              </div>
            )}
          </div>
        </div>
        <div className="ws-nc-pane">
          <div className="ws-nc-title">
            <T>Account</T>
          </div>
          <div role="radiogroup" aria-label={gt`Account`} className="ws-nc-list">
            {accounts.map(({ entry, left }) => {
              const mine = byInstance[entry.instanceId];
              const color = mine?.color ?? entry.accentColor;
              return (
                <button
                  key={entry.instanceId}
                  type="button"
                  role="radio"
                  aria-checked={entry.instanceId === chosen?.entry.instanceId}
                  className="ws-nc-row ws-nc-account"
                  style={{ "--c": color ?? "var(--primary)" } as React.CSSProperties}
                  onClick={() => setInstanceId(entry.instanceId)}
                >
                  <ProviderInstanceIcon
                    driverKind={entry.driverKind}
                    displayName={entry.displayName}
                    accentColor={entry.accentColor}
                    className="size-4"
                    iconClassName="size-4"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 truncate" style={{ color }}>
                      <AccountGlyph icon={mine?.icon} className="size-3" />
                      {mine?.name ?? entry.displayName}
                    </span>
                    {left === null ? null : (
                      <span className="ws-nc-bar">
                        <i style={{ width: `${left}%` }} />
                      </span>
                    )}
                  </span>
                  {left === null ? null : <small>{left}%</small>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <textarea
        ref={taskRef}
        rows={3}
        value={task}
        onChange={(event) => setTask(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            void start();
          }
        }}
        placeholder={project ? gt`What are we doing in ${{ project: project.title }}?` : ""}
        aria-label={gt`First message`}
        className="w-full resize-none rounded-lg border border-border bg-transparent p-2 text-sm outline-none focus-visible:border-ring"
      />
      <div className="flex items-center justify-end gap-2">
        <span className="mr-auto text-xs text-muted-foreground">
          <T>Arrows pick a project. Enter moves on, then opens.</T>
        </span>
        <Button variant="ghost" onClick={onClose}>
          <T>Cancel</T>
        </Button>
        <Button disabled={!project} onClick={() => void start()}>
          <T>Open chat</T>
        </Button>
      </div>
    </div>
  );
}
