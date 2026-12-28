import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CATEGORY_META, CATEGORY_VALUES, type Category, getSignedUrls } from "@/lib/media";
import { ArrowLeft, FileSpreadsheet, FileText, Link2, Download } from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";

export const Route = createFileRoute("/_authenticated/export/$projectId")({
  head: () => ({
    meta: [
      { title: "Export & Delivery — SRsaathi" },
      { name: "description", content: "Generate signed download links and a delivery manifest for client selections." },
    ],
  }),
  component: ExportPage,
});

type Row = {
  id: string;
  file_name: string;
  storage_path: string;
  size_bytes: number | null;
  category: Category | null;
};

function ExportPage() {
  const { projectId } = Route.useParams();
  const [selected, setSelected] = useState<Category[]>(["final", "must_edit", "album"]);
  const [expiresHours, setExpiresHours] = useState(72);
  const [busy, setBusy] = useState<string | null>(null);

  const projectQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("id,name,client_name,shoot_date")
        .eq("id", projectId).single();
      if (error) throw error;
      return data;
    },
  });

  const mediaQuery = useQuery({
    queryKey: ["media", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("media_assets")
        .select("id,file_name,storage_path,size_bytes,category")
        .eq("project_id", projectId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });

  const all = mediaQuery.data ?? [];
  const filtered = all.filter((r) => r.category && selected.includes(r.category));

  const counts = CATEGORY_VALUES.reduce<Record<Category, number>>((acc, c) => {
    acc[c] = all.filter((r) => r.category === c).length;
    return acc;
  }, { final: 0, must_edit: 0, shortlist: 0, reject: 0, reel: 0, album: 0 });

  const buildLinks = async () => {
    const paths = filtered.map((r) => r.storage_path);
    const signed = await getSignedUrls(paths, expiresHours * 3600);
    return filtered.map((r) => ({ ...r, url: signed.get(r.storage_path) ?? "" }));
  };

  const exportCSV = async () => {
    if (filtered.length === 0) return toast.error("Select at least one category with items");
    setBusy("csv");
    try {
      const rows = await buildLinks();
      const header = ["File Name", "Category", "Size (MB)", "Download URL (expires in " + expiresHours + "h)"];
      const lines = [
        header.join(","),
        ...rows.map((r) =>
          [
            csvEscape(r.file_name),
            r.category ? CATEGORY_META[r.category].label : "Unsorted",
            r.size_bytes ? (r.size_bytes / 1048576).toFixed(2) : "",
            csvEscape(r.url),
          ].join(","),
        ),
      ];
      downloadBlob(
        new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" }),
        `${projectQuery.data?.name ?? "delivery"}-manifest.csv`,
      );
      toast.success("CSV manifest ready");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  };

  const exportPDF = async () => {
    if (filtered.length === 0) return toast.error("Select at least one category with items");
    setBusy("pdf");
    try {
      const rows = await buildLinks();
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const project = projectQuery.data;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.text("Delivery Manifest", 40, 50);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      doc.text(`Project: ${project?.name ?? ""}`, 40, 72);
      let yOffset = 88;
      if (project?.client_name) {
        doc.text(`Client: ${project.client_name}`, 40, yOffset);
        yOffset += 16;
      }
      if (project?.shoot_date) {
        const dateStr = new Date(project.shoot_date.replace(/-/g, "/")).toLocaleDateString();
        doc.text(`Shoot Date: ${dateStr}`, 40, yOffset);
        yOffset += 16;
      }
      doc.text(`Generated: ${new Date().toLocaleString()}`, 40, yOffset);
      yOffset += 16;
      doc.text(`Links expire: ${expiresHours} hours`, 40, yOffset);
      yOffset += 16;
      doc.text(`Total files: ${rows.length}`, 40, yOffset);
      
      let y = yOffset + 32;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text("File", 40, y);
      doc.text("Category", 280, y);
      doc.text("Size", 400, y);
      doc.text("Link", 460, y);
      y += 6;
      doc.setLineWidth(0.5);
      doc.line(40, y, 555, y);
      y += 14;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);

      for (const r of rows) {
        if (y > 780) { doc.addPage(); y = 50; }
        doc.text(truncate(r.file_name, 40), 40, y);
        doc.text(r.category ? CATEGORY_META[r.category].label : "—", 280, y);
        doc.text(r.size_bytes ? `${(r.size_bytes / 1048576).toFixed(1)} MB` : "—", 400, y);
        doc.setTextColor(80, 100, 220);
        doc.textWithLink("Download", 460, y, { url: r.url });
        doc.setTextColor(0, 0, 0);
        y += 14;
      }
      doc.save(`${project?.name ?? "delivery"}-manifest.pdf`);
      toast.success("PDF manifest ready");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  };

  const copyAllLinks = async () => {
    if (filtered.length === 0) return toast.error("Nothing to share");
    setBusy("copy");
    try {
      const rows = await buildLinks();
      const text = rows.map((r) => `${r.file_name}\t${r.url}`).join("\n");
      await navigator.clipboard.writeText(text);
      toast.success(`Copied ${rows.length} links`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="h-full overflow-y-auto">
      <header className="sticky top-0 z-10 backdrop-blur-md bg-background/80 border-b border-border px-10 py-5 flex items-center justify-between">
        <div>
          <Link to="/workspace/$projectId" params={{ projectId }} className="text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground inline-flex items-center gap-1 mb-2">
            <ArrowLeft className="size-3" /> Back to workspace
          </Link>
          <h1 className="font-serif italic text-3xl">Export & Delivery</h1>
          <p className="text-xs uppercase tracking-widest text-muted-foreground mt-1">
            {projectQuery.data?.name ?? "Project"}
          </p>
        </div>
      </header>

      <div className="px-10 py-8 max-w-4xl space-y-6">
        <section className="bg-panel border border-border rounded-2xl p-6">
          <h2 className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-4">Categories to include</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {CATEGORY_VALUES.map((c) => {
              const meta = CATEGORY_META[c];
              const active = selected.includes(c);
              return (
                <button
                  key={c}
                  onClick={() =>
                    setSelected((prev) => prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c])
                  }
                  className={`flex items-center justify-between p-3 rounded-lg border transition ${active ? meta.cls : "border-border text-muted-foreground hover:text-foreground"}`}
                >
                  <span className="text-sm font-medium">{meta.label}</span>
                  <span className="text-[11px] font-mono opacity-70">{counts[c]}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="bg-panel border border-border rounded-2xl p-6">
          <label className="block">
            <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">Link expiry (hours)</span>
            <input
              type="number"
              min={1}
              max={168}
              value={expiresHours}
              onChange={(e) => setExpiresHours(Math.max(1, Math.min(168, Number(e.target.value) || 72)))}
              className="mt-1.5 w-32 bg-background border border-border rounded-md px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <span className="ml-3 text-xs text-muted-foreground">Signed download URLs in the manifest expire after this.</span>
          </label>
        </section>

        <section className="bg-panel border border-border rounded-2xl p-6">
          <h2 className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mb-2">Generate manifest</h2>
          <p className="text-sm text-muted-foreground mb-4">
            {filtered.length} file{filtered.length === 1 ? "" : "s"} selected for delivery.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              onClick={exportCSV}
              disabled={busy !== null}
              className="flex items-center justify-center gap-2 bg-accent text-accent-foreground py-3 rounded-lg text-sm font-medium hover:opacity-90 disabled:opacity-50"
            >
              <FileSpreadsheet className="size-4" />
              {busy === "csv" ? "Generating…" : "Download CSV"}
            </button>
            <button
              onClick={exportPDF}
              disabled={busy !== null}
              className="flex items-center justify-center gap-2 bg-background border border-border py-3 rounded-lg text-sm font-medium hover:bg-panel-elevated disabled:opacity-50"
            >
              <FileText className="size-4" />
              {busy === "pdf" ? "Generating…" : "Download PDF"}
            </button>
            <button
              onClick={copyAllLinks}
              disabled={busy !== null}
              className="flex items-center justify-center gap-2 bg-background border border-border py-3 rounded-lg text-sm font-medium hover:bg-panel-elevated disabled:opacity-50"
            >
              <Link2 className="size-4" />
              {busy === "copy" ? "Copying…" : "Copy links"}
            </button>
          </div>
        </section>

        <p className="text-xs text-muted-foreground flex items-center gap-2">
          <Download className="size-3" />
          Manifests include filename, category, size, and a time-limited signed download URL per file.
        </p>
      </div>
    </div>
  );
}

function csvEscape(v: string): string {
  if (v == null) return "";
  if (/[",\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}
function truncate(s: string, n: number) { return s.length <= n ? s : s.slice(0, n - 1) + "…"; }
function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
