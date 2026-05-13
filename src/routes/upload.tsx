import { createFileRoute, Link } from "@tanstack/react-router";
import { CloudUpload, FileImage, FileVideo, Database } from "lucide-react";

export const Route = createFileRoute("/upload")({
  head: () => ({
    meta: [
      { title: "Upload Media — Atelier" },
      { name: "description", content: "Drop in raw photos, videos, and drone footage to start a new selection session." },
    ],
  }),
  component: UploadPage,
});

const queue = [
  { name: "Day1_Ceremony_001-420.zip", size: "4.2 GB", progress: 100, type: "RAW" },
  { name: "Day1_Reception_video.mov", size: "1.8 GB", progress: 64, type: "Video" },
  { name: "Drone_aerials.zip", size: "920 MB", progress: 18, type: "RAW" },
];

function UploadPage() {
  return (
    <div className="h-full overflow-y-auto">
      <header className="sticky top-0 z-10 backdrop-blur-md bg-background/80 border-b border-border px-10 py-5 flex items-center justify-between">
        <div>
          <h1 className="font-serif italic text-3xl text-foreground">New Upload</h1>
          <p className="text-xs uppercase tracking-widest text-muted-foreground mt-1">
            Drop raw assets to start a session
          </p>
        </div>
        <Link
          to="/workspace"
          className="px-4 py-2 border border-border rounded-lg text-xs font-medium hover:bg-panel"
        >
          Skip to Workspace
        </Link>
      </header>

      <div className="px-10 py-8 max-w-5xl space-y-8">
        {/* Drop zone */}
        <div className="border-2 border-dashed border-border rounded-3xl bg-panel/50 hover:border-accent/40 hover:bg-panel transition-colors p-16 flex flex-col items-center text-center cursor-pointer">
          <div className="size-16 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center mb-5 shadow-glow-accent">
            <CloudUpload className="size-7 text-accent" />
          </div>
          <h2 className="font-serif italic text-2xl">Drop your shoot here</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-md">
            JPEG, RAW (ARW · CR3 · NEF), MOV, MP4. Bulk uploads up to 200&nbsp;GB per session.
          </p>
          <button className="mt-6 px-5 py-2.5 bg-accent text-accent-foreground text-sm font-medium rounded-lg shadow-glow-accent hover:opacity-90">
            Browse files
          </button>
          <div className="mt-6 flex gap-6 text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
            <span className="flex items-center gap-1.5"><FileImage className="size-3" /> Images</span>
            <span className="flex items-center gap-1.5"><FileVideo className="size-3" /> Video</span>
            <span className="flex items-center gap-1.5"><Database className="size-3" /> RAW Bundles</span>
          </div>
        </div>

        {/* Active uploads */}
        <section>
          <h3 className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-4">
            Active Uploads
          </h3>
          <div className="bg-panel border border-border rounded-2xl divide-y divide-border overflow-hidden">
            {queue.map((q) => (
              <div key={q.name} className="p-4 flex items-center gap-4">
                <div className="size-10 rounded-lg bg-background border border-border flex items-center justify-center">
                  {q.type === "Video"
                    ? <FileVideo className="size-4 text-muted-foreground" />
                    : <FileImage className="size-4 text-muted-foreground" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium truncate">{q.name}</span>
                    <span className="text-[11px] font-mono text-muted-foreground ml-3">
                      {q.size} · {q.progress}%
                    </span>
                  </div>
                  <div className="h-1 mt-2 w-full bg-background rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${q.progress === 100 ? "bg-emerald-400" : "bg-accent"}`}
                      style={{ width: `${q.progress}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
