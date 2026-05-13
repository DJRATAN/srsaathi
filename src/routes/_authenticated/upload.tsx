import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { CloudUpload, FileImage, FileVideo, Database, CheckCircle2, Loader2, X } from "lucide-react";
import { z } from "zod";

export const Route = createFileRoute("/_authenticated/upload")({
  head: () => ({
    meta: [
      { title: "Upload Media — Atelier" },
      { name: "description", content: "Drop in raw photos and videos to start a new selection session." },
    ],
  }),
  component: UploadPage,
});

const projectSchema = z.object({
  name: z.string().trim().min(1, "Project name required").max(120),
  client_name: z.string().trim().max(120).optional().or(z.literal("")),
  shoot_date: z.string().optional().or(z.literal("")),
});

type UploadItem = {
  id: string;
  file: File;
  progress: number; // 0..100
  status: "queued" | "uploading" | "done" | "error";
  error?: string;
};

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/avif,image/tiff,video/mp4,video/quicktime,video/webm,.arw,.cr2,.cr3,.nef,.dng,.raf,.rw2";
const MAX_BYTES = 500 * 1024 * 1024; // 500 MB per file

function UploadPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("id,name,client_name,created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const [projectId, setProjectId] = useState<string>("__new");
  const [name, setName] = useState("");
  const [clientName, setClientName] = useState("");
  const [shootDate, setShootDate] = useState("");
  const [creating, setCreating] = useState(false);
  const [items, setItems] = useState<UploadItem[]>([]);

  // Pre-select most recent project on load if any exist
  useEffect(() => {
    if (projects.length > 0 && projectId === "__new") {
      setProjectId(projects[0].id);
    }
  }, [projects, projectId]);

  const ensureProject = async (): Promise<string | null> => {
    if (projectId !== "__new") return projectId;
    const parsed = projectSchema.safeParse({ name, client_name: clientName, shoot_date: shootDate });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return null;
    }
    setCreating(true);
    try {
      const { data, error } = await supabase
        .from("projects")
        .insert({
          owner_id: user!.id,
          name: parsed.data.name,
          client_name: parsed.data.client_name || null,
          shoot_date: parsed.data.shoot_date || null,
        })
        .select("id")
        .single();
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["projects"] });
      setProjectId(data.id);
      return data.id;
    } catch (err) {
      const m = err instanceof Error ? err.message : "Failed to create project";
      toast.error(m);
      return null;
    } finally {
      setCreating(false);
    }
  };

  const onPickFiles = (files: FileList | null) => {
    if (!files) return;
    const next: UploadItem[] = [];
    for (const f of Array.from(files)) {
      if (f.size > MAX_BYTES) {
        toast.error(`${f.name} exceeds 500 MB`);
        continue;
      }
      next.push({
        id: `${f.name}-${f.size}-${crypto.randomUUID()}`,
        file: f,
        progress: 0,
        status: "queued",
      });
    }
    setItems((prev) => [...prev, ...next]);
  };

  const startUpload = async () => {
    if (items.length === 0) {
      toast.error("Add some files first");
      return;
    }
    const pid = await ensureProject();
    if (!pid) return;

    const queue = items.filter((i) => i.status === "queued" || i.status === "error");

    let firstUploadedPath: string | null = null;
    let firstUploadedIsImage = false;

    for (const item of queue) {
      const safeName = item.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${user!.id}/${pid}/${Date.now()}-${safeName}`;
      setItems((prev) => prev.map((i) => i.id === item.id ? { ...i, status: "uploading", progress: 10 } : i));
      try {
        const { error: upErr } = await supabase.storage
          .from("media")
          .upload(path, item.file, { contentType: item.file.type || undefined, upsert: false });
        if (upErr) throw upErr;

        setItems((prev) => prev.map((i) => i.id === item.id ? { ...i, progress: 80 } : i));

        const { error: insErr } = await supabase.from("media_assets").insert({
          project_id: pid,
          owner_id: user!.id,
          file_name: item.file.name,
          storage_path: path,
          mime_type: item.file.type || null,
          size_bytes: item.file.size,
        });
        if (insErr) throw insErr;

        if (!firstUploadedPath && item.file.type.startsWith("image/")) {
          firstUploadedPath = path;
          firstUploadedIsImage = true;
        }

        setItems((prev) => prev.map((i) => i.id === item.id ? { ...i, status: "done", progress: 100 } : i));
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Upload failed";
        setItems((prev) => prev.map((i) => i.id === item.id ? { ...i, status: "error", error: msg } : i));
      }
    }

    // If project has no cover yet, set first uploaded image as cover
    if (firstUploadedIsImage && firstUploadedPath) {
      const { data: proj } = await supabase
        .from("projects").select("cover_path").eq("id", pid).single();
      if (proj && !proj.cover_path) {
        await supabase.from("projects").update({ cover_path: firstUploadedPath }).eq("id", pid);
      }
    }

    qc.invalidateQueries({ queryKey: ["projects"] });
    qc.invalidateQueries({ queryKey: ["media", pid] });
    toast.success("Upload complete");
  };

  const allDone = items.length > 0 && items.every((i) => i.status === "done");

  return (
    <div className="h-full overflow-y-auto">
      <header className="sticky top-0 z-10 backdrop-blur-md bg-background/80 border-b border-border px-10 py-5 flex items-center justify-between">
        <div>
          <h1 className="font-serif italic text-3xl text-foreground">Upload Media</h1>
          <p className="text-xs uppercase tracking-widest text-muted-foreground mt-1">
            Add raw photos and videos to a project
          </p>
        </div>
        {allDone && projectId !== "__new" && (
          <button
            onClick={() => navigate({ to: "/workspace/$projectId", params: { projectId } })}
            className="px-4 py-2 bg-accent text-accent-foreground rounded-lg text-sm font-medium shadow-glow-accent hover:opacity-90"
          >
            Open Selection →
          </button>
        )}
      </header>

      <div className="px-10 py-8 max-w-4xl space-y-8">
        {/* Project picker / new */}
        <section className="bg-panel border border-border rounded-2xl p-6">
          <h2 className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-4">
            Project
          </h2>
          <div className="flex flex-wrap gap-2 mb-4">
            <button
              onClick={() => setProjectId("__new")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${projectId === "__new" ? "bg-accent/10 border-accent text-accent" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              + New project
            </button>
            {projects.map((p) => (
              <button
                key={p.id}
                onClick={() => setProjectId(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${projectId === p.id ? "bg-accent/10 border-accent text-accent" : "border-border text-muted-foreground hover:text-foreground"}`}
              >
                {p.name}
              </button>
            ))}
          </div>

          {projectId === "__new" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Field label="Project name" required>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Miller & Hayes Wedding"
                  maxLength={120}
                  className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm outline-none focus:border-accent transition"
                />
              </Field>
              <Field label="Client name">
                <input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Hayes Family"
                  maxLength={120}
                  className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm outline-none focus:border-accent transition"
                />
              </Field>
              <Field label="Shoot date">
                <input
                  type="date"
                  value={shootDate}
                  onChange={(e) => setShootDate(e.target.value)}
                  className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm outline-none focus:border-accent transition"
                />
              </Field>
            </div>
          )}
        </section>

        {/* Drop zone */}
        <section
          onDragOver={(e) => { e.preventDefault(); }}
          onDrop={(e) => { e.preventDefault(); onPickFiles(e.dataTransfer.files); }}
          onClick={() => inputRef.current?.click()}
          className="border-2 border-dashed border-border rounded-3xl bg-panel/50 hover:border-accent/40 hover:bg-panel transition-colors p-16 flex flex-col items-center text-center cursor-pointer"
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT}
            className="hidden"
            onChange={(e) => onPickFiles(e.target.files)}
          />
          <div className="size-16 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center mb-5 shadow-glow-accent">
            <CloudUpload className="size-7 text-accent" />
          </div>
          <h2 className="font-serif italic text-2xl">Drop your shoot here</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-md">
            JPEG, PNG, WEBP, RAW (ARW · CR3 · NEF · DNG), MP4, MOV. Up to 500 MB per file.
          </p>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}
            className="mt-6 px-5 py-2.5 bg-accent text-accent-foreground text-sm font-medium rounded-lg shadow-glow-accent hover:opacity-90"
          >
            Browse files
          </button>
          <div className="mt-6 flex gap-6 text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
            <span className="flex items-center gap-1.5"><FileImage className="size-3" /> Images</span>
            <span className="flex items-center gap-1.5"><FileVideo className="size-3" /> Video</span>
            <span className="flex items-center gap-1.5"><Database className="size-3" /> RAW</span>
          </div>
        </section>

        {/* Queue */}
        {items.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
                Queue ({items.length})
              </h3>
              <button
                onClick={startUpload}
                disabled={creating}
                className="px-4 py-2 bg-accent text-accent-foreground rounded-lg text-sm font-medium shadow-glow-accent hover:opacity-90 disabled:opacity-50"
              >
                {creating ? "Creating project…" : "Start upload"}
              </button>
            </div>
            <div className="bg-panel border border-border rounded-2xl divide-y divide-border overflow-hidden">
              {items.map((q) => (
                <div key={q.id} className="p-4 flex items-center gap-4">
                  <div className="size-10 rounded-lg bg-background border border-border flex items-center justify-center">
                    {q.file.type.startsWith("video/")
                      ? <FileVideo className="size-4 text-muted-foreground" />
                      : <FileImage className="size-4 text-muted-foreground" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium truncate">{q.file.name}</span>
                      <span className="text-[11px] font-mono text-muted-foreground ml-3 flex items-center gap-2">
                        {(q.file.size / (1024 * 1024)).toFixed(1)} MB
                        {q.status === "uploading" && <Loader2 className="size-3 animate-spin text-accent" />}
                        {q.status === "done" && <CheckCircle2 className="size-3 text-emerald-400" />}
                        {q.status === "error" && <X className="size-3 text-destructive" />}
                      </span>
                    </div>
                    <div className="h-1 mt-2 w-full bg-background rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${q.status === "done" ? "bg-emerald-400" : q.status === "error" ? "bg-destructive" : "bg-accent"}`}
                        style={{ width: `${q.status === "done" ? 100 : q.progress}%` }}
                      />
                    </div>
                    {q.error && <p className="text-[10px] text-destructive mt-1">{q.error}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
        {label}{required && <span className="text-destructive ml-0.5">*</span>}
      </span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}
