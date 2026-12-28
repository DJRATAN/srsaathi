import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  albumShareUrl,
  fetchPublicAlbum,
  fetchPublicAlbumPages,
  type AlbumViewMode,
} from "@/lib/albums";
import {
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Link2,
  Maximize2,
  Minimize2,
  ScrollText,
  Sparkles,
  Touchpad,
  X,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/album/$token")({
  head: () => ({
    meta: [
      { title: "Final Design Album — SRsaathi" },
      { name: "description", content: "Browse your final designed photo album in tapable flipbook or scrollable view." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PublicAlbumViewer,
});

function PublicAlbumViewer() {
  const { token } = Route.useParams();
  const [mode, setMode] = useState<AlbumViewMode>("tap");
  const [modeInitialized, setModeInitialized] = useState(false);
  const [pageIdx, setPageIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  const albumQuery = useQuery({
    queryKey: ["public-album", token],
    queryFn: () => fetchPublicAlbum(token),
    retry: false,
  });

  const pagesQuery = useQuery({
    queryKey: ["public-album-pages", token],
    queryFn: () => fetchPublicAlbumPages(token),
    enabled: albumQuery.isSuccess,
  });

  useEffect(() => {
    if (albumQuery.data && !modeInitialized) {
      setMode(albumQuery.data.view_mode === "scroll" ? "scroll" : "tap");
      setModeInitialized(true);
    }
  }, [albumQuery.data, modeInitialized]);

  const pages = pagesQuery.data ?? [];
  const activeIdx = Math.min(pageIdx, Math.max(pages.length - 1, 0));
  const current = pages[activeIdx];

  const prevPage = () => setPageIdx((i) => Math.max(i - 1, 0));
  const nextPage = () => setPageIdx((i) => Math.min(i + 1, Math.max(pages.length - 1, 0)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (lightboxIdx !== null) {
        if (e.key === "Escape") setLightboxIdx(null);
        if (e.key === "ArrowRight") setLightboxIdx((i) => (i === null ? null : Math.min(i + 1, pages.length - 1)));
        if (e.key === "ArrowLeft") setLightboxIdx((i) => (i === null ? null : Math.max(i - 1, 0)));
        return;
      }
      if (mode !== "tap") return;
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        nextPage();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prevPage();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore browser fullscreen blocks
    }
  };

  if (albumQuery.isLoading || pagesQuery.isLoading) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-surface text-foreground gap-3">
        <Sparkles className="size-6 animate-pulse text-brand-gold" />
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Opening album…</p>
      </div>
    );
  }

  if (albumQuery.isError || !albumQuery.data) {
    return (
      <div className="h-screen flex items-center justify-center bg-surface px-6 text-center text-foreground">
        <div className="max-w-md space-y-3">
          <BookOpen className="size-10 text-brand-gold/60 mx-auto" />
          <h1 className="font-serif italic text-4xl">Album unavailable</h1>
          <p className="text-sm text-muted-foreground">
            {(albumQuery.error as Error)?.message || "This album link may have been disabled or removed."}
          </p>
        </div>
      </div>
    );
  }

  const album = albumQuery.data;

  return (
    <div ref={containerRef} className="h-screen flex flex-col bg-surface text-foreground select-none">
      {/* Minimal White / Ivory & Champagne Gold Header */}
      <header className="h-14 border-b border-border bg-white/95 backdrop-blur-md px-4 md:px-6 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h1 className="font-serif italic text-xl md:text-2xl text-foreground truncate">{album.title}</h1>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-2 truncate">
            {album.client_name && <span>{album.client_name}</span>}
            {album.shoot_date && (
              <span className="inline-flex items-center gap-1">
                · <Calendar className="size-2.5" /> {new Date(album.shoot_date.replace(/-/g, "/")).toLocaleDateString()}
              </span>
            )}
            <span>· {pages.length} page{pages.length !== 1 ? "s" : ""}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Tap vs Scroll Mode Toggle */}
          <div className="inline-flex p-0.5 rounded-lg border border-border bg-surface">
            <button
              type="button"
              onClick={() => setMode("tap")}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1.5 transition ${
                mode === "tap" ? "bg-brand-gold text-[#250A19] shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Touchpad className="size-3.5" />
              <span>Tap / Flip</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("scroll")}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1.5 transition ${
                mode === "scroll" ? "bg-brand-gold text-[#250A19] shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ScrollText className="size-3.5" />
              <span>Scroll</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(albumShareUrl(token));
              toast.success("Album link copied!");
            }}
            className="px-2.5 py-1.5 rounded-lg border border-brand-gold/40 bg-white hover:bg-surface text-[11px] font-semibold text-foreground inline-flex items-center gap-1.5 transition"
            title="Copy album share link"
          >
            <Link2 className="size-3.5 text-brand-gold" />
            <span className="hidden sm:inline">Share</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-lg border border-border bg-background/60 hover:bg-panel-elevated text-muted-foreground hover:text-foreground transition"
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
          >
            {isFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
        </div>
      </header>

      {pages.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
          <BookOpen className="size-10 text-muted-foreground/40 mb-3" />
          <p className="font-serif italic text-2xl">No pages uploaded yet</p>
        </div>
      ) : mode === "tap" ? (
        <>
          {/* Tapable / Swipeable Flipbook Stage */}
          <div
            className="flex-1 relative flex items-center justify-center p-4 md:p-8 overflow-hidden"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null) return;
              const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
              touchStartX.current = null;
              if (Math.abs(dx) > 40) {
                if (dx < 0) nextPage();
                else prevPage();
              }
            }}
          >
            {/* Left & Right Tap Zones */}
            <button
              type="button"
              onClick={prevPage}
              disabled={activeIdx === 0}
              aria-label="Previous page"
              className="absolute inset-y-0 left-0 w-1/4 z-10 cursor-pointer flex items-center justify-start pl-3 md:pl-6 group disabled:cursor-default"
            >
              <span
                className={`size-10 rounded-full bg-panel/80 backdrop-blur-md border border-border flex items-center justify-center transition ${
                  activeIdx === 0 ? "opacity-0" : "opacity-70 group-hover:opacity-100 group-hover:scale-105"
                }`}
              >
                <ChevronLeft className="size-5" />
              </span>
            </button>

            <button
              type="button"
              onClick={nextPage}
              disabled={activeIdx === pages.length - 1}
              aria-label="Next page"
              className="absolute inset-y-0 right-0 w-1/4 z-10 cursor-pointer flex items-center justify-end pr-3 md:pr-6 group disabled:cursor-default"
            >
              <span
                className={`size-10 rounded-full bg-panel/80 backdrop-blur-md border border-border flex items-center justify-center transition ${
                  activeIdx === pages.length - 1 ? "opacity-0" : "opacity-70 group-hover:opacity-100 group-hover:scale-105"
                }`}
              >
                <ChevronRight className="size-5" />
              </span>
            </button>

            {/* Current Album Spread */}
            <div className="relative max-w-full max-h-full flex items-center justify-center">
              {current?.url ? (
                <img
                  key={current.id}
                  src={current.url}
                  alt={current.file_name}
                  onClick={() => setLightboxIdx(activeIdx)}
                  className="max-w-full max-h-[calc(100vh-195px)] object-contain rounded-lg shadow-[0_24px_70px_rgba(37,10,25,0.18)] border border-brand-gold/30 bg-white animate-in fade-in duration-300 cursor-zoom-in"
                />
              ) : (
                <Sparkles className="size-6 animate-pulse text-brand-gold" />
              )}
            </div>
          </div>

          {/* Bottom Page Indicator & Thumbnail Strip */}
          <footer className="border-t border-border bg-white/95 px-4 py-2.5 flex flex-col gap-2 shrink-0">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="truncate font-mono">{current?.file_name}</span>
              <span className="font-mono font-semibold text-foreground shrink-0">
                Page {activeIdx + 1} / {pages.length} · Tap left/right or swipe
              </span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-0.5">
              {pages.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPageIdx(idx)}
                  className={`relative h-12 aspect-[16/10] shrink-0 rounded-md overflow-hidden border-2 transition ${
                    idx === activeIdx
                      ? "border-accent scale-[1.03] shadow-sm"
                      : "border-transparent opacity-55 hover:opacity-100"
                  }`}
                >
                  {p.url ? (
                    <img src={p.url} alt={p.file_name} loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-panel-elevated" />
                  )}
                  <span className="absolute bottom-0.5 right-1 text-[9px] font-mono bg-black/70 text-white px-1 rounded">
                    {idx + 1}
                  </span>
                </button>
              ))}
            </div>
          </footer>
        </>
      ) : (
        /* Smooth Vertical Scrollable Lookbook Mode */
        <div className="flex-1 overflow-y-auto px-4 md:px-10 py-8">
          <div className="max-w-5xl mx-auto space-y-8">
            <div className="text-center pb-4 border-b border-border/60">
              <p className="text-[10px] uppercase tracking-[0.25em] text-gold font-bold">
                Final Design Album
              </p>
              <h2 className="font-serif italic text-3xl md:text-4xl mt-1">{album.title}</h2>
              {album.client_name && (
                <p className="text-xs text-muted-foreground mt-1.5">Designed for {album.client_name}</p>
              )}
            </div>

            {pages.map((p, idx) => (
              <figure
                key={p.id}
                className="group relative rounded-2xl overflow-hidden border border-brand-gold/25 bg-white shadow-[0_18px_45px_rgba(37,10,25,0.08)]"
              >
                <div className="px-4 py-2.5 border-b border-border bg-surface flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="font-bold uppercase tracking-widest text-brand-primary">
                    Page {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="font-mono text-[10px] truncate max-w-[200px]">{p.file_name}</span>
                </div>
                {p.url ? (
                  <img
                    src={p.url}
                    alt={p.file_name}
                    loading="lazy"
                    onClick={() => setLightboxIdx(idx)}
                    className="w-full h-auto object-contain cursor-zoom-in"
                  />
                ) : (
                  <div className="h-64 flex items-center justify-center">
                    <Sparkles className="size-5 animate-pulse text-accent" />
                  </div>
                )}
              </figure>
            ))}
          </div>
        </div>
      )}

      {/* Zoom Lightbox */}
      {lightboxIdx !== null && pages[lightboxIdx]?.url && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            className="absolute top-4 right-4 size-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
          >
            <X className="size-5" />
          </button>
          <img
            src={pages[lightboxIdx].url!}
            alt={pages[lightboxIdx].file_name}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-full object-contain rounded-lg"
          />
        </div>
      )}
    </div>
  );
}
