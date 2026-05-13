import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Share2,
  Sparkles,
  Star,
  Flame,
  X,
  Film,
  BookImage,
} from "lucide-react";

import t1 from "@/assets/thumb-1.jpg";
import t2 from "@/assets/thumb-2.jpg";
import t3 from "@/assets/thumb-3.jpg";
import t4 from "@/assets/thumb-4.jpg";
import t5 from "@/assets/thumb-5.jpg";
import t6 from "@/assets/thumb-6.jpg";
import t7 from "@/assets/thumb-7.jpg";
import preview from "@/assets/preview-bride.jpg";

export const Route = createFileRoute("/workspace")({
  head: () => ({
    meta: [
      { title: "Selection Workspace — Atelier" },
      { name: "description", content: "Cull and categorize wedding photos with keyboard-fast precision." },
    ],
  }),
  component: Workspace,
});

type Category = "final" | "must-edit" | "shortlist" | "reject" | "reel" | "album";

const CATEGORIES: {
  key: Category;
  label: string;
  shortKey: string;
  icon: React.ComponentType<{ className?: string }>;
  hue: string; // tailwind ring color shorthand
  glow: string;
}[] = [
  { key: "final", label: "Final Select", shortKey: "1", icon: Star, hue: "ring-accent border-accent/40 bg-accent/10 text-accent", glow: "shadow-glow-accent" },
  { key: "must-edit", label: "Must Edit", shortKey: "2", icon: Flame, hue: "ring-orange-400/40 border-orange-400/30 bg-orange-400/10 text-orange-300", glow: "" },
  { key: "shortlist", label: "Shortlist", shortKey: "3", icon: Heart, hue: "ring-gold/50 border-gold/30 bg-gold/10 text-gold", glow: "" },
  { key: "reject", label: "Reject", shortKey: "4", icon: X, hue: "ring-destructive/40 border-destructive/30 bg-destructive/10 text-destructive", glow: "" },
  { key: "reel", label: "Reel Clip", shortKey: "5", icon: Film, hue: "ring-blue-400/40 border-blue-400/30 bg-blue-400/10 text-blue-300", glow: "" },
  { key: "album", label: "Album Photo", shortKey: "6", icon: BookImage, hue: "ring-emerald-400/40 border-emerald-400/30 bg-emerald-400/10 text-emerald-300", glow: "" },
];

const FRAMES = [
  { id: "DSC_8492", src: preview, exif: "ISO 800 · f/2.8 · 1/125s · 35mm" },
  { id: "DSC_8493", src: t1, exif: "ISO 200 · f/1.8 · 1/500s · 50mm" },
  { id: "DSC_8494", src: t2, exif: "ISO 1600 · f/2.0 · 1/60s · 24mm" },
  { id: "DSC_8495", src: t3, exif: "ISO 100 · f/4.0 · 1/250s · 100mm macro" },
  { id: "DSC_8496", src: t4, exif: "ISO 400 · f/2.2 · 1/200s · 85mm" },
  { id: "DSC_8497", src: t5, exif: "ISO 3200 · f/1.4 · 1/80s · 35mm" },
  { id: "DSC_8498", src: t6, exif: "ISO 200 · f/8.0 · 1/400s · 24mm" },
  { id: "DSC_8499", src: t7, exif: "ISO 1600 · f/2.8 · 1/100s · 50mm" },
];

function Workspace() {
  const [index, setIndex] = useState(0);
  const [labels, setLabels] = useState<Record<string, Category>>({
    DSC_8492: "must-edit",
    DSC_8493: "final",
    DSC_8495: "shortlist",
  });

  const current = FRAMES[index];
  const currentLabel = labels[current.id];
  const currentMeta = CATEGORIES.find((c) => c.key === currentLabel);

  const counts = useMemo(() => {
    const c: Record<Category, number> = {
      final: 0, "must-edit": 0, shortlist: 0, reject: 0, reel: 0, album: 0,
    };
    Object.values(labels).forEach((l) => { c[l]++; });
    return c;
  }, [labels]);

  const labeled = Object.keys(labels).length;
  const progress = Math.round((labeled / FRAMES.length) * 100);

  const setCat = (cat: Category) => {
    setLabels((prev) => ({ ...prev, [current.id]: cat }));
    setIndex((i) => Math.min(i + 1, FRAMES.length - 1));
  };

  const next = () => setIndex((i) => Math.min(i + 1, FRAMES.length - 1));
  const prev = () => setIndex((i) => Math.max(i - 1, 0));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") { e.preventDefault(); next(); return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); prev(); return; }
      const cat = CATEGORIES.find((c) => c.shortKey === e.key);
      if (cat) { e.preventDefault(); setCat(cat.key); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex h-full">
      {/* Asset sidebar */}
      <aside className="w-72 shrink-0 border-r border-border bg-sidebar flex flex-col">
        <div className="p-6 border-b border-border">
          <h2 className="font-serif italic text-2xl text-foreground">Miller & Hayes</h2>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">
            Wedding Selection · Oct 24
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          <div>
            <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-3">
              Folders
            </h3>
            <div className="space-y-1">
              <Folder name="All Assets" count={FRAMES.length} active />
              <Folder name="Unsorted" count={FRAMES.length - labeled} muted />
              <Folder name="Final" count={counts.final} accent="text-accent" />
              <Folder name="Shortlist" count={counts.shortlist} accent="text-gold" />
              <Folder name="Rejected" count={counts.reject} muted />
            </div>
          </div>

          <div>
            <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-3">
              AI Smart Groups
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {[
                { l: "Bride", n: 412 },
                { l: "Groom", n: 388 },
                { l: "Rings", n: 12 },
                { l: "Family", n: 230 },
              ].map((g) => (
                <button
                  key={g.l}
                  className="p-3 bg-panel rounded-lg border border-border text-left hover:border-accent/40 transition"
                >
                  <div className="text-xs text-foreground">{g.l}</div>
                  <div className="text-[10px] text-accent font-bold mt-0.5">
                    {g.n} photos
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-accent/20 bg-gradient-to-br from-panel to-background p-4">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="size-3.5 text-accent" />
              <span className="text-[10px] uppercase tracking-widest font-bold text-accent">
                AI Co-Pilot
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Detected <span className="text-foreground font-medium">12 near-duplicates</span> in Portraits. Auto-reject?
            </p>
            <button className="mt-3 w-full py-2 bg-accent text-accent-foreground text-[10px] font-bold rounded uppercase tracking-widest hover:opacity-90">
              Analyze
            </button>
          </div>
        </div>

        <div className="p-4 border-t border-border">
          <button className="w-full bg-accent text-accent-foreground py-2.5 rounded-lg text-sm font-medium shadow-glow-accent hover:opacity-90 transition">
            Export Selection
          </button>
        </div>
      </aside>

      {/* Main stage */}
      <section className="flex-1 min-w-0 flex flex-col bg-background relative">
        {/* Toolbar */}
        <header className="h-14 border-b border-border flex items-center justify-between px-6 bg-background/80 backdrop-blur-md">
          <div className="flex items-center gap-5">
            <span className="text-sm font-mono text-muted-foreground">{current.id}.ARW</span>
            <div className="h-4 w-px bg-border" />
            <span className="text-[11px] font-mono text-muted-foreground">{current.exif}</span>
          </div>
          <div className="flex items-center gap-3">
            {currentMeta && (
              <div className={`flex items-center gap-2 px-3 py-1 rounded-full border text-[10px] uppercase tracking-widest font-bold ${currentMeta.hue}`}>
                <currentMeta.icon className="size-3" />
                {currentMeta.label}
              </div>
            )}
            <span className="text-[10px] font-mono text-muted-foreground">
              {index + 1} / {FRAMES.length}
            </span>
            <button className="px-3 py-1.5 border border-border rounded-md text-xs font-medium hover:bg-panel inline-flex items-center gap-1.5">
              <Share2 className="size-3.5" /> Share
            </button>
          </div>
        </header>

        {/* Preview */}
        <div className="flex-1 p-8 flex items-center justify-center overflow-hidden relative">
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

          <div className="relative max-w-full max-h-full">
            <img
              key={current.id}
              src={current.src}
              alt={current.id}
              className="max-w-full max-h-[calc(100vh-340px)] rounded-sm shadow-elevated border border-border object-contain animate-in fade-in duration-300"
            />
            <div className="absolute top-3 left-3 flex gap-2">
              <span className="px-2.5 py-1 bg-background/70 backdrop-blur-md rounded border border-border text-[10px] font-bold tracking-widest">
                RAW
              </span>
              {currentMeta && (
                <span className={`px-2.5 py-1 backdrop-blur-md rounded border text-[10px] font-bold tracking-widest uppercase ${currentMeta.hue}`}>
                  {currentMeta.label}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Action bar */}
        <div className="border-t border-border bg-panel">
          <div className="px-6 py-4 flex items-center gap-6">
            {/* Shortcuts hint */}
            <div className="hidden xl:flex flex-col gap-1.5">
              <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
                Shortcuts
              </span>
              <div className="flex gap-2">
                <kbd className="bg-background border border-border px-1.5 py-0.5 rounded text-[10px] font-mono text-accent">←</kbd>
                <kbd className="bg-background border border-border px-1.5 py-0.5 rounded text-[10px] font-mono text-accent">→</kbd>
              </div>
            </div>

            {/* Categories */}
            <div className="flex-1 flex items-center justify-center gap-2 flex-wrap">
              {CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setCat(c.key)}
                  className={[
                    "h-12 px-4 rounded-xl border flex items-center gap-2.5 transition group",
                    c.hue,
                    "hover:scale-[1.02]",
                  ].join(" ")}
                >
                  <kbd className="bg-background/40 px-1.5 py-0.5 rounded text-[10px] font-mono">
                    {c.shortKey}
                  </kbd>
                  <c.icon className="size-3.5" />
                  <span className="text-xs font-bold uppercase tracking-tight">{c.label}</span>
                </button>
              ))}
            </div>

            {/* Progress */}
            <div className="w-44 shrink-0">
              <div className="flex justify-between text-[10px] font-bold text-muted-foreground mb-1.5 uppercase tracking-widest">
                <span>Progress</span>
                <span className="font-mono text-foreground">{progress}%</span>
              </div>
              <div className="h-1.5 w-full bg-background rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>

          {/* Filmstrip */}
          <div className="border-t border-border px-6 py-3 flex gap-2 overflow-x-auto scrollbar-hide">
            {FRAMES.map((f, i) => {
              const lbl = labels[f.id];
              const meta = CATEGORIES.find((c) => c.key === lbl);
              return (
                <button
                  key={f.id}
                  onClick={() => setIndex(i)}
                  className={[
                    "relative h-16 aspect-[3/2] shrink-0 rounded-md overflow-hidden border-2 transition",
                    i === index
                      ? "border-accent shadow-glow-accent"
                      : "border-transparent opacity-60 hover:opacity-100",
                  ].join(" ")}
                >
                  <img src={f.src} alt={f.id} className="w-full h-full object-cover" />
                  {meta && (
                    <span className={`absolute bottom-1 right-1 size-2 rounded-full ${meta.key === "final" ? "bg-accent" : meta.key === "shortlist" ? "bg-gold" : meta.key === "reject" ? "bg-destructive" : meta.key === "must-edit" ? "bg-orange-400" : meta.key === "reel" ? "bg-blue-400" : "bg-emerald-400"}`} />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right metadata */}
      <aside className="w-64 shrink-0 border-l border-border bg-sidebar overflow-y-auto">
        <div className="p-5 space-y-7">
          <section>
            <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-4">
              Properties
            </h3>
            <dl className="space-y-2.5 text-xs">
              {[
                ["Exposure", "1/125s, f/2.8"],
                ["ISO", "800"],
                ["Lens", "35mm GM"],
                ["Captured", "14:32:08"],
                ["Size", "42.1 MB"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="font-mono">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-4">
              Comments
            </h3>
            <div className="bg-panel p-3 rounded-lg border border-border">
              <p className="text-[11px] italic text-foreground/90 leading-relaxed">
                "Lighting here is perfect for the main album spread."
              </p>
              <div className="mt-2 text-[9px] font-bold text-accent uppercase tracking-widest">
                — Lead Editor
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-4">
              Color Tags
            </h3>
            <div className="flex gap-2">
              {[
                "bg-red-500/80",
                "bg-yellow-500/80",
                "bg-blue-500/80",
                "bg-purple-500/80",
                "bg-emerald-500/80",
              ].map((c) => (
                <button
                  key={c}
                  className={`size-5 rounded-full hover:scale-110 transition border border-border ${c}`}
                />
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-4">
              Selection Health
            </h3>
            <div className="space-y-2 text-xs">
              {CATEGORIES.map((c) => (
                <div key={c.key} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <c.icon className="size-3 text-muted-foreground" />
                    <span className="text-muted-foreground">{c.label}</span>
                  </div>
                  <span className="font-mono text-foreground">{counts[c.key]}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}

function Folder({
  name, count, active, muted, accent,
}: { name: string; count: number; active?: boolean; muted?: boolean; accent?: string }) {
  return (
    <button
      className={[
        "w-full flex items-center justify-between px-3 py-2 rounded-md text-sm transition",
        active ? "bg-accent/10 text-accent" : "hover:bg-panel",
        muted ? "text-muted-foreground" : "",
        accent ?? "",
      ].join(" ")}
    >
      <span>{name}</span>
      <span className="text-[10px] font-mono opacity-70">{count}</span>
    </button>
  );
}
