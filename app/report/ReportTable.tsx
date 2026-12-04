"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReportRow, ReportTone } from "@/utils/tracking/report";
import { COLUMNS, displayValue } from "./columns";

export type SortState = { key: string; dir: 1 | -1 } | null;

export type TableItem =
  | { resi: string; state: "pending" | "loading" }
  | { resi: string; state: "done"; row: ReportRow };

const TONE_CLASS: Record<ReportTone, string> = {
  done: "bg-accent-soft text-accent-text",
  progress: "bg-surface-2 text-fg",
  neutral: "bg-surface-2 text-muted",
  problem: "bg-danger-soft text-danger",
};

// Kolom pertama tiap grup diberi garis kiri supaya grup terbaca sekilas
const GROUP_START = new Set(
  COLUMNS.filter((c, i) => i > 0 && COLUMNS[i - 1].group !== c.group).map(
    (c) => c.key
  )
);

const GROUPS = COLUMNS.reduce<{ name: string; span: number }[]>((acc, c) => {
  const last = acc.at(-1);
  if (last?.name === c.group) last.span++;
  else acc.push({ name: c.group, span: 1 });
  return acc;
}, []);

const isNumeric = (kind: string) => kind === "number" || kind === "money";

function StatusBadge({ row }: { row: ReportRow }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-display text-xs ${TONE_CLASS[row.tone]}`}
    >
      {row.tone === "progress" ? (
        <span className="size-1.5 rounded-full bg-accent" />
      ) : null}
      {row.status}
    </span>
  );
}

export default function ReportTable({
  items,
  sort,
  onSort,
}: {
  items: TableItem[];
  sort: SortState;
  onSort: (key: string) => void;
}) {
  return (
    <div className="max-h-[70vh] overflow-auto">
      <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0 z-[2] bg-surface">
          <tr>
            {GROUPS.map((group, i) => (
              <th
                key={group.name}
                colSpan={group.span}
                className={`border-b border-line px-3 pb-1 pt-3 text-left text-[11px] font-normal uppercase tracking-wider text-subtle ${
                  i > 0 ? "border-l" : "sticky left-0 z-[3] bg-surface"
                }`}
              >
                {group.name}
              </th>
            ))}
          </tr>
          <tr>
            {COLUMNS.map((column, i) => {
              const active = sort?.key === column.key;
              const Icon = !active ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;

              return (
                <th
                  key={column.key}
                  aria-sort={
                    active ? (sort.dir === 1 ? "ascending" : "descending") : undefined
                  }
                  className={`border-b border-line bg-surface p-0 font-normal ${
                    GROUP_START.has(column.key) ? "border-l" : ""
                  } ${i === 0 ? "sticky left-0 z-[3]" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => onSort(column.key)}
                    className={`group/sort flex w-full items-center gap-1 whitespace-nowrap px-3 py-2.5 font-display text-xs transition-colors hover:text-fg ${
                      isNumeric(column.kind) ? "justify-end" : ""
                    } ${active ? "text-fg" : "text-muted"}`}
                  >
                    {column.label}
                    <Icon
                      className={`size-3 transition-opacity ${
                        active ? "opacity-100" : "opacity-0 group-hover/sort:opacity-60"
                      }`}
                    />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody>
          {items.map((item) => (
            <tr key={item.resi} className="group/row">
              {COLUMNS.map((column, i) => {
                const base = `border-b border-line px-3 py-2.5 whitespace-nowrap transition-colors group-hover/row:bg-surface-2/60 ${
                  GROUP_START.has(column.key) ? "border-l" : ""
                } ${i === 0 ? "sticky left-0 z-[1] bg-surface" : ""}`;

                if (column.key === "resi") {
                  return (
                    <td key={column.key} className={`${base} font-mono text-[13px]`}>
                      {item.state === "done" && item.row.courier ? (
                        <a
                          href={`/${item.resi}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline-offset-4 hover:text-accent-text hover:underline"
                        >
                          {item.resi}
                        </a>
                      ) : (
                        item.resi
                      )}
                    </td>
                  );
                }

                if (item.state !== "done") {
                  return (
                    <td key={column.key} className={base}>
                      <div
                        className={`skeleton h-3.5 ${
                          item.state === "pending" ? "opacity-50" : ""
                        } ${column.width > 20 ? "w-36" : "w-14"}`}
                      />
                    </td>
                  );
                }

                if (column.key === "status") {
                  return (
                    <td key={column.key} className={base}>
                      <StatusBadge row={item.row} />
                    </td>
                  );
                }

                if (column.key === "link") {
                  const url = displayValue(column, item.row);
                  return (
                    <td key={column.key} className={`${base} text-xs`}>
                      {item.row.courier ? (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-muted underline-offset-4 hover:text-accent-text hover:underline"
                        >
                          {url.replace(/^https?:\/\//, "")}
                        </a>
                      ) : null}
                    </td>
                  );
                }

                const text = displayValue(column, item.row);

                return (
                  <td
                    key={column.key}
                    title={column.width >= 30 ? text : undefined}
                    className={`${base} ${
                      isNumeric(column.kind) ? "text-right tabular-nums" : ""
                    } ${column.kind === "date" ? "tabular-nums text-muted" : ""} ${
                      column.width >= 30 ? "max-w-64 truncate" : ""
                    }`}
                  >
                    {text || <span className="text-subtle">–</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
