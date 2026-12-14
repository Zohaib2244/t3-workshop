import { useMemo } from "react";
import { TagIcon } from "lucide-react";

import { Button } from "../../components/ui/button";
import { GRAPH_COLORS, layoutGraph, type GraphRow, type RepoState } from "./gitData";

const LANE = 14;
const PAD = 10;

export function relativeTime(unixSeconds: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.floor(now / 1000 - unixSeconds));
  if (seconds < 60) return "now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.floor(days / 30)}mo`;
  return `${Math.floor(days / 365)}y`;
}

const x = (col: number) => PAD + col * LANE;

function curve(x1: number, y1: number, x2: number, y2: number): string {
  if (x1 === x2) return `M${x1} ${y1}V${y2}`;
  const mid = (y1 + y2) / 2;
  return `M${x1} ${y1}C${x1} ${mid} ${x2} ${mid} ${x2} ${y2}`;
}

function Lanes({
  row,
  height,
  width,
  isHead,
}: {
  row: GraphRow;
  height: number;
  width: number;
  isHead: boolean;
}) {
  const mid = height / 2;
  const color = GRAPH_COLORS[row.color]!;
  return (
    <svg width={width} height={height} className="shrink-0" aria-hidden>
      {row.through.map((line, index) => (
        <path
          key={`t${index}`}
          d={`M${x(line.col)} 0V${height}`}
          stroke={GRAPH_COLORS[line.color]}
          strokeWidth={2}
          fill="none"
        />
      ))}
      {row.ins.map((line, index) => (
        <path
          key={`i${index}`}
          d={curve(x(line.col), 0, x(row.col), mid)}
          stroke={GRAPH_COLORS[line.color]}
          strokeWidth={2}
          fill="none"
        />
      ))}
      {row.outs.map((line, index) => (
        <path
          key={`o${index}`}
          d={curve(x(row.col), mid, x(line.col), height)}
          stroke={GRAPH_COLORS[line.color]}
          strokeWidth={2}
          fill="none"
        />
      ))}
      <circle
        cx={x(row.col)}
        cy={mid}
        r={isHead ? 5.5 : 4}
        fill={isHead ? "var(--background)" : color}
        stroke={color}
        strokeWidth={isHead ? 2.5 : 0}
      />
    </svg>
  );
}

export function GraphView({
  repo,
  selected,
  onSelect,
  rowHeight,
  canLoadMore,
  onLoadMore,
  uncommitted,
}: {
  repo: RepoState;
  /** A commit hash, "working" for uncommitted changes, or null. */
  selected: string | null;
  onSelect: (value: string) => void;
  rowHeight: number;
  canLoadMore: boolean;
  onLoadMore: () => void;
  uncommitted: number;
}) {
  const layout = useMemo(() => layoutGraph(repo.commits), [repo.commits]);
  const width = PAD * 2 + Math.max(1, layout.width) * LANE - LANE;
  const headRow = layout.rows.find((row) => row.commit.hash === repo.head);
  const headCol = headRow?.col ?? 0;

  return (
    <div className="min-h-0 flex-1 overflow-auto" role="listbox" aria-label="Commits">
      {uncommitted > 0 ? (
        <button
          type="button"
          data-active={selected === "working" ? "" : undefined}
          className="ws-commit"
          style={{ height: rowHeight }}
          onClick={() => onSelect("working")}
        >
          <svg width={width} height={rowHeight} className="shrink-0" aria-hidden>
            <path
              d={`M${x(headCol)} ${rowHeight / 2}V${rowHeight}`}
              stroke="var(--muted-foreground)"
              strokeDasharray="3 3"
              strokeWidth={2}
            />
            <circle
              cx={x(headCol)}
              cy={rowHeight / 2}
              r={4.5}
              fill="none"
              stroke="var(--primary)"
              strokeDasharray="2.5 2"
              strokeWidth={2}
            />
          </svg>
          <span className="ws-commit-subject font-semibold text-primary">
            Uncommitted changes ({uncommitted})
          </span>
        </button>
      ) : null}
      {layout.rows.map((row) => {
        const commit = row.commit;
        return (
          <button
            key={commit.hash}
            type="button"
            role="option"
            aria-selected={selected === commit.hash}
            data-active={selected === commit.hash ? "" : undefined}
            className="ws-commit"
            style={{ height: rowHeight }}
            onClick={() => onSelect(commit.hash)}
          >
            <Lanes
              row={row}
              height={rowHeight}
              width={width}
              isHead={commit.hash === repo.head}
            />
            <span className="ws-commit-subject">
              {commit.refs.map((ref) => (
                <span key={`${ref.kind}:${ref.name}`} className="ws-ref" data-kind={ref.kind}>
                  {ref.kind === "tag" ? <TagIcon className="size-2.5" /> : null}
                  {ref.name}
                </span>
              ))}
              <span className="truncate">{commit.subject}</span>
            </span>
            <span className="ws-commit-meta">
              <span className="truncate">{commit.author}</span>
              <span className="tabular-nums">{relativeTime(commit.time)}</span>
              <span className="font-mono">{commit.hash.slice(0, 7)}</span>
            </span>
          </button>
        );
      })}
      {canLoadMore ? (
        <div className="p-2 text-center">
          <Button size="xs" variant="outline" onClick={onLoadMore}>
            Load older commits
          </Button>
        </div>
      ) : null}
    </div>
  );
}
