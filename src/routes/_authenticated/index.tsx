import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ArrowUpRight, Camera, CheckCircle2, Clock, Images, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { getSignedUrls } from "@/lib/media";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Dashboard — Atelier" },
      { name: "description", content: "Your studio at a glance: active projects, files uploaded, and selection progress." },
    ],
  }),
  component: Dashboard,
});

type Project = {
  id: string;
  name: string;
  client_name: string | null;
  shoot_date: string | null;
  cover_path: string | null;
  created_at: string;
};

type ProjectWithStats = Project & {
  total: number;
  selected: number;
  cover_url: string | null;
};

async function fetchProjects(): Promise<ProjectWithStats[]> {
  const { data: projects, error } = await supabase
    .from("projects")
    .select("id,name,client_name,shoot_date,cover_path,created_at")
    .order("created_at", { ascending: false });
  if (error) throw error;
  if (!projects || projects.length === 0) return [];

  const ids = projects.map((p) => p.id);
  const { data: media, error: e2 } = await supabase
    .from("media_assets")
    .select("project_id,category")
    .in("project_id", ids);
  if (e2) throw e2;

  const stats = new Map<string, { total: number; selected: number }>();
  ids.forEach((id) => stats.set(id, { total: 0, selected: 0 }));
  media?.forEach((m) => {
    const s = stats.get(m.project_id)!;
    s.total += 1;
    if (m.category && m.category !== "reject") s.selected += 1;
  });

  const coverPaths = projects.map((p) => p.cover_path).filter(Boolean) as string[];
  const signed = await getSignedUrls(coverPaths).catch(() => new Map<string, string>());

  return projects.map((p) => ({
    ...p,
    total: stats.get(p.id)?.total ?? 0,
    selected: stats.get(p.id)?.selected ?? 0,
    cover_url: p.cover_path ? signed.get(p.cover_path) ?? null : null,
  }));
}

function Dashboard() {
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const totals = projects.reduce(
    (acc, p) => {
      acc.total += p.total;
      acc.selected += p.selected;
      return acc;
    },
    { total: 0, selected: 0 },
  );

  const stats = [
    { label: "Active Projects", value: String(projects.length), sub: "your studio", icon: Camera },
    { label: "Uploaded Files", value: totals.total.toLocaleString(), sub: "across all projects", icon: Images },
    { label: "Selected Photos", value: totals.selected.toLocaleString(), sub: "shortlisted or final", icon: CheckCircle2 },
    { label: "In Progress", value: String(projects.filter((p) => p.total > 0 && p.selected < p.total).length), sub: "needs review", icon: Clock },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <header className="sticky top-0 z-10 backdrop-blur-md bg-background/80 border-b border-border px-10 py-5 flex items-center justify-between">
        <div>
          <h1 className="font-serif italic text-3xl text-foreground">Studio Dashboard</h1>
          <p className="text-xs uppercase tracking-widest text-muted-foreground mt-1">
            Welcome back
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-4 py-2 rounded-lg text-sm font-medium shadow-glow-accent hover:opacity-90 transition"
        >
          <Plus className="size-4" /> New Project
        </Link>
      </header>

      <div className="px-10 py-8 space-y-10">
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((s) => (
            <div key={s.label} className="bg-panel border border-border rounded-2xl p-5 flex flex-col gap-3 hover:border-accent/30 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">{s.label}</span>
                <s.icon className="size-4 text-muted-foreground" />
              </div>
              <div className="font-serif text-4xl text-foreground">{s.value}</div>
              <div className="text-xs text-muted-foreground">{s.sub}</div>
            </div>
          ))}
        </section>

        <section>
          <div className="flex items-end justify-between mb-5">
            <div>
              <h2 className="font-serif italic text-2xl">Your Projects</h2>
              <p className="text-xs text-muted-foreground mt-1">
                Pick up a session or jump into selection.
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="bg-panel border border-border rounded-2xl h-72 animate-pulse" />
              ))}
            </div>
          ) : projects.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {projects.map((p) => {
                const progress = p.total > 0 ? Math.round(((p.selected) / p.total) * 100) : 0;
                return (
                  <Link
                    key={p.id}
                    to="/workspace/$projectId"
                    params={{ projectId: p.id }}
                    className="group bg-panel border border-border rounded-2xl overflow-hidden hover:border-accent/40 transition-all hover:-translate-y-0.5"
                  >
                    <div className="aspect-[4/3] overflow-hidden bg-panel-elevated relative">
                      {p.cover_url ? (
                        <img src={p.cover_url} alt={p.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                          <Images className="size-10 opacity-30" />
                        </div>
                      )}
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-background/70 backdrop-blur-md border border-border text-[10px] uppercase tracking-widest font-bold">
                        {p.total === 0 ? "Empty" : progress === 100 ? "Done" : "In Selection"}
                      </div>
                    </div>
                    <div className="p-5">
                      <h3 className="font-serif italic text-xl">{p.name}</h3>
                      <p className="text-[10px] uppercase tracking-widest text-muted-foreground mt-0.5">
                        {p.client_name ? `${p.client_name} · ` : ""}
                        {p.total.toLocaleString()} assets
                      </p>
                      <div className="flex items-center justify-between text-[10px] font-bold text-muted-foreground my-2 uppercase tracking-widest">
                        <span>Selection</span>
                        <span className="font-mono text-foreground">{progress}%</span>
                      </div>
                      <div className="h-1 w-full bg-background rounded-full overflow-hidden">
                        <div className="h-full bg-accent transition-all" style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="bg-panel border border-dashed border-border rounded-2xl p-14 flex flex-col items-center text-center">
      <div className="size-14 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center mb-5">
        <ArrowUpRight className="size-6 text-accent" />
      </div>
      <h3 className="font-serif italic text-2xl">No projects yet</h3>
      <p className="text-sm text-muted-foreground mt-2 max-w-sm">
        Create your first project to start uploading raw wedding media.
      </p>
      <Link
        to="/upload"
        className="mt-5 px-5 py-2.5 bg-accent text-accent-foreground text-sm font-medium rounded-lg shadow-glow-accent hover:opacity-90"
      >
        Start a project
      </Link>
    </div>
  );
}
