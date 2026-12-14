import { AccountGlyph } from "./AccountGlyph";
import { useAccountIndex } from "./accounts";
import { useState } from "react";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { ProviderInstanceId } from "@t3tools/contracts";

import { ProjectFavicon } from "../components/ProjectFavicon";
import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { Button } from "../components/ui/button";
import { Dialog, DialogPopup, DialogTitle } from "../components/ui/dialog";
import { useComposerDraftStore } from "../composerDraftStore";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { deriveProviderInstanceEntries, isProviderInstancePickerReady } from "../providerInstances";
import { useProjects, useThreadShells } from "../state/entities";
import { useEnvironmentProviders, useEnvironments } from "../state/environments";
import { tightestLeft } from "./limits";

/** One sheet: the project you last used is already picked, so is the account with the most room. */
export function NewChat({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPopup className="max-w-lg">
        {open ? <NewChatForm onClose={onClose} /> : null}
      </DialogPopup>
    </Dialog>
  );
}

function NewChatForm({ onClose }: { onClose: () => void }) {
  const projects = useProjects();
  const threads = useThreadShells();
  const providersByEnvironment = useEnvironmentProviders();
  const { environments } = useEnvironments();
  const newThread = useNewThreadHandler();

  const latest = [...threads].sort((a, b) =>
    String(b.updatedAt).localeCompare(String(a.updatedAt)),
  )[0];
  const keyOf = (environmentId: string, projectId: string) => `${environmentId}:${projectId}`;
  const [projectKey, setProjectKey] = useState<string | null>(
    latest ? keyOf(latest.environmentId, latest.projectId) : null,
  );
  const project =
    projects.find((candidate) => keyOf(candidate.environmentId, candidate.id) === projectKey) ??
    projects[0];
  const [instanceId, setInstanceId] = useState<ProviderInstanceId | null>(null);
  const [task, setTask] = useState("");

  if (!project) return <DialogTitle>Add a project first</DialogTitle>;

  const byInstance = useAccountIndex((state) => state.byInstance);
  const accounts = deriveProviderInstanceEntries(
    providersByEnvironment.get(project.environmentId) ?? [],
  )
    .filter((entry) => entry.enabled && isProviderInstancePickerReady(entry))
    .map((entry) => ({ entry, left: tightestLeft(entry.snapshot.usageLimits?.windows ?? []) }));
  const best = accounts.toSorted((a, b) => (b.left ?? -1) - (a.left ?? -1))[0];
  const chosen = accounts.find((account) => account.entry.instanceId === instanceId) ?? best;
  const machine = new Map(
    environments.map((environment) => [environment.environmentId, environment.label]),
  );

  const start = async () => {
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

  return (
    <div className="flex flex-col gap-3 p-4">
      <DialogTitle>New chat</DialogTitle>
      <div className="text-xs font-bold text-muted-foreground">PROJECT</div>
      <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
        {projects.map((candidate) => (
          <Button
            key={keyOf(candidate.environmentId, candidate.id)}
            size="sm"
            variant={candidate === project ? "default" : "outline"}
            onClick={() => {
              setProjectKey(keyOf(candidate.environmentId, candidate.id));
              setInstanceId(null);
            }}
          >
            <ProjectFavicon project={candidate} className="size-4" />
            {candidate.title}
            {environments.length > 1 ? (
              <span className="opacity-60">· {machine.get(candidate.environmentId)}</span>
            ) : null}
          </Button>
        ))}
      </div>
      <div className="text-xs font-bold text-muted-foreground">ACCOUNT · MOST ROOM PICKED</div>
      <div className="flex flex-wrap gap-1.5">
        {accounts.map(({ entry, left }) => {
          const mine = byInstance[entry.instanceId];
          return (
          <Button
            key={entry.instanceId}
            size="sm"
            variant={entry.instanceId === chosen?.entry.instanceId ? "default" : "outline"}
            onClick={() => setInstanceId(entry.instanceId)}
          >
            <ProviderInstanceIcon
              driverKind={entry.driverKind}
              displayName={entry.displayName}
              accentColor={entry.accentColor}
              className="size-4"
              iconClassName="size-4"
            />
            <span className="inline-flex items-center gap-1" style={{ color: mine?.color }}>
              <AccountGlyph icon={mine?.icon} className="size-3" />
              {mine?.name ?? entry.displayName}
            </span>
            {left === null ? null : <span className="opacity-70">{left}%</span>}
          </Button>
          );
        })}
      </div>
      <textarea
        autoFocus
        rows={3}
        value={task}
        onChange={(event) => setTask(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void start();
        }}
        placeholder={`What are we doing in ${project.title}?`}
        className="w-full resize-none rounded-lg border border-border bg-transparent p-2 text-sm outline-none focus-visible:border-ring"
      />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => void start()}>Open chat</Button>
      </div>
    </div>
  );
}
