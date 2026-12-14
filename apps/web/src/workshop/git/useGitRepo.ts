import { RegistryContext } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { loadScript, parseRepo, type RepoState } from "./gitData";
import { getGitRunner, type ExecResult } from "./gitExec";

export interface GitTarget {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
}

export interface GitRepo {
  readonly state: RepoState | null;
  /** True until the first read finishes. */
  readonly loading: boolean;
  /** Something is running (a command or a refresh). */
  readonly busy: string | null;
  readonly notRepo: boolean;
  readonly error: string | null;
  readonly log: { readonly title: string; readonly out: string; readonly ok: boolean } | null;
  readonly clearLog: () => void;
  readonly reload: () => Promise<void>;
  readonly loadMore: () => void;
  readonly canLoadMore: boolean;
  /** Runs a script and refreshes. The output is kept in `log`. */
  readonly act: (title: string, script: string, timeoutMs?: number) => Promise<ExecResult | null>;
  /** Runs a read-only script without touching the log or busy state. */
  readonly read: (script: string) => Promise<ExecResult>;
}

const PAGE = 250;

export function useGitRepo(target: GitTarget | null): GitRepo {
  const registry = useContext(RegistryContext);
  const [state, setState] = useState<RepoState | null>(null);
  const [loading, setLoading] = useState(true);
  const [notRepo, setNotRepo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState<GitRepo["log"]>(null);
  const [limit, setLimit] = useState(PAGE);
  const limitRef = useRef(limit);
  limitRef.current = limit;
  const generation = useRef(0);

  const runner = useMemo(
    () => (target ? getGitRunner(registry, target.environmentId, target.cwd) : null),
    [registry, target?.environmentId, target?.cwd],
  );

  const reload = useCallback(async () => {
    if (!runner) return;
    const mine = generation.current;
    try {
      const result = await runner.run(loadScript(limitRef.current));
      if (mine !== generation.current) return;
      const parsed = parseRepo(result.out);
      setNotRepo(parsed === null);
      setState(parsed);
      setError(null);
    } catch (cause) {
      if (mine !== generation.current) return;
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (mine === generation.current) setLoading(false);
    }
  }, [runner]);

  // A new project starts from nothing, so it never shows the last one's branches.
  useEffect(() => {
    generation.current += 1;
    setState(null);
    setLoading(true);
    setNotRepo(false);
    setError(null);
    setLog(null);
    setLimit(PAGE);
    limitRef.current = PAGE;
    void reload();
  }, [reload]);

  // Agents change files all the time, so look again whenever the window comes back and every so often.
  useEffect(() => {
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, 20_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(timer);
    };
  }, [reload]);

  const act = useCallback(
    async (title: string, script: string, timeoutMs = 180_000) => {
      if (!runner) return null;
      setBusy(title);
      try {
        const result = await runner.run(script, timeoutMs);
        setLog({ title, out: result.out.trim(), ok: result.code === 0 });
        return result;
      } catch (cause) {
        setLog({
          title,
          out: cause instanceof Error ? cause.message : String(cause),
          ok: false,
        });
        return null;
      } finally {
        await reload();
        setBusy(null);
      }
    },
    [runner, reload],
  );

  const read = useCallback(
    (script: string) => {
      if (!runner) return Promise.reject(new Error("No project"));
      return runner.run(script);
    },
    [runner],
  );

  const loadMore = useCallback(() => {
    limitRef.current += PAGE;
    setLimit(limitRef.current);
    void reload();
  }, [reload]);

  return {
    state,
    loading,
    busy,
    notRepo,
    error,
    log,
    clearLog: () => setLog(null),
    reload,
    loadMore,
    canLoadMore: (state?.commits.length ?? 0) >= limit,
    act,
    read,
  };
}
