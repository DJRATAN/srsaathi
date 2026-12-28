import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { z } from "zod";
import { DatePickerField } from "@/components/ui/date-picker";
import { buildClientInviteMessage, clientLoginUrl, createShareToken, shareUrl } from "@/lib/share";
import {
  Building2,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FolderPlus,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  Upload,
  User,
  X,
} from "lucide-react";

const newClientProjectSchema = z.object({
  projectName: z.string().trim().min(1, "Event / Project name is required").max(120),
  clientName: z.string().trim().min(1, "Client name is required").max(120),
  email: z.string().trim().email("Please enter a valid client email").max(255),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
  targetMediaCount: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? null : val),
    z.coerce.number().int().min(1, "Images / Videos count must be at least 1").nullable()
  ),
  shootDate: z.string().optional().or(z.literal("")),
});

function generateRandomPassword() {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";
  let pass = "";
  for (let i = 0; i < 12; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}

export function CreateProjectEventModal({
  open,
  onClose,
  initialCompanyId,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  initialCompanyId?: string | null;
  onCreated?: (projectId: string) => void;
}) {
  const { user, role, companyId: authCompanyId } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(
    initialCompanyId || authCompanyId || ""
  );
  const [clientMode, setClientMode] = useState<"new" | "existing">("new");
  const [existingClientId, setExistingClientId] = useState("");
  const [projectName, setProjectName] = useState("");
  const [clientName, setClientName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [targetMediaCount, setTargetMediaCount] = useState("");
  const [shootDate, setShootDate] = useState("");
  const [busy, setBusy] = useState(false);

  const [createdResult, setCreatedResult] = useState<{
    projectId: string;
    projectName: string;
    companyId: string;
    companyName: string;
    clientName: string;
    email: string;
    password: string | null;
    reviewLink?: string | null;
  } | null>(null);
  const [creatingReviewLink, setCreatingReviewLink] = useState(false);

  const effectiveCompanyId = selectedCompanyId || initialCompanyId || authCompanyId || "";

  const companiesQuery = useQuery({
    queryKey: ["modal-companies"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, name")
        .order("name");
      if (error) return [];
      return data ?? [];
    },
    enabled: open && (role === "super_admin" || !effectiveCompanyId),
  });

  const activeCompanyQuery = useQuery({
    queryKey: ["modal-company", effectiveCompanyId],
    queryFn: async () => {
      if (!effectiveCompanyId) return null;
      const { data } = await supabase
        .from("companies")
        .select("id, name")
        .eq("id", effectiveCompanyId)
        .single();
      return data;
    },
    enabled: open && !!effectiveCompanyId,
  });

  const clientsQuery = useQuery({
    queryKey: ["modal-company-clients", effectiveCompanyId],
    queryFn: async () => {
      if (!effectiveCompanyId) return [];
      const { data } = await supabase
        .from("profiles")
        .select("id, display_name, email")
        .eq("company_id", effectiveCompanyId)
        .eq("role", "client")
        .order("display_name");
      return data ?? [];
    },
    enabled: open && !!effectiveCompanyId,
  });

  if (!open) return null;

  const existingClients = clientsQuery.data ?? [];
  const companyList = companiesQuery.data ?? [];
  const companyName =
    activeCompanyQuery.data?.name ||
    companyList.find((c) => c.id === effectiveCompanyId)?.name ||
    "Your Camera Agency";

  const resetForm = () => {
    setProjectName("");
    setClientName("");
    setEmail("");
    setPassword("");
    setTargetMediaCount("");
    setShootDate("");
    setExistingClientId("");
    setCreatedResult(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveCompanyId) {
      toast.error("Please select a Camera Agency / Organization first.");
      return;
    }
    if (!user?.id) {
      toast.error("You must be signed in.");
      return;
    }

    let targetClientId = "";
    let resolvedClientName = "";
    let resolvedEmail = "";
    let resolvedPassword: string | null = null;
    let parsedTargetCount: number | null = null;

    if (clientMode === "existing") {
      if (!projectName.trim()) {
        toast.error("Event / Project name is required");
        return;
      }
      const chosen = existingClients.find((c) => c.id === existingClientId);
      if (!chosen) {
        toast.error("Please select an existing client");
        return;
      }
      if (targetMediaCount.trim()) {
        const n = parseInt(targetMediaCount, 10);
        if (Number.isNaN(n) || n < 1) {
          toast.error("Images / Videos count must be at least 1");
          return;
        }
        parsedTargetCount = n;
      }
      targetClientId = chosen.id;
      resolvedClientName = chosen.display_name || chosen.email || "Client";
      resolvedEmail = chosen.email || "";
    } else {
      const parsed = newClientProjectSchema.safeParse({
        projectName,
        clientName,
        email,
        password,
        targetMediaCount,
        shootDate,
      });
      if (!parsed.success) {
        toast.error(parsed.error.issues[0].message);
        return;
      }
      resolvedClientName = parsed.data.clientName;
      resolvedEmail = parsed.data.email.toLowerCase();
      resolvedPassword = parsed.data.password;
      parsedTargetCount = parsed.data.targetMediaCount;
    }

    setBusy(true);
    try {
      if (clientMode === "new") {
        const { data: rpcUserId, error: rpcError } = await (supabase as any).rpc(
          "admin_create_user",
          {
            _email: resolvedEmail,
            _password: resolvedPassword,
            _display_name: resolvedClientName,
            _role: "client",
            _company_id: effectiveCompanyId,
          }
        );

        if (!rpcError && rpcUserId) {
          targetClientId = rpcUserId as string;
        } else {
          // Fallback to isolated signUp if admin_create_user is unavailable
          const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "";
          const SUPABASE_PUBLISHABLE_KEY =
            import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
          const { createClient } = await import("@supabase/supabase-js");
          const tempClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false,
            },
          });
          const { data: signUpData, error: signUpError } = await tempClient.auth.signUp({
            email: resolvedEmail,
            password: resolvedPassword!,
            options: {
              data: {
                display_name: resolvedClientName,
                role: "client",
                company_id: effectiveCompanyId,
              },
            },
          });
          if (signUpError) throw signUpError;
          if (!signUpData.user) {
            throw new Error(rpcError?.message || "Failed to create client account.");
          }
          targetClientId = signUpData.user.id;
        }

        // Best-effort profile sync if super_admin (admin_create_user already handles profiles server-side)
        if (role === "super_admin") {
          await supabase.from("profiles").upsert({
            id: targetClientId,
            email: resolvedEmail,
            display_name: resolvedClientName,
            role: "client",
            company_id: effectiveCompanyId,
          });
        }
      }

      const { data: projData, error: projError } = await supabase
        .from("projects")
        .insert({
          owner_id: user.id,
          company_id: effectiveCompanyId,
          name: projectName.trim(),
          client_name: resolvedClientName,
          assigned_client_id: targetClientId,
          shoot_date: shootDate || null,
          target_photos_no: parsedTargetCount,
        })
        .select("id")
        .single();

      if (projError) throw projError;

      // Also link in project_clients junction table
      await (supabase as any)
        .from("project_clients")
        .upsert({ project_id: projData.id, client_id: targetClientId });

      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["projects-dashboard"] });
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
      qc.invalidateQueries({ queryKey: ["super-admin"] });
      qc.invalidateQueries({ queryKey: ["modal-company-clients", effectiveCompanyId] });

      toast.success("Project / Event & Client login created!");
      onCreated?.(projData.id);

      setCreatedResult({
        projectId: projData.id,
        projectName: projectName.trim(),
        companyId: effectiveCompanyId,
        companyName,
        clientName: resolvedClientName,
        email: resolvedEmail,
        password: resolvedPassword,
        reviewLink: null,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create event/project");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-background border border-border rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 md:p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent">
              <FolderPlus className="size-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground">Create Event / Project</h3>
              <p className="text-xs text-muted-foreground">
                Set up a client login under <span className="text-foreground font-medium">{companyName}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="size-8 rounded-lg hover:bg-panel flex items-center justify-center text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        {createdResult ? (() => {
          const directLink = clientLoginUrl({
            companyId: createdResult.companyId,
            email: createdResult.email,
            projectId: createdResult.projectId,
          });
          const handleGenerateReviewLink = async () => {
            if (!user?.id) return;
            setCreatingReviewLink(true);
            try {
              const tokenRow = await createShareToken({
                projectId: createdResult.projectId,
                ownerId: user.id,
                canCategorize: true,
                expiresInDays: 30,
              });
              const url = shareUrl(tokenRow.token);
              setCreatedResult((prev) => (prev ? { ...prev, reviewLink: url } : prev));
              toast.success("Instant review link generated!");
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Failed to create review link");
            } finally {
              setCreatingReviewLink(false);
            }
          };

          return (
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-5 space-y-3">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                <CheckCircle2 className="size-5" />
                Event &amp; Client Access Ready
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Share the direct login link below — <strong className="text-foreground">{createdResult.companyName}</strong> and the client&apos;s email are pre-filled automatically.
              </p>

              {/* Direct Login Link */}
              <div className="bg-background/70 border border-border rounded-xl p-3 space-y-1.5">
                <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold block">
                  Direct Client Login Link
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={directLink}
                    onClick={(e) => e.currentTarget.select()}
                    className="flex-1 bg-panel border border-border rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-foreground outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(directLink);
                      toast.success("Direct login link copied!");
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-accent text-accent-foreground text-[11px] font-semibold hover:opacity-90 inline-flex items-center gap-1 shrink-0"
                  >
                    <Link2 className="size-3.5" />
                    Copy Link
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 bg-background/60 border border-border rounded-xl p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Agency</span>
                  <span className="font-semibold text-foreground">{createdResult.companyName}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Event</span>
                  <span className="font-semibold text-foreground">{createdResult.projectName}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Client Email</span>
                  <span className="font-mono text-foreground select-all">{createdResult.email}</span>
                </div>
                {createdResult.password && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Password</span>
                    <span className="font-mono text-foreground select-all">{createdResult.password}</span>
                  </div>
                )}
              </div>

              {/* Optional Instant Review Link (No Password) */}
              {createdResult.reviewLink ? (
                <div className="bg-background/70 border border-emerald-500/30 rounded-xl p-3 space-y-1.5">
                  <span className="text-[10px] uppercase tracking-widest text-emerald-400 font-bold block">
                    Instant Review Link (No Login Required · 30 days)
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={createdResult.reviewLink}
                      onClick={(e) => e.currentTarget.select()}
                      className="flex-1 bg-panel border border-border rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-foreground outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(createdResult.reviewLink!);
                        toast.success("Instant review link copied!");
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-emerald-600/30 bg-emerald-50 text-emerald-700 text-[11px] font-semibold hover:bg-emerald-100 inline-flex items-center gap-1 shrink-0"
                    >
                      <Copy className="size-3.5" />
                      Copy
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={creatingReviewLink}
                  onClick={handleGenerateReviewLink}
                  className="w-full py-2 rounded-xl border border-border bg-background/60 hover:bg-panel text-xs font-semibold text-foreground inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                >
                  {creatingReviewLink ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5 text-gold" />}
                  {creatingReviewLink ? "Generating…" : "Also Generate No-Login Review Link"}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(
                    buildClientInviteMessage({
                      companyName: createdResult.companyName,
                      projectName: createdResult.projectName,
                      loginLink: directLink,
                      email: createdResult.email,
                      password: createdResult.password,
                      reviewLink: createdResult.reviewLink,
                    })
                  );
                  toast.success("Full invite message & link copied!");
                }}
                className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 inline-flex items-center justify-center gap-1.5 transition"
              >
                <Copy className="size-3.5" />
                Copy Full Invite (Link + Credentials)
              </button>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground transition"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  const pid = createdResult.projectId;
                  handleClose();
                  navigate({ to: "/upload", search: { projectId: pid } as any });
                }}
                className="flex-1 py-2.5 rounded-xl bg-accent text-accent-foreground text-sm font-bold hover:opacity-90 transition inline-flex items-center justify-center gap-2"
              >
                <Upload className="size-4" />
                Upload Photos / Videos
              </button>
            </div>
          </div>
          );
        })() : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {role === "super_admin" && companyList.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Camera Agency / Company *
                </label>
                <div className="flex items-center bg-panel border border-border rounded-xl px-3">
                  <Building2 className="size-4 text-muted-foreground mr-2 shrink-0" />
                  <select
                    value={effectiveCompanyId}
                    onChange={(e) => {
                      setSelectedCompanyId(e.target.value);
                      setExistingClientId("");
                    }}
                    className="flex-1 bg-transparent py-2.5 text-sm outline-none"
                  >
                    <option value="">— Select camera agency —</option>
                    {companyList.map((c) => (
                      <option key={c.id} value={c.id} className="bg-background text-foreground">
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Event / Project Name *
              </label>
              <input
                type="text"
                required
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g. Rahul & Priya Wedding"
                className="w-full bg-panel border border-border rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-accent"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Shoot / Event Date
                </label>
                <DatePickerField
                  value={shootDate}
                  onChange={setShootDate}
                  placeholder="Select shoot date"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Images / Videos No. Limit
                </label>
                <div className="flex items-center bg-panel border border-border rounded-xl px-3 focus-within:border-accent">
                  <ImageIcon className="size-4 text-muted-foreground mr-2 shrink-0" />
                  <input
                    type="number"
                    min={1}
                    value={targetMediaCount}
                    onChange={(e) => setTargetMediaCount(e.target.value)}
                    placeholder="e.g. 300 (optional)"
                    className="flex-1 bg-transparent py-2.5 text-sm outline-none"
                  />
                </div>
              </div>
            </div>

            {existingClients.length > 0 && (
              <div className="inline-flex p-1 bg-panel border border-border rounded-lg">
                <button
                  type="button"
                  onClick={() => setClientMode("new")}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                    clientMode === "new"
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  + New Client Account
                </button>
                <button
                  type="button"
                  onClick={() => setClientMode("existing")}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                    clientMode === "existing"
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Existing Client ({existingClients.length})
                </button>
              </div>
            )}

            {clientMode === "existing" ? (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Select Existing Client *
                </label>
                <select
                  value={existingClientId}
                  onChange={(e) => setExistingClientId(e.target.value)}
                  className="w-full bg-panel border border-border rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-accent"
                >
                  <option value="">— Choose a client —</option>
                  {existingClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.display_name || c.email} ({c.email})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Client Name *
                  </label>
                  <div className="flex items-center bg-panel border border-border rounded-xl px-3 focus-within:border-accent">
                    <User className="size-4 text-muted-foreground mr-2 shrink-0" />
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      className="flex-1 bg-transparent py-2.5 text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Client Email *
                  </label>
                  <div className="flex items-center bg-panel border border-border rounded-xl px-3 focus-within:border-accent">
                    <Mail className="size-4 text-muted-foreground mr-2 shrink-0" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="client@example.com"
                      className="flex-1 bg-transparent py-2.5 text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                      Client Password *
                    </label>
                    <button
                      type="button"
                      onClick={() => setPassword(generateRandomPassword())}
                      className="text-[10px] font-bold text-accent hover:underline uppercase tracking-wider"
                    >
                      Generate
                    </button>
                  </div>
                  <div className="flex items-center bg-panel border border-border rounded-xl px-3 focus-within:border-accent">
                    <Lock className="size-4 text-muted-foreground mr-2 shrink-0" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="flex-1 bg-transparent py-2.5 text-sm outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="ml-2 text-muted-foreground hover:text-foreground transition shrink-0"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
              </>
            )}

            <div className="flex gap-3 pt-3 border-t border-border/50">
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-2.5 rounded-xl bg-accent text-accent-foreground text-sm font-bold hover:opacity-90 disabled:opacity-50 transition inline-flex items-center justify-center gap-2"
              >
                {busy && <Loader2 className="size-4 animate-spin" />}
                {busy ? "Creating…" : "Create Event & Login"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
