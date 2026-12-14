import { useState } from "react";
import { PlusIcon } from "lucide-react";

import { PinSidebar } from "./ArcSidebar";
import { NewChat } from "./NewChat";

/** The orange plus beside the clock: a new chat with the project already picked. */
export function HeadNew() {
  const [open, setOpen] = useState(false);
  return (
    <div className="ws-head-tools">
      <PinSidebar />
      <button type="button" className="ws-head-new no-drag" aria-label="New chat" onClick={() => setOpen(true)}>
        <PlusIcon />
      </button>
      <NewChat open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
