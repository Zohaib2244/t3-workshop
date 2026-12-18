/** The commit types this repo history uses, in the order they are offered. */
export const COMMIT_TYPES = [
  "feat",
  "fix",
  "chore",
  "tune",
  "refactor",
  "docs",
  "art",
  "perf",
  "test",
] as const;

export type CommitType = (typeof COMMIT_TYPES)[number];

const KNOWN = new Set<string>([...COMMIT_TYPES, "design", "analytics", "wip", "style", "build"]);
const PATTERN = /^([a-z]+)(?:\(([^)]*)\))?(!)?:\s*(.*)$/s;

export interface ParsedSubject {
  type: string;
  scope: string | null;
  rest: string;
}

/** "feat(ui): add a thing" becomes its parts; anything else comes back null. */
export function parseSubject(subject: string): ParsedSubject | null {
  const hit = PATTERN.exec(subject);
  if (!hit || !KNOWN.has(hit[1]!)) return null;
  return { type: hit[1]!, scope: hit[2] ?? null, rest: hit[4] ?? "" };
}

/** Scopes seen in a list of subjects, most used first. */
export function scopesFrom(subjects: ReadonlyArray<string>): string[] {
  const seen = new Map<string, number>();
  for (const subject of subjects) {
    const scope = parseSubject(subject)?.scope;
    if (scope) seen.set(scope, (seen.get(scope) ?? 0) + 1);
  }
  return [...seen.entries()].toSorted((a, b) => b[1] - a[1]).map(([scope]) => scope);
}
