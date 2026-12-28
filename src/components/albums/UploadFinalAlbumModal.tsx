import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { albumShareUrl, type AlbumViewMode } from "@/lib/albums";
import { DatePickerField } from "@/components/ui/date-picker";
import {
  BookOpen,
  CheckCircle2,
  Copy,
  ExternalLink,
  ImagePlus,
  Link2,
  Loader2,
  ScrollText,
  Touchpad,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

type UploadSpread = {
  id: string;
  file: File;
  status: "queued" | "uploading" | "done" | "error";
  error?: string;
};

export function UploadFinalAlbumModal({
  open,
  onClose,
  initialProjectId,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  initialProjectId?: string | null;
  onCreated?: (albumToken: string) => void;
}) {
  const { user, companyId, role } = useAuth();
  const qc = useQueryClient();

  const [projectId, setProjectId] = useState(initialProjectId || "");
  const [title, setTitle] = useState("");
  const [clientName, setClientName] = useState("");
  const [shootDate, setShootDate] = useState("");
  const [viewMode, setViewMode] = useState<AlbumViewMode>("tap");
  const [files, setFiles] = useState<UploadSpread[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploadedCount, setUploadedCount] = useState(0);
  const [createdAlbum, setCreatedAlbum] = useState<{
    title: string;
    shareToken: string;
    viewMode: AlbumViewMode;
    pageCount: number;
  } | null>(null);

  const projectsQuery = useQuery({
    queryKey: ["album-modal-projects", companyId, role],
    queryFn: async () => {
      let query = supabase
        .from("projects")
        .select("id,name,client_name,shoot_date,company_id")
        .order("created_at", { ascending: false });
      if (companyId) query = query.eq("company_id", companyId);
      const { data, error } = await query;
      if (error) return [];
      return data ?? [];
    },
    enabled: open,
  });

  if (!open) return null;

  const projects = projectsQuery.data ?? [];

  const handleSelectProject = (pid: string) => {
    setProjectId(pid);
    const chosen = projects.find((p) => p.id === pid);
    if (chosen) {
      if (!title.trim()) setTitle(`${chosen.name} — Final Album`);
      if (!clientName.trim() && chosen.client_name) setClientName(chosen.client_name);
      if (!shootDate && chosen.shoot_date) setShootDate(chosen.shoot_date);
    }
  };

  const onPickFiles = (list: FileList | null) => {
    if (!list) return;
    const sorted = Array.from(list)
      .filter((f) => f.type.startsWith("image/") || /\.(jpg|jpeg|png|webp)$/i.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    if (sorted.length === 0) {
      toast.error("Please select album image files (JPG, PNG, WEBP).");
      return;
    }
    setFiles((prev) => [
      ...prev,
      ...sorted.map((file) => ({
        id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
        file,
        status: "queued" as const,
      })),
    ]);
  };

  const removeSpread = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const resetAndClose = () => {
    setProjectId(initialProjectId || "");
    setTitle("");
    setClientName("");
    setShootDate("");
    setViewMode("tap");
    setFiles([]);
    setUploadedCount(0);
    setCreatedAlbum(null);
    onClose();
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return toast.error("Please sign in first.");
    if (!title.trim()) return toast.error("Album title is required.");
    if (files.length === 0) return toast.error("Please add at least 1 designed album page.");

    const chosenProject = projects.find((p) => p.id === projectId);
    const targetCompanyId = chosenProject?.company_id || companyId || null;

    setBusy(true);
    setUploadedCount(0);
    try {
      const { data: album, error: albumErr } = await (supabase as any)
        .from("final_albums")
        .insert({
          project_id: projectId || null,
          company_id: targetCompanyId,
          owner_id: user.id,
          title: title.trim(),
          client_name: clientName.trim() || null,
          shoot_date: shootDate || null,
          view_mode: viewMode,
          is_public: true,
        })
        .select("id,share_token,title,view_mode")
        .single();

      if (albumErr) throw albumErr;

      let cursor = 0;
      let done = 0;
      const concurrency = 4;

      const uploadOne = async (spread: UploadSpread, pageOrder: number) => {
        const safeName = spread.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const padded = String(pageOrder + 1).padStart(3, "0");
        // Prefix with user.id so existing storage.objects INSERT policy passes cleanly
        const path = `${user.id}/albums/${album.id}/${padded}-${Date.now()}-${safeName}`;
        setFiles((prev) =>
          prev.map((f) => (f.id === spread.id ? { ...f, status: "uploading", error: undefined } : f))
        );
        try {
          const { error: upErr } = await supabase.storage
            .from("media")
            .upload(path, spread.file, { contentType: spread.file.type || undefined, upsert: false });
          if (upErr) throw upErr;

          const { error: insErr } = await (supabase as any).from("final_album_pages").insert({
            album_id: album.id,
            file_name: spread.file.name,
            storage_path: path,
            mime_type: spread.file.type || null,
            size_bytes: spread.file.size,
            page_order: pageOrder,
          });
          if (insErr) throw insErr;

          done++;
          setUploadedCount(done);
          setFiles((prev) => prev.map((f) => (f.id === spread.id ? { ...f, status: "done" } : f)));
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Upload failed";
          setFiles((prev) =>
            prev.map((f) => (f.id === spread.id ? { ...f, status: "error", error: msg } : f))
          );
          throw err;
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, files.length) }, async () => {
          while (cursor < files.length) {
            const idx = cursor++;
            await uploadOne(files[idx], idx);
          }
        })
      );

      qc.invalidateQueries({ queryKey: ["final-albums"] });
      toast.success("Final design album ready to share!");
      onCreated?.(album.share_token);
      setCreatedAlbum({
        title: album.title,
        shareToken: album.share_token,
        viewMode: album.view_mode,
        pageCount: done,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload final album");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="bg-panel border border-border rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
              <BookOpen className="size-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground">Upload Final Design Album</h3>
              <p className="text-xs text-muted-foreground">
                Upload designed spreads for tapable flipbook or scrollable viewing &amp; link sharing.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="size-8 rounded-lg hover:bg-panel-elevated flex items-center justify-center text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        {createdAlbum ? (() => {
          const shareLink = albumShareUrl(createdAlbum.shareToken);
          return (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                  <CheckCircle2 className="size-5" />
                  Final Album Published ({createdAlbum.pageCount} pages)
                </div>
                <p className="text-xs text-muted-foreground">
                  Share this link with your client — they can view <strong className="text-foreground">{createdAlbum.title}</strong> in{" "}
                  <strong className="text-foreground">Tap Flipbook</strong> or <strong className="text-foreground">Scroll</strong> mode without needing to log in.
                </p>
                <div className="flex items-center gap-2 bg-background/70 border border-border rounded-xl p-2.5">
                  <input
                    type="text"
                    readOnly
                    value={shareLink}
                    onClick={(e) => e.currentTarget.select()}
                    className="flex-1 bg-transparent text-xs font-mono text-foreground outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(shareLink);
                      toast.success("Album share link copied!");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-accent text-accent-foreground text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Link2 className="size-3.5" /> Copy Link
                  </button>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="flex-1 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground"
                >
                  Done
                </button>
                <a
                  href={`/album/${createdAlbum.shareToken}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 py-2.5 rounded-xl bg-accent text-accent-foreground text-sm font-bold inline-flex items-center justify-center gap-2 hover:opacity-90"
                >
                  <ExternalLink className="size-4" /> Open Album
                </a>
              </div>
            </div>
          );
        })() : (
          <form onSubmit={handleUpload} className="space-y-4">
            {projects.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Link to Shoot / Project (Optional)
                </label>
                <select
                  value={projectId}
                  onChange={(e) => handleSelectProject(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-accent"
                >
                  <option value="">— Standalone Album —</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id} className="bg-popover text-popover-foreground">
                      {p.name} {p.client_name ? `(${p.client_name})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Album Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Rahul & Priya Wedding Album"
                className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-accent"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Client Name
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-accent"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Event Date
                </label>
                <DatePickerField value={shootDate} onChange={setShootDate} placeholder="Select date" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Default Viewing Experience
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode("tap")}
                  className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                    viewMode === "tap"
                      ? "border-accent bg-accent/15 text-foreground"
                      : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Touchpad className="size-4 text-accent shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold">Tap / Flip Pages</p>
                    <p className="text-[10px] opacity-75">Tap sides or swipe page-by-page</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("scroll")}
                  className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                    viewMode === "scroll"
                      ? "border-accent bg-accent/15 text-foreground"
                      : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <ScrollText className="size-4 text-accent shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold">Scrollable Lookbook</p>
                    <p className="text-[10px] opacity-75">Smooth vertical continuous scroll</p>
                  </div>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Designed Album Pages / Spreads *
              </label>
              <label className="border-2 border-dashed border-border hover:border-accent/50 rounded-xl bg-background/50 p-6 flex flex-col items-center text-center cursor-pointer transition">
                <ImagePlus className="size-7 text-accent mb-2" />
                <span className="text-xs font-semibold text-foreground">
                  Select album spread images (sorted automatically by filename)
                </span>
                <span className="text-[11px] text-muted-foreground mt-1">
                  JPG, PNG, WEBP · e.g. Page-01.jpg, Page-02.jpg...
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    onPickFiles(e.target.files);
                    e.currentTarget.value = "";
                  }}
                />
              </label>

              {files.length > 0 && (
                <div className="max-h-40 overflow-y-auto space-y-1 bg-background/50 border border-border rounded-xl p-2.5">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1 pb-1">
                    <span>{files.length} spread{files.length !== 1 ? "s" : ""} queued</span>
                    {!busy && (
                      <button
                        type="button"
                        onClick={() => setFiles([])}
                        className="text-red-400 hover:underline"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                  {files.map((f, idx) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-panel text-xs"
                    >
                      <span className="font-mono text-[10px] text-muted-foreground w-6">#{idx + 1}</span>
                      <span className="truncate flex-1 text-foreground">{f.file.name}</span>
                      {f.status === "done" ? (
                        <span className="text-[10px] text-emerald-400 font-semibold">Uploaded</span>
                      ) : f.status === "uploading" ? (
                        <Loader2 className="size-3 animate-spin text-accent" />
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => removeSpread(f.id)}
                          className="p-0.5 text-muted-foreground hover:text-red-400"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-2 border-t border-border">
              <button
                type="button"
                disabled={busy}
                onClick={resetAndClose}
                className="flex-1 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || files.length === 0 || !title.trim()}
                className="flex-1 py-2.5 rounded-xl bg-accent text-accent-foreground text-sm font-bold hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                {busy ? `Uploading (${uploadedCount}/${files.length})…` : "Publish & Get Share Link"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
