import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  BellIcon,
  CircleAlertIcon,
  GitBranchIcon,
  MessageSquareIcon,
  MoonIcon,
  TvMinimalPlayIcon,
  UserRoundIcon,
} from "lucide-react";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";

import { SidebarTrigger } from "../components/ui/sidebar";
import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { useProjects } from "../state/entities";
import { buildThreadRouteParams } from "../threadRoutes";
import { AccountsPanel } from "./AccountsPanel";
import { Look } from "./Look";
import { useWorkshop } from "./store";
import { useAttention } from "./useAttention";

/** Left of the thread title: what fills the main card. */
export function TopTabs() {
  const gitOpen = useWorkshop((state) => state.gitOpen);
  const set = useWorkshop((state) => state.set);
  const [accounts, setAccounts] = useState(false);
  return (
    <div className="ws-tabs-top no-drag">
      <SidebarTrigger className="ws-trigger" aria-label="Toggle sidebar" />
      <button type="button" data-on={!gitOpen ? "" : undefined} onClick={() => set({ gitOpen: false })}>
        <MessageSquareIcon />
        Chat
      </button>
      <button
        type="button"
        aria-label="Git"
        title="Git"
        data-on={gitOpen ? "" : undefined}
        onClick={() => set({ gitOpen: !gitOpen })}
      >
        <GitBranchIcon />
      </button>
      <button type="button" aria-label="Accounts" title="Accounts" onClick={() => setAccounts(true)}>
        <UserRoundIcon />
      </button>
      <AccountsPanel open={accounts} onClose={() => setAccounts(false)} />
    </div>
  );
}

/** Right of the thread title: who needs you, the video slot, light and room. */
export function TopTools() {
  const navigate = useNavigate();
  const { needs, failed } = useAttention();
  const dockOpen = useWorkshop((state) => state.dockOpen);
  const set = useWorkshop((state) => state.set);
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
          aria-label="Jump to the thread that needs you"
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
      <button
        type="button"
        aria-label="Video slot"
        data-on={dockOpen ? "" : undefined}
        onClick={() => set({ dockOpen: !dockOpen })}
      >
        <TvMinimalPlayIcon />
      </button>
      <Popover open={look} onOpenChange={setLook}>
        <PopoverTrigger render={<button type="button" aria-label="Light and room" />}>
          <MoonIcon />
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
