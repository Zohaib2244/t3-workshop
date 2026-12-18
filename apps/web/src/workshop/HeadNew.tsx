import { useGT } from "gt-react";
import { useState } from "react";
import { PlusIcon } from "lucide-react";

import { PinSidebar } from "./ArcSidebar";
import { NewChat } from "./NewChat";
import { QuickTodo } from "./QuickTodo";

/** The orange plus beside the clock: a new chat with the project already picked. */
export function HeadNew() {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  return (
    <div className="ws-head-tools">
      <PinSidebar />
      <button
        type="button"
        className="ws-head-new no-drag"
        aria-label={gt`New chat`}
        onClick={() => setOpen(true)}
      >
        <PlusIcon />
      </button>
      <NewChat open={open} onClose={() => setOpen(false)} />
      <QuickTodo />
    </div>
  );
}
