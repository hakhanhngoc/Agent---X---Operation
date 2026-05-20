import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { serverApi } from "@/lib/api/inventory";
import { databaseApi } from "@/lib/api/databases";
import { applicationApi } from "@/lib/api/applications";
import type { CiSearchFilter } from "@/types/inventory";

type CiKind = "server" | "database" | "application";

interface MinimalCi { id: number; code: string; name: string }

export interface PickedCi {
  id: number;
  type: CiKind;
  code: string;
  name: string;
}

interface Props {
  value?: PickedCi;
  onChange: (picked: PickedCi | undefined) => void;
  placeholder?: string;
}

export function CiSearchPicker({ value, onChange, placeholder }: Props) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const filter: CiSearchFilter = useMemo(() => ({ q: search || undefined }), [search]);

  const { data: servers } = useQuery({
    queryKey: ["picker", "servers", search],
    queryFn: () => serverApi.list(filter, 0, 5),
    enabled: open,
    staleTime: 30_000,
  });
  const { data: dbs } = useQuery({
    queryKey: ["picker", "databases", search],
    queryFn: () => databaseApi.list(filter, 0, 5),
    enabled: open,
    staleTime: 30_000,
  });
  const { data: apps } = useQuery({
    queryKey: ["picker", "applications", search],
    queryFn: () => applicationApi.list(filter, 0, 5),
    enabled: open,
    staleTime: 30_000,
  });

  const pick = (type: CiKind, c: MinimalCi) => {
    onChange({ id: c.id, type, code: c.code, name: c.name });
    setOpen(false);
    setSearch("");
  };

  return (
    <div ref={containerRef} className="relative">
      {value ? (
        <div className="flex items-center justify-between rounded-md border border-slate-300 bg-white px-3 py-2 text-sm h-10">
          <span className="text-slate-900">
            <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 mr-2">{value.type}</span>
            <span className="font-medium">{value.code}</span>
            <span className="text-slate-500 ml-2">{value.name}</span>
          </span>
          <button type="button" onClick={() => onChange(undefined)} className="text-slate-400 hover:text-red-600">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            placeholder={placeholder}
            className="pl-9"
          />
        </div>
      )}

      {open && (servers || dbs || apps) && (
        <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg max-h-72 overflow-auto">
          <Section title="Servers" items={servers?.content ?? []} kind="server" onPick={pick} />
          <Section title="Databases" items={dbs?.content ?? []} kind="database" onPick={pick} />
          <Section title="Applications" items={apps?.content ?? []} kind="application" onPick={pick} />
          {!servers?.content?.length && !dbs?.content?.length && !apps?.content?.length && (
            <div className="px-3 py-3 text-xs text-slate-500">—</div>
          )}
        </div>
      )}
    </div>
  );
}

function Section({
  title,
  items,
  kind,
  onPick,
}: {
  title: string;
  items: MinimalCi[];
  kind: CiKind;
  onPick: (kind: CiKind, c: MinimalCi) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wide text-slate-400 font-semibold">{title}</div>
      {items.map((c) => (
        <button
          key={c.id}
          type="button"
          className="block w-full text-left px-3 py-2 text-sm hover:bg-slate-50"
          onClick={() => onPick(kind, c)}
        >
          <div className="font-medium">{c.code}</div>
          <div className="text-xs text-slate-500">{c.name}</div>
        </button>
      ))}
    </div>
  );
}
