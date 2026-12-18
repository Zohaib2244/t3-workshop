import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { T, useGT } from "gt-react";
import {
  CheckIcon,
  CircleDashedIcon,
  ClipboardListIcon,
  CopyIcon,
  HammerIcon,
  MessageSquarePlusIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";

import { ProjectFavicon } from "../components/ProjectFavicon";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { Dialog, DialogPopup, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { toastManager } from "../components/ui/toast";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { cn } from "~/lib/utils";
import { todoActions, useProjectTodos, type TodoItem } from "./todos";

/** A project's to-do list on its own sheet: a list on the left, the chosen item on the right. */
export function TodoDialog({
  group,
  open,
  onClose,
}: {
  group: SidebarProjectSnapshot;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPopup className="max-w-2xl">
        {open ? <TodoList group={group} onClose={onClose} /> : null}
      </DialogPopup>
    </Dialog>
  );
}

function TodoList({ group, onClose }: { group: SidebarProjectSnapshot; onClose: () => void }) {
  const gt = useGT();
  const key = group.projectKey;
  const items = useProjectTodos(key);
  const { add, edit, setStatus, remove } = todoActions();
  const newThread = useNewThreadHandler();
  const [draft, setDraft] = useState("");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked: TodoItem | undefined = items.find((item) => item.id === pickedId) ?? items[0];

  const submit = () => {
    const id = add(key, draft);
    if (!id) return;
    setDraft("");
    setPickedId(id);
  };
  const finish = (item: TodoItem) => {
    // Finished items leave the list. The next one takes the selection.
    remove(key, item.id);
    setPickedId(null);
  };
  const start = async (item: TodoItem) => {
    setStatus(key, item.id, "building");
    onClose();
    await newThread(scopeProjectRef(group.environmentId, group.id), { prompt: item.text });
  };
  const copy = async (item: TodoItem) => {
    await navigator.clipboard.writeText(item.text);
    toastManager.add({ type: "success", title: gt`Copied` });
  };

  return (
    <div className="flex min-h-0 flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <ProjectFavicon project={group} className="size-4 shrink-0" />
        <DialogTitle>
          {group.displayName}
          <span className="ml-2 text-muted-foreground tabular-nums">{items.length}</span>
        </DialogTitle>
      </div>
      <div className="ws-todo">
        <div className="ws-todo-side">
          <ul className="ws-todo-list">
            {items.length === 0 ? (
              <li className="ws-todo-empty">
                <ClipboardListIcon />
                <T>Nothing planned. Add an idea below.</T>
              </li>
            ) : null}
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="ws-todo-item"
                  data-on={item.id === picked?.id ? "" : undefined}
                  data-building={item.status === "building" ? "" : undefined}
                  onClick={() => setPickedId(item.id)}
                >
                  {item.status === "building" ? <HammerIcon /> : <CircleDashedIcon />}
                  <span>{item.text}</span>
                </button>
              </li>
            ))}
          </ul>
          <form
            className="ws-todo-add"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <Input
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={gt`Add an idea...`}
              aria-label={gt`New to-do`}
            />
            <button
              type="submit"
              className="ws-todo-btn"
              aria-label={gt`Add`}
              disabled={!draft.trim()}
            >
              <PlusIcon />
            </button>
          </form>
        </div>
        <div className="ws-todo-main">
          {picked ? (
            <>
              <textarea
                key={picked.id}
                className="ws-todo-text"
                defaultValue={picked.text}
                aria-label={gt`To-do text`}
                onBlur={(event) => {
                  const next = event.target.value.trim();
                  if (next && next !== picked.text) edit(key, picked.id, next);
                }}
              />
              <div className="ws-todo-actions">
                <button
                  type="button"
                  className="ws-todo-btn"
                  data-on={picked.status === "building" ? "" : undefined}
                  onClick={() =>
                    setStatus(key, picked.id, picked.status === "building" ? "idea" : "building")
                  }
                >
                  <HammerIcon />
                  {picked.status === "building" ? gt`Building` : gt`Mark building`}
                </button>
                <button type="button" className="ws-todo-btn" onClick={() => void start(picked)}>
                  <MessageSquarePlusIcon />
                  <T>Start a chat</T>
                </button>
                <span className="flex-1" />
                <button
                  type="button"
                  className="ws-todo-btn"
                  aria-label={gt`Copy`}
                  onClick={() => void copy(picked)}
                >
                  <CopyIcon />
                </button>
                <button
                  type="button"
                  className="ws-todo-btn"
                  aria-label={gt`Done, remove it`}
                  onClick={() => finish(picked)}
                >
                  <CheckIcon />
                </button>
                <button
                  type="button"
                  className={cn("ws-todo-btn", "ws-todo-danger")}
                  aria-label={gt`Delete`}
                  onClick={() => finish(picked)}
                >
                  <Trash2Icon />
                </button>
              </div>
            </>
          ) : (
            <div className="ws-todo-empty">
              <T>Pick an item to read or change it.</T>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
