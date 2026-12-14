import { useMemo } from "react";

/** A unified diff, coloured line by line. Long ones are cut so the panel stays quick. */
export function DiffView({ text, limit = 1500 }: { text: string; limit?: number }) {
  const lines = useMemo(() => text.split("\n"), [text]);
  const shown = lines.slice(0, limit);
  if (!text.trim()) {
    return <div className="p-3 text-xs text-muted-foreground">No text changes to show.</div>;
  }
  return (
    <pre className="ws-diff">
      {shown.map((line, index) => {
        const kind = line.startsWith("@@")
          ? "hunk"
          : line.startsWith("+++") || line.startsWith("---") || line.startsWith("diff ")
            ? "head"
            : line.startsWith("+")
              ? "add"
              : line.startsWith("-")
                ? "del"
                : "ctx";
        return (
          <div key={index} data-k={kind}>
            {line || " "}
          </div>
        );
      })}
      {lines.length > limit ? (
        <div data-k="head">… {lines.length - limit} more lines not shown</div>
      ) : null}
    </pre>
  );
}
