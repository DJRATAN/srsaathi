import { useState } from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon, X } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

function parseIsoDate(value: string): Date | undefined {
  if (!value) return undefined;
  const parts = value.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return undefined;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function DatePickerField({
  value,
  onChange,
  placeholder = "Select shoot date",
  variant = "default",
  className,
}: {
  value: string;
  onChange: (nextIsoDate: string) => void;
  placeholder?: string;
  variant?: "default" | "dark";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = parseIsoDate(value);
  const isDark = variant === "dark";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className="relative flex items-center w-full">
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              "w-full flex items-center gap-2 text-left text-sm transition cursor-pointer",
              isDark
                ? "bg-[#161b22] border border-white/10 rounded-xl px-3 py-2 text-white hover:border-white/25"
                : "bg-panel border border-border rounded-xl px-3 py-2.5 text-foreground hover:border-accent/60",
              value ? "pr-8" : "",
              className
            )}
          >
            <CalendarIcon
              className={cn(
                "size-4 shrink-0",
                isDark ? "text-slate-400" : "text-muted-foreground"
              )}
            />
            <span
              className={cn(
                "flex-1 truncate",
                !selected && (isDark ? "text-slate-500" : "text-muted-foreground")
              )}
            >
              {selected ? format(selected, "dd MMM yyyy") : placeholder}
            </span>
          </button>
        </PopoverTrigger>

        {value && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
            }}
            aria-label="Clear date"
            className={cn(
              "absolute right-2.5 p-1 rounded-md transition",
              isDark
                ? "text-slate-400 hover:text-white hover:bg-white/10"
                : "text-muted-foreground hover:text-foreground hover:bg-background"
            )}
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      <PopoverContent
        align="start"
        className={cn(
          "w-auto p-0 z-[100] shadow-2xl",
          isDark
            ? "bg-[#0d1117] text-slate-200 border-white/10"
            : "bg-popover text-popover-foreground border-border"
        )}
      >
        <Calendar
          mode="single"
          captionLayout="dropdown"
          startMonth={new Date(2020, 0)}
          endMonth={new Date(2035, 11)}
          selected={selected}
          defaultMonth={selected ?? new Date()}
          onSelect={(date) => {
            onChange(date ? toIsoDate(date) : "");
            if (date) setOpen(false);
          }}
          className={isDark ? "bg-[#0d1117] text-slate-200 [color-scheme:dark]" : "bg-popover text-popover-foreground [color-scheme:dark]"}
        />
        <div
          className={cn(
            "px-3 pb-3 pt-1 flex items-center justify-between border-t text-xs",
            isDark ? "border-white/10" : "border-border"
          )}
        >
          <button
            type="button"
            onClick={() => {
              onChange(toIsoDate(new Date()));
              setOpen(false);
            }}
            className={cn(
              "font-semibold hover:underline",
              isDark ? "text-sky-400" : "text-accent"
            )}
          >
            Today
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className={isDark ? "text-slate-400 hover:text-white" : "text-muted-foreground hover:text-foreground"}
            >
              Clear
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
