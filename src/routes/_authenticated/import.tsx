import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import Papa from "papaparse";
import { supabase } from "@/integrations/supabase/client";
import { CATEGORY_VALUES, type Category } from "@/lib/media";
import { FileSpreadsheet, Upload as UploadIcon, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/import")({
  head: () => ({
    meta: [
      { title: "Bulk Import — SRsaathi" },
      { name: "description", content: "Upload a CSV to map filenames to projects and categories in bulk." },
    ],
  }),
  component: ImportPage,
});

type CsvRow = { file_name: string; category: string; project?: string };
type Result = { file_name: string; status: "ok" | "skipped" | "error"; message?: string };

const CATEGORY_ALIASES: Record<string, Category> = {
  final: "final", "final select": "final", select: "final",
  must_edit: "must_edit", "must edit": "must_edit", edit: "must_edit",
  shortlist: "shortlist",
  reject: "reject", rejected: "reject",
  reel: "reel", "reel clip": "reel",
  album: "album", "album photo": "album",
};

function normalizeCategory(s: string): Category | null {
  const k = s.trim().toLowerCase();
  return CATEGORY_ALIASES[k] ?? (CATEGORY_VALUES.includes(k as Category) ? (k as Category) : null);
}

function ImportPage() {
  const [rows, setRows] = useState<CsvRow[]>([]);
  const [projectId, setProjectId] = useState<string>("");
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects").select("id,name").order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const onFile = (file: File) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, "_"),
      complete: (out) => {
        const data = out.data.map((r) => ({
          file_name: (r.file_name ?? r.filename ?? r.name ?? "").trim(),
          category: (r.category ?? r.cat ?? r.label ?? "").trim(),
          project: (r.project ?? r.project_name ?? "").trim() || undefined,
        })).filter((r) => r.file_name);
        setRows(data);
        setResults([]);
        toast.success(`Parsed ${data.length} rows`);
      },
      error: (err) => toast.error(err.message),
    });
  };

  const applyImport = async () => {
    if (!projectId) return toast.error("Pick a project");
    if (rows.length === 0) return toast.error("No rows to import");
    setBusy(true);
    setResults([]);

    // fetch all media for this project once
    const { data: media, error } = await supabase
      .from("media_assets").select("id,file_name").eq("project_id", projectId);
    if (error) { setBusy(false); return toast.error(error.message); }

    const byName = new Map<string, string>(); // file_name -> media_id
    (media ?? []).forEach((m) => byName.set(m.file_name.toLowerCase(), m.id));

    const out: Result[] = [];
    for (const r of rows) {
      const cat = normalizeCategory(r.category);
      if (!cat) { out.push({ file_name: r.file_name, status: "skipped", message: `Unknown category "${r.category}"` }); continue; }
      const id = byName.get(r.file_name.toLowerCase());
      if (!id) { out.push({ file_name: r.file_name, status: "skipped", message: "File not found in project" }); continue; }
      const { error: upErr } = await supabase.from("media_assets").update({ category: cat }).eq("id", id);
      if (upErr) out.push({ file_name: r.file_name, status: "error", message: upErr.message });
      else out.push({ file_name: r.file_name, status: "ok" });
    }
    setResults(out);
    setBusy(false);
    const okCount = out.filter((x) => x.status === "ok").length;
    toast.success(`Applied ${okCount} of ${rows.length}`);
  };

  return (
    <div className="h-full overflow-y-auto">
      <header className="sticky top-0 z-10 backdrop-blur-md bg-background/80 border-b border-border px-10 py-5">
        <h1 className="font-serif italic text-3xl">Bulk CSV Import</h1>
        <p className="text-xs uppercase tracking-widest text-muted-foreground mt-1">
          Map filenames to categories from a spreadsheet
        </p>
      </header>

      <div className="px-10 py-8 max-w-4xl space-y-6">
        <section className="bg-panel border border-border rounded-2xl p-6">
          <h2 className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-3">1. Pick target project</h2>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm outline-none focus:border-accent"
          >
            <option value="">— Choose a project —</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <p className="text-xs text-muted-foreground mt-2">Files must already be uploaded to this project.</p>
        </section>

        <section className="bg-panel border border-border rounded-2xl p-6">
          <h2 className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-3">2. Upload CSV</h2>
          <label className="border-2 border-dashed border-border rounded-xl bg-background/50 hover:border-accent/40 p-8 flex flex-col items-center text-center cursor-pointer">
            <FileSpreadsheet className="size-8 text-accent mb-3" />
            <span className="text-sm font-medium">Drop or browse CSV</span>
            <span className="text-xs text-muted-foreground mt-1">
              Columns: <code className="font-mono text-foreground">file_name</code>, <code className="font-mono text-foreground">category</code>
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            />
          </label>
          <div className="mt-4 text-xs text-muted-foreground bg-background/40 rounded-lg p-3 font-mono">
            file_name,category<br />
            IMG_0042.JPG,final<br />
            IMG_0099.JPG,must_edit<br />
            CLIP_03.MP4,reel
          </div>
        </section>

        {rows.length > 0 && (
          <section className="bg-panel border border-border rounded-2xl p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
                3. Preview ({rows.length} rows)
              </h2>
              <button
                onClick={applyImport}
                disabled={busy || !projectId}
                className="px-4 py-2 bg-accent text-accent-foreground rounded-lg text-sm font-medium hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-2"
              >
                <UploadIcon className="size-4" />
                {busy ? "Importing…" : "Apply import"}
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto border border-border rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-background sticky top-0">
                  <tr><th className="text-left p-2">File name</th><th className="text-left p-2">Category</th></tr>
                </thead>
                <tbody>
                  {rows.slice(0, 200).map((r, i) => (
                    <tr key={i} className="border-t border-border">
                      <td className="p-2 font-mono">{r.file_name}</td>
                      <td className="p-2">{r.category}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length > 200 && <p className="p-2 text-center text-muted-foreground">…+{rows.length - 200} more</p>}
            </div>
          </section>
        )}

        {results.length > 0 && (
          <section className="bg-panel border border-border rounded-2xl p-6">
            <h2 className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-3">Results</h2>
            <div className="max-h-72 overflow-y-auto divide-y divide-border">
              {results.map((r, i) => (
                <div key={i} className="py-2 flex items-center gap-2 text-xs">
                  {r.status === "ok" ? <CheckCircle2 className="size-3.5 text-emerald-400" /> : <AlertCircle className="size-3.5 text-amber-400" />}
                  <span className="font-mono">{r.file_name}</span>
                  {r.message && <span className="text-muted-foreground">— {r.message}</span>}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
