import { COMMIT_TYPES, parseSubject } from "./commitStyle";

/** Type buttons over the commit box: one click puts "type(scope): " at the front of the message. */
export function CommitTypeChips({
  message,
  scopes,
  onChange,
}: {
  message: string;
  scopes: ReadonlyArray<string>;
  onChange: (next: string) => void;
}) {
  const current = parseSubject(message.split("\n")[0] ?? "");
  const pick = (type: string) => {
    const body = current ? message.replace(/^[^\n]*?:\s*/, "") : message;
    const scope = current?.scope ?? "";
    onChange(`${type}${scope ? `(${scope})` : ""}: ${body}`);
  };
  return (
    <div className="ws-typechips">
      {COMMIT_TYPES.map((type) => (
        <button
          key={type}
          type="button"
          className="ws-ct"
          data-type={type}
          data-on={current?.type === type ? "" : undefined}
          onClick={() => pick(type)}
        >
          {type}
        </button>
      ))}
      {current ? null : (
        <span className="ws-typechips-hint">
          {scopes
            .slice(0, 3)
            .map((scope) => `(${scope})`)
            .join(" ")}
        </span>
      )}
    </div>
  );
}
