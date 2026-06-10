import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  width?: string;
}

interface Props<T> {
  data: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  onRowClick?: (row: T) => void;
  emptyMessage?: ReactNode;
  loading?: boolean;
}

export function DataTable<T>({ data, columns, rowKey, onRowClick, emptyMessage, loading }: Props<T>) {
  const { t } = useTranslation();
  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">{t("common.loading")}</div>;
  }
  if (data.length === 0) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        {emptyMessage ?? t("common.no_data")}
      </div>
    );
  }

  return (
    <div className="overflow-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={cn("text-left px-4 py-2 font-medium text-slate-700", c.className)}
                style={c.width ? { width: c.width } : undefined}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr
              key={rowKey(row)}
              className={cn(
                "border-b border-slate-100 last:border-0",
                onRowClick && "cursor-pointer hover:bg-slate-50"
              )}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((c) => (
                <td key={c.key} className={cn("px-4 py-2", c.className)}>
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
