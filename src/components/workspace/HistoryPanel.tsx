import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CATEGORY_META, type Category } from "@/lib/media";
import { History, RotateCcw, User, UserCheck } from "lucide-react";
import { toast } from "sonner";

type HistoryEntry = {
  id: string;
  media_id: string;
  from_category: Category | null;
  to_category: Category | null;
  source: "owner" | "client" | "system";
  actor_label: string | null;
  created_at: string;
  media_assets?: { file_name: string } | null;
};

export function HistoryPanel({ projectId }: { projectId: string }) {
  const qc = useQueryClient();

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ["history", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("selection_history")
        .select("id,media_id,from_category,to_category,source,actor_label,created_at,media_assets(file_name)")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as HistoryEntry[];
    },
  });

  const revert = async (id: string) => {
    const { error } = await supabase.rpc("revert_media_category", { _history_id: id });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Reverted");
    qc.invalidateQueries({ queryKey: ["media", projectId] });
    qc.invalidateQueries({ queryKey: ["history", projectId] });
  };

  return (
    <div className="flex flex-col h-full text-foreground">
      <div className="p-4 border-b border-border flex items-center gap-2">
        <History className="size-4 text-accent" />
        <h3 className="text-sm font-bold tracking-tight">Revision History</h3>
        <span className="ml-auto text-[10px] font-mono text-muted-foreground">{entries.length}</span>
      </div>
      <div className="flex-1 overflow-y-auto">
        {isLoading && <p className="p-4 text-xs text-muted-foreground">Loading…</p>}
        {!isLoading && entries.length === 0 && (
          <p className="p-4 text-xs text-muted-foreground">No changes yet. Start culling to see history.</p>
        )}
        <ul className="divide-y divide-border">
          {entries.map((e) => (
            <li key={e.id} className="p-3 text-xs hover:bg-panel-elevated/60 group">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {e.source === "client" ? (
                    <UserCheck className="size-3 text-sky-400 shrink-0" />
                  ) : (
                    <User className="size-3 text-muted-foreground shrink-0" />
                  )}
                  <span className="font-mono truncate text-[11px] text-foreground/90">
                    {e.media_assets?.file_name ?? "—"}
                  </span>
                </div>
                <button
                  onClick={() => revert(e.id)}
                  title="Roll back to previous"
                  className="opacity-0 group-hover:opacity-100 text-[10px] inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-border hover:border-accent hover:bg-accent hover:text-accent-foreground transition"
                >
                  <RotateCcw className="size-3" />
                  Revert
                </button>
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 text-[10px]">
                <Pill cat={e.from_category} />
                <span className="text-muted-foreground">→</span>
                <Pill cat={e.to_category} />
                <span className="ml-auto font-mono text-muted-foreground">
                  {new Date(e.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Pill({ cat }: { cat: Category | null }) {
  if (!cat) return <span className="px-1.5 py-0.5 rounded border border-border text-muted-foreground">unsorted</span>;
  const meta = CATEGORY_META[cat];
  return <span className={`px-1.5 py-0.5 rounded border ${meta.cls}`}>{meta.label}</span>;
}
