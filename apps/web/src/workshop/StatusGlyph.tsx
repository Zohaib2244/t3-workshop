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
        <svg viewBox="0 0 24 24" aria-hidden className={cn(base, "ws-sg-spin")}>
          <circle cx="12" cy="12" r="8.5" {...stroke} opacity={0.22} />
          <path d="M12 3.5a8.5 8.5 0 018.5 8.5" {...stroke} strokeWidth={2.6} />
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
        <svg viewBox="0 0 24 24" aria-hidden className={cn(base, "ws-sg-turn")}>
          <path d="M6.5 3.5h11M6.5 20.5h11M8 3.5c0 4 2.5 5 4 8.5-1.5 3.5-4 4.5-4 8.5M16 3.5c0 4-2.5 5-4 8.5 1.5 3.5 4 4.5 4 8.5" {...stroke} />
          <path d="M10 18.5h4" {...stroke} />
        </svg>
      );
    case "input":
    case "approval":
    case "request":
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cn(base, "ws-sg-ring-bell")}>
          <path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15z" {...stroke} />
          <path d="M10 20.5a2 2 0 004 0" {...stroke} />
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
        <svg viewBox="0 0 24 24" aria-hidden className={cn(base, "ws-sg-turn")}>
          <circle cx="12" cy="12" r="4" {...stroke} />
          <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" {...stroke} />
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
