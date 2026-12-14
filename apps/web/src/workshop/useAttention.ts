import { resolveThreadListRowStatus } from "@t3tools/client-runtime/state/thread-status";

import { useVisibleThreadShells } from "../state/entities";

/** How many threads are busy, waiting on the user, or failed. */
export function useAttention() {
  const threads = useVisibleThreadShells();
  let busy = 0;
  const needs: Array<(typeof threads)[number]> = [];
  const failed: Array<(typeof threads)[number]> = [];
  for (const thread of threads) {
    if (thread.archivedAt != null) continue;
    const status = resolveThreadListRowStatus(thread);
    if (status === "working" || status === "preparing") busy += 1;
    else if (status === "approval" || status === "input" || status === "request")
      needs.push(thread);
    else if (status === "failed") failed.push(thread);
  }
  return { busy, needs, failed };
}
