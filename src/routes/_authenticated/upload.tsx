import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { DatePickerField } from "@/components/ui/date-picker";
import { CloudUpload, FileImage, FileVideo, Database, CheckCircle2, Loader2, X, Copy, RefreshCw, Eye, EyeOff, FolderUp, Trash2 } from "lucide-react";
import { z } from "zod";

export const Route = createFileRoute("/_authenticated/upload")({
  head: () => ({
    meta: [
      { title: "Upload Media — SRsaathi" },
      { name: "description", content: "Drop in raw photos and videos to start a new selection session." },
    ],
  }),
  component: UploadPage,
});

const projectSchema = z.object({
  name: z.string().trim().min(1, "Project name required").max(120),
  client_name: z.string().trim().min(1, "Client name required").max(120),
  client_email: z.string().trim().email("Please enter a valid email address").max(255),
  client_password: z.string().min(6, "Password must be at least 6 characters").max(100),
  target_photos_no: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : val),
    z.coerce.number().int().min(1, "Target photos number must be at least 1").optional().nullable()
  ),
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

const generateRandomPassword = () => {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";
  let pass = "";
  for (let i = 0; i < 12; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
};

function UploadPage() {
  const { user, role, companyId } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const initialized = useRef(false);

  const { data: projects = [] } = useQuery({
    queryKey: ["projects", companyId],
    queryFn: async () => {
      let query = supabase
        .from("projects")
        .select("id,name,client_name,shoot_date,target_photos_no,created_at,company_id")
        .order("created_at", { ascending: false });
      if (companyId) query = query.eq("company_id", companyId);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: existingClients = [] } = useQuery({
    queryKey: ["upload-clients", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("profiles")
        .select("id, display_name, email")
        .eq("company_id", companyId)
        .eq("role", "client")
        .order("display_name");
      if (error) return [];
      return data ?? [];
    },
    enabled: !!companyId,
  });

  const [projectId, setProjectId] = useState<string>("__new");
  const [clientMode, setClientMode] = useState<"new" | "existing">("new");
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [name, setName] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPassword, setClientPassword] = useState("");
  const [showClientPassword, setShowClientPassword] = useState(false);
  const [targetPhotosNo, setTargetPhotosNo] = useState("");
  const [shootDate, setShootDate] = useState("");
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [items, setItems] = useState<UploadItem[]>([]);
  const [createdClientCreds, setCreatedClientCreds] = useState<{
    email: string;
    password: string;
    projectName: string;
    targetPhotos: number | null;
  } | null>(null);

  // Pre-select requested project (?projectId=...) or keep __new (?new=1), otherwise latest project
  useEffect(() => {
    if (initialized.current) return;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const requestedPid = params.get("projectId");
      if (requestedPid && projects.some((p) => p.id === requestedPid)) {
        setProjectId(requestedPid);
        initialized.current = true;
        return;
      }
      if (params.get("new") === "1") {
        setProjectId("__new");
        initialized.current = true;
        return;
      }
    }
    if (projects.length > 0) {
      setProjectId(projects[0].id);
      initialized.current = true;
    }
  }, [projects]);

  const ensureProject = async (): Promise<string | null> => {
    if (projectId !== "__new") return projectId;

    const targetNum = targetPhotosNo.trim() ? parseInt(targetPhotosNo, 10) : null;
    if (targetNum !== null && (Number.isNaN(targetNum) || targetNum < 1)) {
      toast.error("Target photos number must be at least 1");
      return null;
    }

    if (clientMode === "existing") {
      if (!name.trim()) {
        toast.error("Project name required");
        return null;
      }
      const chosen = existingClients.find((c) => c.id === selectedClientId);
      if (!chosen) {
        toast.error("Please select an existing client profile");
        return null;
      }
      setCreating(true);
      try {
        const { data: projData, error: projError } = await supabase
          .from("projects")
          .insert({
            owner_id: user!.id,
            company_id: companyId,
            name: name.trim(),
            client_name: chosen.display_name || chosen.email || "Client",
            assigned_client_id: chosen.id,
            shoot_date: shootDate || null,
            target_photos_no: targetNum,
          })
          .select("id")
          .single();
        if (projError) throw projError;
        qc.invalidateQueries({ queryKey: ["projects"] });
        setProjectId(projData.id);
        setName("");
        setTargetPhotosNo("");
        setShootDate("");
        return projData.id;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to create project");
        return null;
      } finally {
        setCreating(false);
      }
    }

    const parsed = projectSchema.safeParse({
      name,
      client_name: clientName,
      client_email: clientEmail,
      client_password: clientPassword,
      target_photos_no: targetPhotosNo,
      shoot_date: shootDate,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return null;
    }
    setCreating(true);
    try {
      const { data: clientUserId, error: rpcError } = await (supabase as any).rpc("admin_create_user", {
        _email: parsed.data.client_email,
        _password: parsed.data.client_password,
        _display_name: parsed.data.client_name,
        _role: "client",
        _company_id: companyId,
      });

      if (rpcError) throw rpcError;
      if (!clientUserId) throw new Error("Failed to create client user");

      if (role === "super_admin") {
        await supabase.from("profiles").upsert({
          id: clientUserId,
          email: parsed.data.client_email.toLowerCase(),
          display_name: parsed.data.client_name,
          role: "client",
          company_id: companyId,
        });
      }

      const { data: projData, error: projError } = await supabase
        .from("projects")
        .insert({
          owner_id: user!.id,
          company_id: companyId,
          name: parsed.data.name,
          client_name: parsed.data.client_name,
          assigned_client_id: clientUserId,
          shoot_date: parsed.data.shoot_date || null,
          target_photos_no: parsed.data.target_photos_no || null,
        })
        .select("id")
        .single();

      if (projError) throw projError;
      
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["upload-clients", companyId] });
      setProjectId(projData.id);

      setCreatedClientCreds({
        email: parsed.data.client_email,
        password: parsed.data.client_password,
        projectName: parsed.data.name,
        targetPhotos: parsed.data.target_photos_no || null,
      });

      // Clear input fields
      setName("");
      setClientName("");
      setClientEmail("");
      setClientPassword("");
      setTargetPhotosNo("");
      setShootDate("");

      return projData.id;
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
    if (items.length === 0 || uploading) {
      if (items.length === 0) toast.error("Add some files first");
      return;
    }
    const pid = await ensureProject();
    if (!pid) return;

    const queue = items.filter((i) => i.status === "queued" || i.status === "error");
    if (queue.length === 0) return;

    setUploading(true);
    let firstUploadedPath: string | null = null;
    let firstUploadedIsImage = false;
    let cursor = 0;
    let succeededCount = 0;
    let failedCount = 0;
    let firstErrorMessage: string | null = null;
    const targetCompanyId = projects.find((p) => p.id === pid)?.company_id ?? companyId ?? null;

    const uploadOne = async (item: UploadItem) => {
      const safeName = item.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${user!.id}/${pid}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeName}`;
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, status: "uploading", progress: 15, error: undefined } : i)));
      try {
        const { error: upErr } = await supabase.storage
          .from("media")
          .upload(path, item.file, { contentType: item.file.type || undefined, upsert: false });
        if (upErr) throw upErr;

        setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, progress: 80 } : i)));

        const { error: insErr } = await supabase.from("media_assets").insert({
          project_id: pid,
          owner_id: user!.id,
          company_id: targetCompanyId,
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

        succeededCount++;
        setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, status: "done", progress: 100 } : i)));
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Upload failed";
        failedCount++;
        if (!firstErrorMessage) firstErrorMessage = msg;
        setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, status: "error", error: msg } : i)));
      }
    };

    const concurrency = 5;
    const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
      while (cursor < queue.length) {
        const idx = cursor++;
        await uploadOne(queue[idx]);
      }
    });
    await Promise.all(workers);

    // If project has no cover yet, set first uploaded image as cover
    if (firstUploadedIsImage && firstUploadedPath) {
      const { data: proj } = await supabase
        .from("projects").select("cover_path").eq("id", pid).single();
      if (proj && !proj.cover_path) {
        await supabase.from("projects").update({ cover_path: firstUploadedPath }).eq("id", pid);
      }
    }

    setUploading(false);
    qc.invalidateQueries({ queryKey: ["projects"] });
    qc.invalidateQueries({ queryKey: ["projects-dashboard"] });
    qc.invalidateQueries({ queryKey: ["media", pid] });
    if (failedCount > 0) {
      toast.error(`${failedCount} file${failedCount !== 1 ? "s" : ""} failed: ${firstErrorMessage}`);
    } else if (succeededCount > 0) {
      toast.success(`Uploaded ${succeededCount} file${succeededCount !== 1 ? "s" : ""} successfully`);
    }
  };

  const doneCount = items.filter((i) => i.status === "done").length;
  const errorCount = items.filter((i) => i.status === "error").length;
  const uploadingCount = items.filter((i) => i.status === "uploading").length;
  const visibleItems = [
    ...items.filter((i) => i.status === "uploading" || i.status === "error"),
    ...items.filter((i) => i.status === "queued"),
    ...items.filter((i) => i.status === "done"),
  ].slice(0, 80);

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
        {projectId !== "__new" && (
          <button
            onClick={() => navigate({ to: "/workspace/$projectId", params: { projectId } })}
            className="px-4 py-2 bg-accent text-accent-foreground rounded-lg text-sm font-medium shadow-glow-accent hover:opacity-90"
          >
            Open Workspace →
          </button>
        )}
      </header>

      <div className="px-10 py-8 max-w-4xl space-y-8">
        {/* Client account credentials callout */}
        {createdClientCreds && (
          <section className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-6 relative animate-in fade-in slide-in-from-top-4 duration-300">
            <button
              onClick={() => setCreatedClientCreds(null)}
              className="absolute top-4 right-4 text-emerald-400 hover:text-emerald-300 size-8 rounded-lg flex items-center justify-center transition-colors"
            >
              <X className="size-4" />
            </button>
            <div className="flex items-start gap-4">
              <div className="size-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <CheckCircle2 className="size-5" />
              </div>
              <div className="space-y-2 flex-1 min-w-0">
                <h3 className="text-sm font-bold text-emerald-400 uppercase tracking-widest">
                  Client Account Created
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  A new client account has been provisioned for the project <strong className="text-foreground">{createdClientCreds.projectName}</strong>. Share these credentials with the client so they can access their workspace.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 bg-background/50 border border-border/50 rounded-xl p-4">
                  <div>
                    <span className="text-[9px] uppercase tracking-widest text-muted-foreground block font-bold">Client Email</span>
                    <span className="text-xs font-mono font-medium text-foreground select-all">{createdClientCreds.email}</span>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase tracking-widest text-muted-foreground block font-bold">Temporary Password</span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs font-mono font-medium text-foreground select-all">{createdClientCreds.password}</span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(createdClientCreds.password);
                          toast.success("Password copied to clipboard");
                        }}
                        className="p-1 text-muted-foreground hover:text-foreground hover:bg-panel rounded transition-colors"
                        title="Copy Password"
                      >
                        <Copy className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  {createdClientCreds.targetPhotos && (
                    <div className="md:col-span-2 border-t border-border/40 pt-2.5 mt-1">
                      <span className="text-[9px] uppercase tracking-widest text-muted-foreground block font-bold">Target Selection Limit</span>
                      <span className="text-xs font-semibold text-foreground">{createdClientCreds.targetPhotos} photos</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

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

          {projectId !== "__new" && (() => {
            const selectedProject = projects.find((p) => p.id === projectId);
            if (!selectedProject) return null;
            return (
              <div className="bg-background/40 border border-border/80 rounded-xl p-4 mt-2 grid grid-cols-2 sm:grid-cols-4 gap-4 animate-in fade-in duration-200">
                <div>
                  <span className="text-[9px] uppercase tracking-widest text-muted-foreground block font-bold">Client Name</span>
                  <span className="text-xs font-semibold text-foreground truncate block">{selectedProject.client_name || "—"}</span>
                </div>
                <div>
                  <span className="text-[9px] uppercase tracking-widest text-muted-foreground block font-bold">Shoot Date</span>
                  <span className="text-xs font-semibold text-foreground block">
                    {selectedProject.shoot_date
                      ? new Date(selectedProject.shoot_date.replace(/-/g, "/")).toLocaleDateString()
                      : "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] uppercase tracking-widest text-muted-foreground block font-bold">Selection Limit</span>
                  <span className="text-xs font-semibold text-foreground block">
                    {selectedProject.target_photos_no
                      ? `${selectedProject.target_photos_no} photos`
                      : "Unlimited"}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] uppercase tracking-widest text-muted-foreground block font-bold">Created</span>
                  <span className="text-xs font-semibold text-foreground block">
                    {new Date(selectedProject.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            );
          })()}

          {projectId === "__new" && (
            <>
              {existingClients.length > 0 && (
                <div className="inline-flex p-1 bg-background border border-border rounded-lg mb-4">
                  <button
                    type="button"
                    onClick={() => setClientMode("new")}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                      clientMode === "new" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    + New Client Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => setClientMode("existing")}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                      clientMode === "existing" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Existing Client ({existingClients.length})
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="Event Name (Project name)" required>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Miller & Hayes Wedding"
                    maxLength={120}
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm outline-none focus:border-accent transition"
                  />
                </Field>
                {clientMode === "existing" ? (
                  <Field label="Select Client Profile" required>
                    <select
                      value={selectedClientId}
                      onChange={(e) => setSelectedClientId(e.target.value)}
                      className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm outline-none focus:border-accent transition"
                    >
                      <option value="">— Choose a client —</option>
                      {existingClients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.display_name || c.email} ({c.email})
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : (
                  <>
                    <Field label="Client name" required>
                      <input
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Miller Hayes"
                        maxLength={120}
                        className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm outline-none focus:border-accent transition"
                      />
                    </Field>
                    <Field label="Client Email" required>
                      <input
                        type="email"
                        value={clientEmail}
                        onChange={(e) => setClientEmail(e.target.value)}
                        placeholder="client@example.com"
                        maxLength={255}
                        className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm outline-none focus:border-accent transition"
                      />
                    </Field>
                    <Field label="Client Password" required>
                      <div className="flex items-center bg-background border border-border rounded-md px-3 py-1 focus-within:border-accent transition">
                        <input
                          type={showClientPassword ? "text" : "password"}
                          value={clientPassword}
                          onChange={(e) => setClientPassword(e.target.value)}
                          placeholder="Temporary password"
                          maxLength={100}
                          className="flex-1 bg-transparent py-1 text-sm outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowClientPassword((v) => !v)}
                          aria-label={showClientPassword ? "Hide password" : "Show password"}
                          className="text-muted-foreground hover:text-foreground transition shrink-0 ml-2"
                        >
                          {showClientPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const pass = generateRandomPassword();
                            setClientPassword(pass);
                            toast.success("Generated random password!");
                          }}
                          className="text-xs font-bold uppercase tracking-widest text-accent hover:text-accent/80 shrink-0 ml-2"
                        >
                          Generate
                        </button>
                      </div>
                    </Field>
                  </>
                )}
                <Field label="Target Selection Limit (Images / Videos count)">
                  <input
                    type="number"
                    value={targetPhotosNo}
                    onChange={(e) => setTargetPhotosNo(e.target.value)}
                    placeholder="e.g. 50"
                    min={1}
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm outline-none focus:border-accent transition"
                  />
                </Field>
                <Field label="Shoot date">
                  <DatePickerField
                    value={shootDate}
                    onChange={setShootDate}
                    placeholder="Select shoot date"
                    className="rounded-md bg-background py-2"
                  />
                </Field>
              </div>

              <div className="mt-6 pt-6 border-t border-border flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    const pid = await ensureProject();
                    if (pid) {
                      toast.success("Project and Client created successfully!");
                    }
                  }}
                  disabled={creating}
                  className="px-5 py-2.5 bg-accent text-accent-foreground text-sm font-semibold rounded-lg shadow-glow-accent hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
                >
                  {creating && <Loader2 className="size-4 animate-spin" />}
                  Create Project
                </button>
              </div>
            </>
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
            onChange={(e) => {
              onPickFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
            className="hidden"
            onChange={(e) => {
              onPickFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <div className="size-16 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center mb-5 shadow-glow-accent">
            <CloudUpload className="size-7 text-accent" />
          </div>
          <h2 className="font-serif italic text-2xl">Drop your shoot here</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-md">
            JPEG, PNG, WEBP, RAW (ARW · CR3 · NEF · DNG), MP4, MOV. Up to 500 MB per file.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}
              className="px-5 py-2.5 bg-accent text-accent-foreground text-sm font-medium rounded-lg shadow-glow-accent hover:opacity-90"
            >
              Browse files
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); folderInputRef.current?.click(); }}
              className="px-4 py-2.5 border border-border bg-background hover:bg-panel-elevated text-sm font-medium rounded-lg inline-flex items-center gap-2 transition"
            >
              <FolderUp className="size-4" />
              Browse folder
            </button>
          </div>
          <div className="mt-6 flex gap-6 text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
            <span className="flex items-center gap-1.5"><FileImage className="size-3" /> Images</span>
            <span className="flex items-center gap-1.5"><FileVideo className="size-3" /> Video</span>
            <span className="flex items-center gap-1.5"><Database className="size-3" /> RAW</span>
          </div>
        </section>

        {/* Queue */}
        {items.length > 0 && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
                  Queue ({items.length}) · {doneCount} uploaded · {uploadingCount} active{errorCount > 0 ? ` · ${errorCount} failed` : ""}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {!uploading && (
                  <button
                    type="button"
                    onClick={() => setItems([])}
                    className="px-3 py-2 border border-border rounded-lg text-xs font-semibold text-destructive hover:bg-destructive/10 inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="size-3.5" />
                    Clear queue
                  </button>
                )}
                {doneCount > 0 && !uploading && (
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((i) => i.status !== "done"))}
                    className="px-3 py-2 border border-border rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground"
                  >
                    Clear uploaded
                  </button>
                )}
                <button
                  onClick={startUpload}
                  disabled={creating || uploading}
                  className="px-4 py-2 bg-accent text-accent-foreground rounded-lg text-sm font-medium shadow-glow-accent hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {(creating || uploading) && <Loader2 className="size-4 animate-spin" />}
                  {creating ? "Creating project…" : uploading ? `Uploading (${doneCount}/${items.length})…` : errorCount > 0 && doneCount + errorCount === items.length ? "Retry failed" : "Start upload"}
                </button>
              </div>
            </div>

            <div className="h-2 w-full bg-panel border border-border rounded-full overflow-hidden">
              <div
                className="h-full bg-accent transition-all duration-300"
                style={{ width: `${items.length ? Math.round((doneCount / items.length) * 100) : 0}%` }}
              />
            </div>

            <div className="bg-panel border border-border rounded-2xl divide-y divide-border overflow-hidden">
              {visibleItems.map((q) => (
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
                        {q.status !== "uploading" && (
                          <button
                            type="button"
                            onClick={() => setItems((prev) => prev.filter((item) => item.id !== q.id))}
                            title="Remove from queue"
                            className="p-1 rounded hover:bg-background text-muted-foreground hover:text-destructive transition"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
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
              {items.length > visibleItems.length && (
                <div className="p-3 text-center text-xs text-muted-foreground">
                  Showing {visibleItems.length} of {items.length} queued items to keep the UI fast.
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="block">
      <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground block">
        {label}{required && <span className="text-destructive ml-0.5">*</span>}
      </span>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}
