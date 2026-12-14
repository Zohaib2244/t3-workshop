import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts";
import { AsyncResult } from "effect/reactivity";
import type { AtomRegistry } from "effect/reactivity";

import { terminalEnvironment } from "../../state/terminal";

/**
 * Runs shell scripts on whichever machine a project lives on, through a hidden terminal, and hands
 * back what they printed. T3's server has no staging, graph, tags or merge of its own, so the Git
 * panel drives plain `git` this way. Output travels gzipped and base64-encoded between markers, so
 * the terminal's wrapping, colours and scrollback limit can't change what the panel reads.
 */

const THREAD_ID = "workshop-git";
const RUNNER_PATH = "/tmp/.wsg-run-v1.sh";
/** Decodes the script a run left in /tmp, runs it, and sends its output back gzipped. */
const RUNNER = [
  "id=$1",
  "base64 -d < /tmp/.wsg-$id.b64 > /tmp/.wsg-$id.sh",
  "printf '[[WS:%s:B]]' $id",
  "{ sh /tmp/.wsg-$id.sh </dev/null 2>&1; printf '\\n[[RC:%d]]' $?; } | gzip -c | base64 | tr -d '\\n' | fold -w 160",
  "printf '\\n[[WS:%s:E]]\\n' $id",
  "rm -f /tmp/.wsg-$id.b64 /tmp/.wsg-$id.sh",
  "",
].join("\n");

export interface ExecResult {
  /** The script's exit code. */
  readonly code: number;
  /** Everything it printed (stdout and stderr together). */
  readonly out: string;
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

async function gunzipBase64(encoded: string): Promise<string> {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function hashOf(text: string): string {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  }
  return (hash >>> 0).toString(36);
}

const runners = new Map<string, GitRunner>();

export function getGitRunner(
  registry: AtomRegistry.AtomRegistry,
  environmentId: EnvironmentId,
  cwd: string,
): GitRunner {
  const key = `${environmentId}\u0000${cwd}`;
  let runner = runners.get(key);
  if (!runner || runner.registry !== registry) {
    runner = new GitRunner(registry, environmentId, cwd);
    runners.set(key, runner);
  }
  return runner;
}

export class GitRunner {
  private readonly terminalId: string;
  private readonly attachInput;
  private queue: Promise<unknown> = Promise.resolve();
  private ready: Promise<void> | null = null;
  private latestText = "";
  private listeners = new Set<() => void>();
  private unsubscribe: (() => void) | null = null;

  constructor(
    readonly registry: AtomRegistry.AtomRegistry,
    private readonly environmentId: EnvironmentId,
    private readonly cwd: string,
  ) {
    this.terminalId = `ws-git-${hashOf(cwd)}`;
    this.attachInput = {
      threadId: THREAD_ID,
      terminalId: this.terminalId,
      cwd,
    };
  }

  private watch() {
    if (this.unsubscribe) return;
    const atom = terminalEnvironment.attach({
      environmentId: this.environmentId,
      input: this.attachInput,
    });
    const read = (result: unknown) => {
      const state = AsyncResult.getOrElse(
        result as AsyncResult.AsyncResult<
          { output: { chunks: ReadonlyArray<{ data: string }> } },
          unknown
        >,
        () => null,
      );
      if (!state) return;
      // Raw terminal data, so the screen's wrapping can't split what the shell printed.
      this.latestText = state.output.chunks.map((chunk) => chunk.data).join("");
      for (const listener of this.listeners) listener();
    };
    this.unsubscribe = this.registry.subscribe(atom, read, { immediate: true });
  }

  private async write(data: string): Promise<boolean> {
    const result = await runAtomCommand(
      this.registry,
      terminalEnvironment.write,
      {
        environmentId: this.environmentId,
        input: { threadId: THREAD_ID, terminalId: this.terminalId, data },
      },
      { reportFailure: false },
    );
    return result._tag === "Success";
  }

  private waitFor(test: (text: string) => boolean, timeoutMs: number): Promise<boolean> {
    return new Promise((resolve) => {
      let done = false;
      const finish = (value: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.listeners.delete(check);
        resolve(value);
      };
      const check = () => {
        if (test(this.latestText)) finish(true);
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      this.listeners.add(check);
      check();
    });
  }

  /**
   * Types one short line and waits until the shell has run it. Long lines overflow a terminal's
   * input queue (a busy line editor drops what it can't read in time), so nothing typed here is
   * longer than a few hundred characters and each line is acknowledged before the next.
   */
  private async typeLine(line: string): Promise<void> {
    const ack = `a${hashOf(String(Math.random()))}${(this.acks += 1).toString(36)}`;
    const wrote = await this.write(`${line}; printf '[[WS:%s:K]]' ${ack}\n`);
    if (!wrote) throw new Error("Could not write to the shell.");
    const done = await this.waitFor((text) => text.includes(`[[WS:${ack}:K]]`), 30_000);
    if (!done) throw new Error("The shell did not answer.");
  }

  private acks = 0;

  /** Opens the hidden shell, clears anything half-typed, and installs the small runner script. */
  private ensureReady(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      const opened = await runAtomCommand(
        this.registry,
        terminalEnvironment.open,
        {
          environmentId: this.environmentId,
          input: { threadId: THREAD_ID, terminalId: this.terminalId, cwd: this.cwd },
        },
        { reportFailure: false },
      );
      if (opened._tag !== "Success") throw new Error("Could not open a shell on this machine.");
      this.watch();
      // A leftover half-typed line or open quote from an earlier visit would swallow what follows.
      await this.write("\u0003");
      await this.typeLine("true");
      await this.typeLine(
        `printf %s ${shellQuote(toBase64(RUNNER))} | base64 -d > ${RUNNER_PATH}`,
      );
    })().catch((error: unknown) => {
      this.ready = null;
      throw error;
    });
    return this.ready;
  }

  /** Runs a script in the repository folder. Calls run one at a time. */
  run(script: string, timeoutMs = 120_000): Promise<ExecResult> {
    const task = this.queue.then(() => this.runNow(script, timeoutMs));
    this.queue = task.catch(() => undefined);
    return task;
  }

  private async runNow(script: string, timeoutMs: number): Promise<ExecResult> {
    await this.ensureReady();
    const id = `x${hashOf(String(Math.random()))}${Date.now().toString(36)}`;
    const inner = [
      `cd ${shellQuote(this.cwd)} || exit 97`,
      "export GIT_TERMINAL_PROMPT=0 GIT_PAGER=cat PAGER=cat LC_ALL=C.UTF-8 LANG=C.UTF-8",
      script,
    ].join("\n");
    const payload = toBase64(inner);
    const file = `/tmp/.wsg-${id}.b64`;
    for (let index = 0; index < payload.length; index += 600) {
      await this.typeLine(`printf %s ${shellQuote(payload.slice(index, index + 600))} >> ${file}`);
    }
    const begin = `[[WS:${id}:B]]`;
    const end = `[[WS:${id}:E]]`;
    if (!(await this.write(`sh ${RUNNER_PATH} ${id}\n`))) {
      throw new Error("Could not write to the shell.");
    }
    const finished = await this.waitFor(
      (text) => text.lastIndexOf(end) > text.lastIndexOf(begin),
      timeoutMs,
    );
    if (!finished) throw new Error("The command took too long.");
    const text = this.latestText;
    const from = text.lastIndexOf(begin) + begin.length;
    const body = text.slice(from, text.lastIndexOf(end)).replace(/[^A-Za-z0-9+/=]/g, "");
    const decoded = await gunzipBase64(body);
    const match = /\[\[RC:(\d+)\]\]\s*$/.exec(decoded);
    return {
      code: match ? Number(match[1]) : 1,
      out: match ? decoded.slice(0, match.index) : decoded,
    };
  }

  dispose() {
    this.unsubscribe?.();
    this.unsubscribe = null;
    runners.delete(`${this.environmentId}\u0000${this.cwd}`);
    void runAtomCommand(
      this.registry,
      terminalEnvironment.close,
      {
        environmentId: this.environmentId,
        input: { threadId: THREAD_ID, terminalId: this.terminalId, deleteHistory: true },
      },
      { reportFailure: false },
    );
  }
}
