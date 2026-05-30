import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getSignedUrls } from "@/lib/media";
import { FolderOpen, Upload, Plus, Calendar, Image as ImageIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/projects")({
  head: () => ({ meta: [{ title: "Projects — Media Workspace" }] }),
  component: ProjectsPage,
  errorComponent: ({ error }) => (
    <div className="p-8 text-destructive">Couldn't load projects: {error.message}</div>
  ),
  notFoundComponent: () => <div className="p-8">Not found</div>,
});

type ProjectRow = {
  id: string;
  name: string;
  client_name: string | null;
  shoot_date: string | null;
  cover_path: string | null;
  created_at: string;
  count: number;
};

function ProjectsPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["projects-dashboard"],
    queryFn: async (): Promise<ProjectRow[]> => {
      const { data: projects, error: pErr } = await supabase
        .from("projects")
        .select("id,name,client_name,shoot_date,cover_path,created_at")
        .order("created_at", { ascending: false });
      if (pErr) throw pErr;

      const ids = (projects ?? []).map((p) => p.id);
      let counts: Record<string, number> = {};
      if (ids.length) {
        const { data: media } = await supabase
          .from("media_assets")
          .select("project_id")
          .in("project_id", ids);
        media?.forEach((m: any) => {
          counts[m.project_id] = (counts[m.project_id] ?? 0) + 1;
        });
      }

      const covers = (projects ?? []).map((p) => p.cover_path).filter(Boolean) as string[];
      const signed = covers.length ? await getSignedUrls(covers) : new Map<string, string>();

      return (projects ?? []).map((p) => ({
        ...p,
        count: counts[p.id] ?? 0,
        cover_path: p.cover_path ? signed.get(p.cover_path) ?? null : null,
      }));
    },
  });

  return (
    <div className="h-full overflow-auto">
      <div className="max-w-7xl mx-auto px-8 py-10">
        <div className="flex items-end justify-between mb-8">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
              Media Workspace
            </p>
            <h1 className="text-4xl font-bold tracking-tight">Projects</h1>
            <p className="text-sm text-muted-foreground mt-2">
              Upload raw media, sort selections, and deliver finals.
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              to="/import"
              className="px-4 py-2.5 rounded-xl border border-border text-sm font-semibold hover:bg-panel transition"
            >
              Bulk Import
            </Link>
            <Link
              to="/upload"
              className="px-4 py-2.5 rounded-xl bg-accent text-accent-foreground text-sm font-semibold shadow-glow-accent hover:opacity-90 transition inline-flex items-center gap-2"
            >
              <Plus className="size-4" /> New Project
            </Link>
          </div>
        </div>

        {isLoading && <div className="text-muted-foreground text-sm">Loading…</div>}
        {error && <div className="text-destructive text-sm">{(error as Error).message}</div>}

        {!isLoading && (data?.length ?? 0) === 0 && (
          <div className="border border-dashed border-border rounded-2xl p-16 text-center">
            <div className="size-14 rounded-2xl bg-accent/10 border border-accent/20 mx-auto flex items-center justify-center mb-4">
              <Upload className="size-6 text-accent" />
            </div>
            <h2 className="text-xl font-semibold mb-2">No projects yet</h2>
            <p className="text-sm text-muted-foreground mb-6">
              Create your first project to start uploading raw media.
            </p>
            <Link
              to="/upload"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-accent text-accent-foreground text-sm font-semibold"
            >
              <Plus className="size-4" /> Create Project
            </Link>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {data?.map((p) => (
            <Link
              key={p.id}
              to="/workspace/$projectId"
              params={{ projectId: p.id }}
              className="group rounded-2xl overflow-hidden border border-border bg-panel hover:border-accent/40 transition"
            >
              <div className="aspect-[4/3] bg-background relative overflow-hidden">
                {p.cover_path ? (
                  <img
                    src={p.cover_path}
                    alt={p.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                    <FolderOpen className="size-10" />
                  </div>
                )}
              </div>
              <div className="p-4">
                <h3 className="font-semibold text-foreground truncate">{p.name}</h3>
                {p.client_name && (
                  <p className="text-xs text-muted-foreground truncate mt-1">{p.client_name}</p>
                )}
                <div className="flex items-center gap-3 mt-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <ImageIcon className="size-3" /> {p.count} items
                  </span>
                  {p.shoot_date && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="size-3" />
                      {new Date(p.shoot_date).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
