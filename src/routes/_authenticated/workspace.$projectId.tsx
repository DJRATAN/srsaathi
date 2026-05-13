import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Category,
  CATEGORY_META,
  CATEGORY_VALUES,
  getSignedUrls,
} from "@/lib/media";
import {
  ChevronLeft,
  ChevronRight,
  Share2,
  Sparkles,
  Star,
  Flame,
  Heart,
  X,
  Film,
  BookImage,
  Images,
  ArrowLeft,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/workspace/$projectId")({
  head: () => ({
    meta: [
      { title: "Selection — Atelier" },
      { name: "description", content: "Cull and categorize uploaded wedding photos with keyboard-fast precision." },
    ],
  }),
  component: Workspace,
});

type Asset = {
  id: string;
  file_name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  category: Category | null;
  created_at: string;
};

const ICONS: Record<Category, React.ComponentType<{ className?: string }>> = {
  final: Star,
  must_edit: Flame,
  shortlist: Heart,
  reject: X,
  reel: Film,
  album: BookImage,
};

function Workspace() {
  const { projectId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [index, setIndex] = useState(0);

  const projectQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("id,name,client_name,shoot_date")
        .eq("id", projectId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const mediaQuery = useQuery({
    queryKey: ["media", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("media_assets")
        .select("id,file_name,storage_path,mime_type,size_bytes,category,created_at")
        .eq("project_id", projectId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      const assets = (data ?? []) as Asset[];
      const paths = assets.map((a) => a.storage_path);
      const signed = await getSignedUrls(paths).catch(() => new Map<string, string>());
      return assets.map((a) => ({ ...a, url: signed.get(a.storage_path) ?? null }));
    },
  });

  const assets = mediaQuery.data ?? [];
  const current = assets[index];

  const counts = useMemo(() => {
    const c: Record<Category, number> = { final: 0, must_edit: 0, shortlist: 0, reject: 0, reel: 0, album: 0 };
    assets.forEach((a) => { if (a.category) c[a.category]++; });
    return c;
  }, [assets]);

  const labeled = assets.filter((a) => a.category).length;
  const progress = assets.length ? Math.round((labeled / assets.length) * 100) : 0;

  const setCategory = async (cat: Category) => {
    if (!current) return;
    const previous = current.category;
    // optimistic
    qc.setQueryData<typeof assets>(["media", projectId], (prev) =>
      (prev ?? []).map((a) => a.id === current.id ? { ...a, category: cat } : a),
    );
    setIndex((i) => Math.min(i + 1, assets.length - 1));

    const { error } = await supabase
      .from("media_assets")
      .update({ category: cat })
      .eq("id", current.id);
    if (error) {
      qc.setQueryData<typeof assets>(["media", projectId], (prev) =>
        (prev ?? []).map((a) => a.id === current.id ? { ...a, category: previous } : a),
      );
      toast.error(error.message);
    }
  };

  const next = () => setIndex((i) => Math.min(i + 1, Math.max(assets.length - 1, 0)));
  const prev = () => setIndex((i) => Math.max(i - 1, 0));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowRight") { e.preventDefault(); next(); return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); prev(); return; }
      const cat = CATEGORY_VALUES.find((c) => CATEGORY_META[c].shortKey === e.key);
      if (cat) { e.preventDefault(); setCategory(cat); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Clamp index when data length changes
  useEffect(() => {
    if (index >= assets.length) setIndex(Math.max(assets.length - 1, 0));
  }, [assets.length, index]);

  if (projectQuery.isLoading || mediaQuery.isLoading) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        <Sparkles className="size-5 animate-pulse text-accent" />
      </div>
    );
  }

  if (!projectQuery.data) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-4 text-center px-6">
        <p className="text-muted-foreground">Project not found.</p>
        <Link to="/" className="text-accent text-sm">Back to dashboard</Link>
      </div>
    );
  }

  const project = projectQuery.data;

  return (
    <div className="flex h-full">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r border-border bg-sidebar flex flex-col">
        <div className="p-5 border-b border-border">
          <button
            onClick={() => navigate({ to: "/" })}
            className="text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground inline-flex items-center gap-1 mb-3"
          >
            <ArrowLeft className="size-3" /> All projects
          </button>
          <h2 className="font-serif italic text-2xl text-foreground">{project.name}</h2>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">
            {project.client_name ?? "Wedding selection"}
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          <div>
            <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-3">
              Folders
            </h3>
            <div className="space-y-1">
              <Folder name="All Assets" count={assets.length} active />
              <Folder name="Unsorted" count={assets.length - labeled} muted />
              {CATEGORY_VALUES.map((c) => (
                <Folder key={c} name={CATEGORY_META[c].label} count={counts[c]} accent={CATEGORY_META[c].cls.split(" ").find((s) => s.startsWith("text-"))} />
              ))}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-border">
          <Link
            to="/upload"
            className="block w-full text-center bg-accent text-accent-foreground py-2.5 rounded-lg text-sm font-medium shadow-glow-accent hover:opacity-90 transition"
          >
            Add more files
          </Link>
        </div>
      </aside>

      {/* Stage */}
      <section className="flex-1 min-w-0 flex flex-col bg-background relative">
        <header className="h-14 border-b border-border flex items-center justify-between px-6 bg-background/80 backdrop-blur-md">
          <div className="flex items-center gap-5 min-w-0">
            <span className="text-sm font-mono text-muted-foreground truncate">
              {current?.file_name ?? "—"}
            </span>
            {current?.size_bytes && (
              <>
                <div className="h-4 w-px bg-border" />
                <span className="text-[11px] font-mono text-muted-foreground">
                  {(current.size_bytes / (1024 * 1024)).toFixed(1)} MB
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            {current?.category && (
              <div className={`flex items-center gap-2 px-3 py-1 rounded-full border text-[10px] uppercase tracking-widest font-bold ${CATEGORY_META[current.category].cls}`}>
                {CATEGORY_META[current.category].label}
              </div>
            )}
            <span className="text-[10px] font-mono text-muted-foreground">
              {assets.length === 0 ? 0 : index + 1} / {assets.length}
            </span>
            <button className="px-3 py-1.5 border border-border rounded-md text-xs font-medium hover:bg-panel inline-flex items-center gap-1.5">
              <Share2 className="size-3.5" /> Share
            </button>
          </div>
        </header>

        {/* Preview */}
        <div className="flex-1 p-6 flex items-center justify-center overflow-hidden relative">
          {assets.length === 0 ? (
            <div className="text-center max-w-md">
              <Images className="size-10 text-muted-foreground/40 mx-auto" />
              <h3 className="font-serif italic text-2xl mt-4">No media yet</h3>
              <p className="text-sm text-muted-foreground mt-2">
                Upload raw photos and videos to start sorting.
              </p>
              <Link
                to="/upload"
                className="mt-5 inline-block px-5 py-2.5 bg-accent text-accent-foreground text-sm font-medium rounded-lg shadow-glow-accent"
              >
                Upload media
              </Link>
            </div>
          ) : (
            <>
              <button
                onClick={prev}
                className="absolute left-4 top-1/2 -translate-y-1/2 size-11 rounded-full bg-panel/80 backdrop-blur-md border border-border flex items-center justify-center hover:bg-panel transition z-10"
                aria-label="Previous"
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                onClick={next}
                className="absolute right-4 top-1/2 -translate-y-1/2 size-11 rounded-full bg-panel/80 backdrop-blur-md border border-border flex items-center justify-center hover:bg-panel transition z-10"
                aria-label="Next"
              >
                <ChevronRight className="size-5" />
              </button>
              <Preview asset={current as (Asset & { url: string | null }) | undefined} />
            </>
          )}
        </div>

        {/* Action bar */}
        {assets.length > 0 && (
          <div className="border-t border-border bg-panel">
            <div className="px-6 py-4 flex items-center gap-6">
              <div className="hidden xl:flex flex-col gap-1.5">
                <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
                  Shortcuts
                </span>
                <div className="flex gap-2">
                  <kbd className="bg-background border border-border px-1.5 py-0.5 rounded text-[10px] font-mono text-accent">←</kbd>
                  <kbd className="bg-background border border-border px-1.5 py-0.5 rounded text-[10px] font-mono text-accent">→</kbd>
                </div>
              </div>

              <div className="flex-1 flex items-center justify-center gap-2 flex-wrap">
                {CATEGORY_VALUES.map((c) => {
                  const meta = CATEGORY_META[c];
                  const Icon = ICONS[c];
                  return (
                    <button
                      key={c}
                      onClick={() => setCategory(c)}
                      className={`h-12 px-4 rounded-xl border flex items-center gap-2.5 transition hover:scale-[1.02] ${meta.cls}`}
                    >
                      <kbd className="bg-background/40 px-1.5 py-0.5 rounded text-[10px] font-mono">
                        {meta.shortKey}
                      </kbd>
                      <Icon className="size-3.5" />
                      <span className="text-xs font-bold uppercase tracking-tight">{meta.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="w-44 shrink-0">
                <div className="flex justify-between text-[10px] font-bold text-muted-foreground mb-1.5 uppercase tracking-widest">
                  <span>Progress</span>
                  <span className="font-mono text-foreground">{progress}%</span>
                </div>
                <div className="h-1.5 w-full bg-background rounded-full overflow-hidden">
                  <div className="h-full bg-accent transition-all duration-300" style={{ width: `${progress}%` }} />
                </div>
              </div>
            </div>

            {/* Filmstrip */}
            <div className="border-t border-border px-6 py-3 flex gap-2 overflow-x-auto scrollbar-hide">
              {assets.map((a, i) => {
                const meta = a.category ? CATEGORY_META[a.category] : null;
                const url = (a as Asset & { url: string | null }).url;
                return (
                  <button
                    key={a.id}
                    onClick={() => setIndex(i)}
                    className={`relative h-16 aspect-[3/2] shrink-0 rounded-md overflow-hidden border-2 transition ${i === index ? "border-accent shadow-glow-accent" : "border-transparent opacity-60 hover:opacity-100"}`}
                  >
                    {url ? (
                      <img src={url} alt={a.file_name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-panel-elevated flex items-center justify-center text-muted-foreground">
                        <Film className="size-4" />
                      </div>
                    )}
                    {meta && <span className={`absolute bottom-1 right-1 size-2 rounded-full ${meta.dot}`} />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function Preview({ asset }: { asset: (Asset & { url: string | null }) | undefined }) {
  if (!asset) return null;
  const isVideo = asset.mime_type?.startsWith("video/");
  if (!asset.url) {
    return (
      <div className="text-center text-muted-foreground">
        <Sparkles className="size-5 animate-pulse text-accent mx-auto" />
      </div>
    );
  }
  if (isVideo) {
    return (
      <video
        key={asset.id}
        src={asset.url}
        controls
        className="max-w-full max-h-[calc(100vh-340px)] rounded-sm shadow-elevated border border-border"
      />
    );
  }
  return (
    <img
      key={asset.id}
      src={asset.url}
      alt={asset.file_name}
      className="max-w-full max-h-[calc(100vh-340px)] rounded-sm shadow-elevated border border-border object-contain animate-in fade-in duration-300"
    />
  );
}

function Folder({
  name, count, active, muted, accent,
}: { name: string; count: number; active?: boolean; muted?: boolean; accent?: string }) {
  return (
    <div
      className={[
        "w-full flex items-center justify-between px-3 py-2 rounded-md text-sm transition",
        active ? "bg-accent/10 text-accent" : "hover:bg-panel",
        muted ? "text-muted-foreground" : "",
        accent ?? "",
      ].join(" ")}
    >
      <span>{name}</span>
      <span className="text-[10px] font-mono opacity-70">{count}</span>
    </div>
  );
}
