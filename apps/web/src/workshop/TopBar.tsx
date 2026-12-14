import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { BellIcon, CircleAlertIcon, PaletteIcon } from "lucide-react";
import { useGT } from "gt-react";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";

import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { useProjects } from "../state/entities";
import { buildThreadRouteParams } from "../threadRoutes";
import { Look } from "./Look";
import { useAttention } from "./useAttention";

/** Left of the thread title: nothing repeats what the sidebar and the bottom bar already do. */
export function TopTabs() {
  return null;
}

/** Right of the thread title: who needs you, the video slot, light and room. */
export function TopTools() {
  const navigate = useNavigate();
  const gt = useGT();
  const { needs, failed } = useAttention();
  const projects = useProjects();
  const newThread = useNewThreadHandler();
  const [look, setLook] = useState(false);
  const jump = needs[0] ?? failed[0];
  return (
    <div className="ws-tools-top no-drag">
      {jump ? (
        <button
          type="button"
          className="ws-alerts"
          aria-label={gt`Jump to the thread that needs you`}
          onClick={() =>
            void navigate({
              to: "/$environmentId/$threadId",
              params: buildThreadRouteParams(scopeThreadRef(jump.environmentId, jump.id)),
            })
          }
        >
          {needs.length > 0 ? (
            <>
              <BellIcon />
              {needs.length}
            </>
          ) : null}
          {failed.length > 0 ? (
            <>
              <CircleAlertIcon />
              {failed.length}
            </>
          ) : null}
        </button>
      ) : null}
      <Popover open={look} onOpenChange={setLook}>
        <PopoverTrigger render={<button type="button" aria-label={gt`Light and room`} />}>
          <PaletteIcon />
        </PopoverTrigger>
        <PopoverPopup side="bottom" align="end" className="w-80">
          <Look
            onHide={() => setLook(false)}
            onRepaint={(prompt) => {
              const project = projects[0];
              if (project)
                void newThread(scopeProjectRef(project.environmentId, project.id), { prompt });
              setLook(false);
            }}
          />
        </PopoverPopup>
      </Popover>
    </div>
  );
}
