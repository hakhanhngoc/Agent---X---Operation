import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Search, X } from "lucide-react";
import { Input } from "./Input";
import { userApi, type UserSummary } from "@/lib/api/users";
import { cn } from "@/lib/utils";

interface Props {
  value?: number;
  onChange: (userId: number | undefined) => void;
  placeholder?: string;
}

export function UserSelect({ value, onChange, placeholder }: Props) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Resolve display label for current value
  const { data: selectedUser } = useQuery({
    queryKey: ["users", value],
    queryFn: () => userApi.getById(value!),
    enabled: value != null,
    staleTime: 60_000,
  });

  const { data: results } = useQuery({
    queryKey: ["users", "search", search],
    queryFn: () => userApi.search(search, 0, 8),
    enabled: open,
    staleTime: 30_000,
  });

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const pick = (u: UserSummary) => {
    onChange(u.id);
    setOpen(false);
    setSearch("");
  };

  return (
    <div ref={containerRef} className="relative">
      {value && selectedUser ? (
        <div className="flex items-center justify-between rounded-md border border-slate-300 bg-white px-3 py-2 text-sm h-10">
          <span className="text-slate-900">
            {selectedUser.fullName ?? selectedUser.username}
            <span className="text-slate-500 ml-2">{selectedUser.email}</span>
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
            placeholder={placeholder ?? t("users.search_placeholder")}
            className="pl-9"
          />
        </div>
      )}

      {open && results && results.content.length > 0 && (
        <div className={cn(
          "absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg max-h-64 overflow-auto"
        )}>
          {results.content.map((u) => (
            <button
              key={u.id}
              type="button"
              className="block w-full text-left px-3 py-2 text-sm hover:bg-slate-50"
              onClick={() => pick(u)}
            >
              <div className="font-medium">{u.fullName ?? u.username}</div>
              <div className="text-xs text-slate-500">{u.username} · {u.email}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
