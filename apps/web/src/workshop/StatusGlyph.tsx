import { cn } from "~/lib/utils";

export type StatusKind =
  | "connection"
  | "working"
  | "waiting"
  | "input"
  | "request"
  | "approval"
  | "failed"
  | "done"
  | "woke";

/**
 * Thread status marks drawn for this theme, each with its own small motion: working dots wave,
 * done draws its tick, waiting breathes, a failure shakes once.
 */
export function StatusGlyph({ kind, className }: { kind: StatusKind; className?: string }) {
  const base = cn("ws-sg shrink-0", className);
  const stroke = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  switch (kind) {
    case "working":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cn(base, "ws-sg-working")}>
          <circle cx="5" cy="12" r="2.6" fill="currentColor" />
          <circle cx="12" cy="12" r="2.6" fill="currentColor" />
          <circle cx="19" cy="12" r="2.6" fill="currentColor" />
        </svg>
      );
    case "done":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cn(base, "ws-sg-done")}>
          <circle cx="12" cy="12" r="9.5" {...stroke} className="ws-sg-ring" />
          <path d="M7.5 12.5l3 3 6-6.5" {...stroke} className="ws-sg-tick" />
        </svg>
      );
    case "waiting":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cn(base, "ws-sg-waiting")}>
          <circle cx="12" cy="12" r="9" {...stroke} strokeDasharray="3 4" />
          <circle cx="12" cy="12" r="2.6" fill="currentColor" />
        </svg>
      );
    case "input":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cn(base, "ws-sg-pulse")}>
          <path d="M4 5h16v11H11l-5 4v-4H4z" {...stroke} />
          <circle cx="8.5" cy="10.5" r="1.2" fill="currentColor" />
          <circle cx="12" cy="10.5" r="1.2" fill="currentColor" />
          <circle cx="15.5" cy="10.5" r="1.2" fill="currentColor" />
        </svg>
      );
    case "approval":
    case "request":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cn(base, "ws-sg-pulse")}>
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" {...stroke} />
          <path d="M12 8v5" {...stroke} />
          <circle cx="12" cy="16.2" r="1" fill="currentColor" />
        </svg>
      );
    case "failed":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cn(base, "ws-sg-shake")}>
          <path d="M12 3.5l9.5 16.5h-19z" {...stroke} />
          <path d="M12 10v4.5" {...stroke} />
          <circle cx="12" cy="17.3" r="1" fill="currentColor" />
        </svg>
      );
    case "woke":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cn(base, "ws-sg-shake")}>
          <circle cx="12" cy="13" r="7.5" {...stroke} />
          <path d="M12 9v4l2.5 2M4 5l3-2M20 5l-3-2" {...stroke} />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={base}>
          <path d="M9 3v5M15 3v5M7 8h10v4a5 5 0 01-10 0zM12 17v4" {...stroke} />
        </svg>
      );
  }
}
