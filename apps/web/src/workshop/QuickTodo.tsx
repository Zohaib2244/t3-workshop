import { useGT } from "gt-react";
import { ListPlusIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { ProjectFavicon } from "../components/ProjectFavicon";
import { Dialog, DialogPopup, DialogTitle } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { toastManager } from "../components/ui/toast";
import { useSidebarProjectGroups } from "../hooks/useSidebarProjectGroups";
import { todoActions } from "./todos";

/** Cmd+Alt+T: jot an idea against a project without leaving the chat. */
export function QuickTodo() {
  const [open, setOpen] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens for the quick-capture shortcut on the window.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.altKey && event.code === "KeyT") {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogPopup className="max-w-md">
        {open ? <Capture onClose={() => setOpen(false)} /> : null}
      </DialogPopup>
    </Dialog>
  );
}

function Capture({ onClose }: { onClose: () => void }) {
  const gt = useGT();
  const groups = useSidebarProjectGroups();
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  const group = groups[Math.min(index, groups.length - 1)];
  if (!group) {
    return <div className="p-4 text-sm text-muted-foreground">{gt`Add a project first.`}</div>;
  }
  const save = () => {
    if (!todoActions().add(group.projectKey, text)) return;
    toastManager.add({ type: "success", title: gt`Saved to ${{ project: group.displayName }}` });
    onClose();
  };
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <ListPlusIcon className="size-4" />
        <DialogTitle>{gt`Quick to-do`}</DialogTitle>
      </div>
      <div className="ws-quick-projects">
        {groups.map((candidate, at) => (
          <button
            key={candidate.projectKey}
            type="button"
            data-on={candidate === group ? "" : undefined}
            onClick={() => setIndex(at)}
          >
            <ProjectFavicon project={candidate} className="size-3.5 shrink-0" />
            {candidate.displayName}
          </button>
        ))}
      </div>
      <Input
        autoFocus
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            save();
          } else if (event.key === "Tab") {
            event.preventDefault();
            setIndex(
              (value) => (value + (event.shiftKey ? -1 : 1) + groups.length) % groups.length,
            );
          }
        }}
        placeholder={gt`What should ${{ project: group.displayName }} get? (Tab changes project)`}
        aria-label={gt`Quick to-do`}
      />
    </div>
  );
}
