"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { NoResults } from "./page";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Value used for sorting; column is sortable when provided. */
  sortValue?: (row: T) => string | number;
  className?: string;
  align?: "start" | "end" | "center";
}

export interface DataTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  /** Mobile card renderer (< lg). Required: cards are designed per list, not auto-generated. */
  card: (row: T) => ReactNode;
  rowHref?: (row: T) => string;
  onRowClick?: (row: T) => void;
  pageSize?: number;
  empty?: ReactNode;
  className?: string;
  initialSort?: { key: string; dir: "asc" | "desc" };
}

/** Table on large screens, cards on mobile. Paginates with "show more". */
export function DataTable<T>({ rows, columns, rowKey, card, rowHref, onRowClick, pageSize = 30, empty, className, initialSort }: DataTableProps<T>) {
  const t = useTranslations("common");
  const router = useRouter();
  const [limit, setLimit] = useState(pageSize);
  const [sort, setSort] = useState(initialSort);

  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key);
    if (!col?.sortValue || !sort) return rows;
    const get = col.sortValue;
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      return (typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb))) * dir;
    });
  }, [rows, columns, sort]);

  if (rows.length === 0) return <>{empty ?? <NoResults />}</>;
  const visible = sorted.slice(0, limit);
  const alignClass = (a?: Column<T>["align"]) => (a === "end" ? "text-end" : a === "center" ? "text-center" : "text-start");

  return (
    <div className={className}>
      {/* Mobile cards */}
      <ul className="flex flex-col gap-2.5 lg:hidden">
        {visible.map((row) => {
          const href = rowHref?.(row);
          const content = card(row);
          return (
            <li key={rowKey(row)} className="animate-fade-in">
              {href ? (
                <Link href={href} className="block rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition active:scale-[0.99]">
                  {content}
                </Link>
              ) : onRowClick ? (
                <button type="button" onClick={() => onRowClick(row)} className="block w-full rounded-2xl bg-white p-4 text-start shadow-card ring-1 ring-ink-100 transition active:scale-[0.99]">
                  {content}
                </button>
              ) : (
                <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">{content}</div>
              )}
            </li>
          );
        })}
      </ul>

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-ink-100 lg:block">
        <table className="w-full text-sm">
          <thead className="bg-ink-50/70 text-xs uppercase tracking-wide text-ink-500">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={cn("px-4 py-3 font-semibold", alignClass(c.align), c.className)}>
                  {c.sortValue ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 uppercase hover:text-ink-800"
                      onClick={() => setSort((s) => ({ key: c.key, dir: s?.key === c.key && s.dir === "asc" ? "desc" : "asc" }))}
                    >
                      {c.header}
                      {sort?.key === c.key && <span aria-hidden>{sort.dir === "asc" ? "↑" : "↓"}</span>}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
              {(rowHref || onRowClick) && <th className="w-10" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {visible.map((row) => {
              const href = rowHref?.(row);
              return (
                <tr
                  key={rowKey(row)}
                  className={cn("group transition-colors", (href || onRowClick) && "cursor-pointer hover:bg-brand-50/40")}
                  onClick={href ? () => router.push(href) : onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((c, i) => (
                    <td key={c.key} className={cn("px-4 py-3 align-middle", alignClass(c.align), c.className)}>
                      {href && i === 0 ? (
                        <Link href={href} className="font-medium text-ink-900 hover:text-brand-700" onClick={(e) => e.stopPropagation()}>
                          {c.cell(row)}
                        </Link>
                      ) : (
                        c.cell(row)
                      )}
                    </td>
                  ))}
                  {(href || onRowClick) && (
                    <td className="px-3 text-ink-300 group-hover:text-brand-600">
                      <ChevronRight className="size-4 rtl:-scale-x-100" />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {sorted.length > limit && (
        <div className="mt-4 flex justify-center">
          <Button variant="secondary" onClick={() => setLimit((l) => l + pageSize)}>
            {t("actions.more")} · {t("rowsCount", { n: sorted.length - limit })}
          </Button>
        </div>
      )}
    </div>
  );
}
