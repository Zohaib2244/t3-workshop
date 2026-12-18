import { parseSubject } from "./commitStyle";

/** A commit subject with its type and scope picked out in colour: "feat (ui) add a thing". */
export function CommitSubject({ subject }: { subject: string }) {
  const parsed = parseSubject(subject);
  if (!parsed) return <span className="truncate">{subject}</span>;
  return (
    <span className="ws-subject">
      <span className="ws-ct" data-type={parsed.type}>
        {parsed.type}
      </span>
      {parsed.scope ? <span className="ws-cs">({parsed.scope})</span> : null}
      <span className="truncate">{parsed.rest}</span>
    </span>
  );
}
