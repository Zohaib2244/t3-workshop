import { useGT } from "gt-react";
import { ListChecksIcon } from "lucide-react";
import { useState } from "react";

import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { TodoDialog } from "./TodoDialog";
import { useTodoCount } from "./todos";

/** The project header's to-do button: its count always shows, and it opens the project's list. */
export function TodoButton({ group }: { group: SidebarProjectSnapshot }) {
  const gt = useGT();
  const count = useTodoCount(group.projectKey);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="ws-todo-chip"
        data-count={count > 0 ? "" : undefined}
        aria-label={gt`To-dos for ${{ project: group.displayName }}`}
        onClick={() => setOpen(true)}
      >
        <ListChecksIcon />
        {count > 0 ? <b>{count}</b> : null}
      </button>
      <TodoDialog group={group} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
