import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchSharedProject,
  fetchSharedMedia,
  setSharedMediaCategory,
  type SharedAsset,
} from "@/lib/share";
import {
  CATEGORY_META,
  CATEGORY_VALUES,
  getSignedUrls,
  type Category,
} from "@/lib/media";
import { ChevronLeft, ChevronRight, Sparkles, Star, Flame, Heart, X, Film, BookImage, Images } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/review/$token")({
  head: () => ({
    meta: [
      { title: "Review your selection — SRsaathi" },
      { name: "description", content: "Browse and select your favorite photos." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ReviewPage,
});

const ICONS: Record<Category, React.ComponentType<{ className?: string }>> = {
  final: Star, must_edit: Flame, shortlist: Heart, reject: X, reel: Film, album: BookImage,
};

function ReviewPage() {
  const { token } = Route.useParams();
  const qc = useQueryClient();
  const [index, setIndex] = useState(0);
  const [urls, setUrls] = useState<Map<string, string>>(new Map());

  const projectQuery = useQuery({
    queryKey: ["share-project", token],
    queryFn: () => fetchSharedProject(token),
    retry: false,
  });

  const mediaQuery = useQuery({
    queryKey: ["share-media", token],
    queryFn: () => fetchSharedMedia(token),
    enabled: projectQuery.isSuccess,
  });

  const assets: SharedAsset[] = mediaQuery.data ?? [];

  // sign URLs in chunked waves so 100+ file shoots load cleanly
  useEffect(() => {
    if (assets.length === 0) return;
    let active = true;
    const paths = assets.map((a) => a.storage_path);
    getSignedUrls(paths)
      .then((m) => {
        if (active) setUrls(m);
      })
      .catch((err) => {
        console.error("Failed to sign review media URLs:", err);
        if (active) toast.error("Unable to load media files. Please verify access permissions.");
      });
    return () => {
      active = false;
    };
  }, [assets]);

  const current = assets[index];

  const counts = useMemo(() => {
    const c: Record<Category, number> = { final: 0, must_edit: 0, shortlist: 0, reject: 0, reel: 0, album: 0 };
    assets.forEach((a) => { if (a.category) c[a.category]++; });
    return c;
  }, [assets]);

  const canCategorize = projectQuery.data?.can_categorize ?? false;

  const setCategory = async (cat: Category) => {
    if (!current || !canCategorize) return;
    const prevCat = current.category;
    qc.setQueryData<SharedAsset[]>(["share-media", token], (prev) =>
      (prev ?? []).map((a) => a.id === current.id ? { ...a, category: cat } : a));
    setIndex((i) => Math.min(i + 1, assets.length - 1));
    try {
      await setSharedMediaCategory(token, current.id, cat);
    } catch (e) {
      qc.setQueryData<SharedAsset[]>(["share-media", token], (prev) =>
        (prev ?? []).map((a) => a.id === current.id ? { ...a, category: prevCat } : a));
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") { e.preventDefault(); setIndex((i) => Math.min(i + 1, assets.length - 1)); return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); return; }
      const cat = CATEGORY_VALUES.find((c) => CATEGORY_META[c].shortKey === e.key);
      if (cat) { e.preventDefault(); setCategory(cat); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (projectQuery.isLoading) {
    return <div className="darkroom h-screen flex items-center justify-center bg-[#160A12] text-[#FAF7F5]"><Sparkles className="size-5 animate-pulse text-[#C2185B]" /></div>;
  }
  if (projectQuery.isError) {
    return (
      <div className="darkroom h-screen flex items-center justify-center bg-[#160A12] text-[#FAF7F5] px-6 text-center">
        <div>
          <h1 className="font-serif italic text-4xl">Link unavailable</h1>
          <p className="text-sm text-muted-foreground mt-3">{(projectQuery.error as Error)?.message ?? "This review link is invalid or has expired."}</p>
        </div>
      </div>
    );
  }

  const project = projectQuery.data!;
  const url = current ? urls.get(current.storage_path) : null;

  return (
    <div className="darkroom h-screen flex flex-col bg-[#160A12] text-[#FAF7F5]">
      <header className="h-16 border-b border-[#4B2639] flex items-center justify-between px-6 bg-[#250A19]/90 backdrop-blur-md shrink-0">
        <div>
          <h1 className="font-serif italic text-2xl">{project.project_name}</h1>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
            {project.client_name ?? "Client review"}
            {project.shoot_date && ` · ${new Date(project.shoot_date.replace(/-/g, "/")).toLocaleDateString()}`}
            {" "}· {assets.length} files
          </p>
        </div>
        <div className="flex items-center gap-2">
          {CATEGORY_VALUES.map((c) => {
            const m = CATEGORY_META[c];
            return (
              <span key={c} className={`px-2 py-1 rounded-md border text-[10px] font-bold ${m.cls}`}>
                {m.label.split(" ")[0]} · {counts[c]}
              </span>
            );
          })}
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center relative overflow-hidden p-6 bg-[#160A12]">
        {assets.length === 0 ? (
          <div className="text-center"><Images className="size-10 text-muted-foreground mx-auto" /><p className="mt-3 text-sm text-muted-foreground">No media to review yet.</p></div>
        ) : (
          <>
            <button
              onClick={() => setIndex((i) => Math.max(i - 1, 0))}
              className="absolute left-4 top-1/2 -translate-y-1/2 size-11 rounded-full bg-panel/80 border border-border flex items-center justify-center hover:bg-panel z-10"
              aria-label="Previous"
            ><ChevronLeft className="size-5" /></button>
            <button
              onClick={() => setIndex((i) => Math.min(i + 1, assets.length - 1))}
              className="absolute right-4 top-1/2 -translate-y-1/2 size-11 rounded-full bg-panel/80 border border-border flex items-center justify-center hover:bg-panel z-10"
              aria-label="Next"
            ><ChevronRight className="size-5" /></button>
            {url ? (
              current?.mime_type?.startsWith("video/") ? (
                <video key={current.id} src={url} controls className="max-w-full max-h-[calc(100vh-280px)] rounded-sm border border-border" />
              ) : (
                <img key={current?.id} src={url} alt={current?.file_name} className="max-w-full max-h-[calc(100vh-280px)] rounded-sm border border-border object-contain" />
              )
            ) : (
              <Sparkles className="size-5 animate-pulse text-accent" />
            )}
          </>
        )}
      </div>

      {assets.length > 0 && (
        <div className="border-t border-border bg-panel shrink-0">
          <div className="px-6 py-3 flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-mono truncate">{current?.file_name}</span>
            <span className="font-mono">{index + 1} / {assets.length}</span>
          </div>
          {canCategorize ? (
            <div className="px-6 py-4 flex items-center justify-center gap-2 flex-wrap border-t border-border">
              {CATEGORY_VALUES.map((c) => {
                const meta = CATEGORY_META[c];
                const Icon = ICONS[c];
                return (
                  <button
                    key={c}
                    onClick={() => setCategory(c)}
                    className={`h-12 px-4 rounded-xl border flex items-center gap-2.5 transition hover:scale-[1.02] ${meta.cls} ${current?.category === c ? "ring-2 ring-current" : ""}`}
                  >
                    <kbd className="bg-background/40 px-1.5 py-0.5 rounded text-[10px] font-mono">{meta.shortKey}</kbd>
                    <Icon className="size-3.5" />
                    <span className="text-xs font-bold uppercase">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="px-6 py-4 text-xs text-center text-muted-foreground border-t border-border">Read-only review link.</p>
          )}
        </div>
      )}
    </div>
  );
}
