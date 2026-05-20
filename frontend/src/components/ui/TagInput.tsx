import { useState, useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { tagApi } from "@/lib/api/tags";
import { cn } from "@/lib/utils";

interface Props {
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
}

export function TagInput({ value, onChange, placeholder }: Props) {
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: allTags = [] } = useQuery({
    queryKey: ["tags"],
    queryFn: () => tagApi.list(),
    staleTime: 60_000,
  });

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const suggestions = allTags
    .filter((t) => !value.includes(t.name) && t.name.toLowerCase().includes(input.toLowerCase()))
    .slice(0, 8);

  const addTag = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || value.includes(trimmed)) return;
    onChange([...value, trimmed]);
    setInput("");
  };

  const removeTag = (name: string) => onChange(value.filter((t) => t !== name));

  return (
    <div ref={containerRef} className="relative">
      <div
        className={cn(
          "flex flex-wrap items-center gap-1 min-h-10 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm",
          open && "ring-2 ring-slate-900"
        )}
        onClick={() => setOpen(true)}
      >
        {value.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 bg-slate-100 text-slate-800 rounded px-2 py-0.5 text-xs">
            {tag}
            <button type="button" onClick={(e) => { e.stopPropagation(); removeTag(tag); }} className="hover:text-red-600">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          className="flex-1 min-w-[8rem] outline-none bg-transparent"
          value={input}
          onChange={(e) => { setInput(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              addTag(input);
            } else if (e.key === "Backspace" && !input && value.length > 0) {
              removeTag(value[value.length - 1]!);
            }
          }}
          placeholder={value.length === 0 ? placeholder : undefined}
        />
      </div>

      {open && (suggestions.length > 0 || input.trim()) && (
        <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg max-h-48 overflow-auto">
          {suggestions.map((t) => (
            <button
              key={t.id}
              type="button"
              className="block w-full text-left px-3 py-2 text-sm hover:bg-slate-50"
              onClick={() => addTag(t.name)}
            >
              {t.name}
            </button>
          ))}
          {input.trim() && !allTags.some((t) => t.name === input.trim()) && (
            <button
              type="button"
              className="block w-full text-left px-3 py-2 text-sm hover:bg-slate-50 text-slate-700 italic"
              onClick={() => addTag(input)}
            >
              + Tạo tag mới "{input.trim()}"
            </button>
          )}
        </div>
      )}
    </div>
  );
}
