import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { DatePickerField } from "@/components/ui/date-picker";
import { buildClientInviteMessage, clientLoginUrl, createShareToken, shareUrl } from "@/lib/share";
import { toast } from "sonner";
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";

type CompanySummary = {
  id: string;
  name: string;
  slug: string | null;
  theme_color: string | null;
  profiles?: {
    id: string;
    email: string | null;
    display_name: string | null;
    role: string;
  }[];
};

type UserRow = {
  id: string;
  email: string;
  display_name: string | null;
  role: string;
  company_id: string | null;
  created_at: string;
  project_id: string | null;
  project_name: string;
  project_target_photos_no: number | null;
  project_shoot_date: string | null;
  project_created_at: string | null;
  project_media_count: number;
  isSecondaryLogin: boolean;
};

type ProjectRow = {
  id: string;
  name: string;
  client_name: string | null;
  assigned_client_id: string | null;
  target_photos_no: number | null;
  shoot_date: string | null;
  created_at: string;
  media_count: number;
  extra_login_count: number;
};

type EditUserState = {
  id: string;
  display_name: string;
  email: string;
  role: string;
  company_id: string;
  project_id: string | null;
  project_name: string;
  project_target_photos_no: number | null;
  project_shoot_date: string | null;
  new_password: string;
};

const ROLE_OPTIONS = [
  { value: "client", label: "Client" },
  { value: "company_admin", label: "Admin" },
  { value: "staff", label: "Manager" },
  { value: "employee", label: "Employee" },
  { value: "super_admin", label: "Super Admin" },
] as const;

const ROLE_STYLES: Record<string, string> = {
  super_admin: "bg-red-50 text-red-700 border-red-200",
  company_admin: "bg-amber-50 text-amber-800 border-amber-200",
  staff: "bg-blue-50 text-blue-700 border-blue-200",
  employee: "bg-emerald-50 text-emerald-700 border-emerald-200",
  client: "bg-muted text-brand-primary border-brand-primary/25",
};

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin",
  company_admin: "Admin",
  staff: "Manager",
  employee: "Employee",
  client: "Client",
};

type UserRole = Database["public"]["Enums"]["user_role"];

type UntypedClient = {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  from: (table: string) => {
    select: (cols: string) => { in: (col: string, vals: string[]) => Promise<{ data: unknown[] | null; error: { message: string } | null }> };
    insert: (row: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
    delete: () => { eq: (col: string, val: string) => { eq: (col: string, val: string) => Promise<{ error: { message: string } | null }> } };
  };
};

const rawSupabase = supabase as unknown as UntypedClient;

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err && typeof (err as { message: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return fallback;
}

function generateRandomPassword() {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";
  let pass = "";
  for (let i = 0; i < 12; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}

function formatDate(dateString: string | null) {
  if (!dateString) return "";
  try {
    const d = dateString.includes("T")
      ? new Date(dateString)
      : (() => {
          const [y, m, day] = dateString.split("-").map(Number);
          return new Date(y, m - 1, day);
        })();
    if (isNaN(d.getTime())) return dateString;
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return dateString;
  }
}

async function createAuthUser({
  email,
  password,
  displayName,
  role,
  companyId,
}: {
  email: string;
  password: string;
  displayName: string;
  role: string;
  companyId: string;
}): Promise<string> {
  const { data: rpcId, error: rpcError } = await rawSupabase.rpc("admin_create_user", {
    _email: email.trim(),
    _password: password,
    _display_name: displayName.trim(),
    _role: role,
    _company_id: companyId,
  });

  if (!rpcError && typeof rpcId === "string" && rpcId) {
    return rpcId;
  }

  // Fallback to isolated signUp if admin_create_user is unavailable
  const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "";
  const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
  const { createClient } = await import("@supabase/supabase-js");
  const tempClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data: signUpData, error: signUpError } = await tempClient.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        display_name: displayName.trim(),
        role,
        company_id: companyId,
      },
    },
  });

  if (signUpError) throw signUpError;
  if (!signUpData.user) {
    throw new Error(rpcError?.message || "Failed to create user account.");
  }
  return signUpData.user.id;
}

export function CompanyUsersModal({
  company,
  allCompanies,
  currentUserId,
  onClose,
  onOpenInAdmin,
  onDataChanged,
  inline = false,
}: {
  company: CompanySummary;
  allCompanies: { id: string; name: string }[];
  currentUserId: string;
  onClose: () => void;
  onOpenInAdmin: (companyId: string) => void;
  onDataChanged: () => void;
  inline?: boolean;
}) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<"users" | "projects">("users");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");

  // Sub-modals
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [editingUser, setEditingUser] = useState<EditUserState | null>(null);
  const [managingLoginsFor, setManagingLoginsFor] = useState<UserRow | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserRow | null>(null);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<ProjectRow | null>(null);

  // Create user form
  const [newRole, setNewRole] = useState<string>("client");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [showExtraPassword, setShowExtraPassword] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newTargetPhotos, setNewTargetPhotos] = useState("");
  const [newShootDate, setNewShootDate] = useState("");
  const [createdUserShare, setCreatedUserShare] = useState<{
    name: string;
    email: string;
    password: string;
    role: string;
    projectId: string | null;
    projectName: string | null;
    reviewLink?: string | null;
  } | null>(null);
  const [creatingReviewLink, setCreatingReviewLink] = useState(false);

  // Additional portal login form
  const [extraName, setExtraName] = useState("");
  const [extraEmail, setExtraEmail] = useState("");
  const [extraPassword, setExtraPassword] = useState("");
  const [addingExtra, setAddingExtra] = useState(false);

  const detailsQuery = useQuery({
    queryKey: ["super-admin", "company-details", company.id],
    queryFn: async () => {
      const { data: profilesData, error: profErr } = await supabase
        .from("profiles")
        .select("id, email, display_name, role, company_id, created_at")
        .eq("company_id", company.id)
        .order("created_at", { ascending: false });

      const { data: projectsData, error: projErr } = await supabase
        .from("projects")
        .select("id, name, client_name, assigned_client_id, target_photos_no, shoot_date, created_at")
        .eq("company_id", company.id)
        .order("created_at", { ascending: false });

      const projectList = projErr ? [] : (projectsData ?? []);
      const projectIds = projectList.map((p) => p.id);

      let projectClients: { project_id: string; client_id: string }[] = [];
      const mediaCounts: Record<string, number> = {};

      if (projectIds.length > 0) {
        const [pcRes, mediaRes] = await Promise.all([
          rawSupabase
            .from("project_clients")
            .select("project_id, client_id")
            .in("project_id", projectIds),
          supabase.from("media_assets").select("project_id").in("project_id", projectIds),
        ]);
        projectClients = ((pcRes.data ?? []) as { project_id: string; client_id: string }[]);
        ((mediaRes.data ?? []) as { project_id: string }[]).forEach((m) => {
          mediaCounts[m.project_id] = (mediaCounts[m.project_id] ?? 0) + 1;
        });
      }

      // Merge profiles from direct query, company.profiles fallback, and project-linked clients
      const profileMap = new Map<
        string,
        {
          id: string;
          email: string | null;
          display_name: string | null;
          role: string;
          company_id: string | null;
          created_at: string;
        }
      >();

      (profilesData ?? []).forEach((p) => profileMap.set(p.id, p));

      (company.profiles ?? []).forEach((p) => {
        if (!profileMap.has(p.id)) {
          profileMap.set(p.id, {
            id: p.id,
            email: p.email,
            display_name: p.display_name,
            role: p.role,
            company_id: company.id,
            created_at: "",
          });
        }
      });

      // Also fetch any client profiles linked to this company's projects whose company_id may be null
      const linkedClientIds = Array.from(
        new Set([
          ...projectList.map((p) => p.assigned_client_id).filter((id): id is string => Boolean(id)),
          ...projectClients.map((pc) => pc.client_id),
        ])
      ).filter((id) => !profileMap.has(id));

      if (linkedClientIds.length > 0) {
        const { data: extraProfiles } = await supabase
          .from("profiles")
          .select("id, email, display_name, role, company_id, created_at")
          .in("id", linkedClientIds);
        (extraProfiles ?? []).forEach((p) => profileMap.set(p.id, p));
      }

      const mergedProfiles = Array.from(profileMap.values());

      const enrichedUsers: UserRow[] = mergedProfiles.map((p) => {
        const primaryProject = projectList.find((proj) => proj.assigned_client_id === p.id);
        const secondaryLink = projectClients.find((pc) => pc.client_id === p.id);
        const linkedProject =
          primaryProject ??
          (secondaryLink ? projectList.find((proj) => proj.id === secondaryLink.project_id) : undefined);

        return {
          id: p.id,
          email: p.email ?? "",
          display_name: p.display_name,
          role: p.role,
          company_id: p.company_id,
          created_at: p.created_at,
          project_id: linkedProject?.id ?? null,
          project_name: linkedProject?.name ?? "",
          project_target_photos_no: linkedProject?.target_photos_no ?? null,
          project_shoot_date: linkedProject?.shoot_date ?? null,
          project_created_at: linkedProject?.created_at ?? null,
          project_media_count: linkedProject ? mediaCounts[linkedProject.id] ?? 0 : 0,
          isSecondaryLogin: !primaryProject && !!secondaryLink,
        };
      });

      const enrichedProjects: ProjectRow[] = projectList.map((proj) => ({
        ...proj,
        media_count: mediaCounts[proj.id] ?? 0,
        extra_login_count: projectClients.filter((pc) => pc.project_id === proj.id).length,
      }));

      return {
        users: enrichedUsers,
        projects: enrichedProjects,
        projectClients,
        warning: profErr?.message || projErr?.message || null,
      };
    },
  });

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ["super-admin", "company-details", company.id] });
    onDataChanged();
  };

  /* ── Mutations ── */
  const quickRoleChange = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      const { error } = await supabase
        .from("profiles")
        .update({ role: role as UserRole })
        .eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Role updated");
      refreshAll();
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, "Failed to update role")),
  });

  const createUserMutation = useMutation({
    mutationFn: async () => {
      if (!newName.trim() || !newEmail.trim() || newPassword.length < 6) {
        throw new Error("Name, valid email, and password (min 6 chars) are required.");
      }

      const createdUserId = await createAuthUser({
        email: newEmail,
        password: newPassword,
        displayName: newName,
        role: newRole,
        companyId: company.id,
      });

      // Ensure profile has exact role & company_id
      await supabase
        .from("profiles")
        .update({
          role: newRole as UserRole,
          company_id: company.id,
          display_name: newName.trim(),
        })
        .eq("id", createdUserId);

      // If client & project name provided, create linked project
      let createdProjectId: string | null = null;
      if (newRole === "client" && newProjectName.trim()) {
        const targetNo = newTargetPhotos.trim() ? parseInt(newTargetPhotos, 10) : null;
        const { data: insertedProj, error: projErr } = await supabase
          .from("projects")
          .insert({
            owner_id: currentUserId,
            company_id: company.id,
            name: newProjectName.trim(),
            client_name: newName.trim(),
            assigned_client_id: createdUserId,
            target_photos_no: Number.isNaN(targetNo) ? null : targetNo,
            shoot_date: newShootDate || null,
          })
          .select("id")
          .single();
        if (projErr) throw projErr;
        createdProjectId = insertedProj?.id ?? null;
      }

      return {
        name: newName.trim(),
        email: newEmail.trim().toLowerCase(),
        password: newPassword,
        role: newRole,
        projectId: createdProjectId,
        projectName: newProjectName.trim() || null,
      };
    },
    onSuccess: (created) => {
      toast.success("User created and added to organization");
      setCreatedUserShare({ ...created, reviewLink: null });
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setNewProjectName("");
      setNewTargetPhotos("");
      setNewShootDate("");
      refreshAll();
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, "Failed to create user")),
  });

  const updateUserMutation = useMutation({
    mutationFn: async (vars: EditUserState) => {
      const { error: rpcError } = await rawSupabase.rpc("admin_update_user_credentials", {
        _user_id: vars.id,
        _new_email: vars.email.trim(),
        _new_display_name: vars.display_name.trim(),
        _new_password: vars.new_password.trim() || null,
      });

      if (rpcError) {
        const { error: profErr } = await supabase
          .from("profiles")
          .update({
            display_name: vars.display_name.trim(),
            email: vars.email.trim(),
          })
          .eq("id", vars.id);
        if (profErr) throw profErr;

        if (vars.new_password.trim()) {
          const { error: resetErr } = await rawSupabase.rpc("admin_reset_user_password", {
            _user_id: vars.id,
            _new_password: vars.new_password.trim(),
          });
          if (resetErr) {
            throw new Error("Password update failed: " + resetErr.message);
          }
        }
      }

      const { error: metaErr } = await supabase
        .from("profiles")
        .update({
          role: vars.role as UserRole,
          company_id: vars.company_id || null,
        })
        .eq("id", vars.id);
      if (metaErr) throw metaErr;

      if (vars.role === "client" && vars.project_name.trim()) {
        if (vars.project_id) {
          const { error: projErr } = await supabase
            .from("projects")
            .update({
              name: vars.project_name.trim(),
              client_name: vars.display_name.trim(),
              shoot_date: vars.project_shoot_date || null,
              target_photos_no: vars.project_target_photos_no || null,
            })
            .eq("id", vars.project_id);
          if (projErr) throw projErr;
        } else {
          const { error: insErr } = await supabase.from("projects").insert({
            owner_id: currentUserId,
            company_id: vars.company_id || company.id,
            name: vars.project_name.trim(),
            client_name: vars.display_name.trim(),
            assigned_client_id: vars.id,
            shoot_date: vars.project_shoot_date || null,
            target_photos_no: vars.project_target_photos_no || null,
          });
          if (insErr) throw insErr;
        }
      }
    },
    onSuccess: () => {
      toast.success("User & client details updated");
      setEditingUser(null);
      refreshAll();
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, "Failed to update user")),
  });

  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { error: rpcErr } = await rawSupabase.rpc("admin_delete_user", {
        _user_id: userId,
      });
      if (rpcErr) {
        throw new Error(
          rpcErr.message.includes("admin_delete_user")
            ? "Run the super-admin SQL migration to enable full user deletion."
            : rpcErr.message
        );
      }
    },
    onSuccess: () => {
      toast.success("User permanently deleted");
      setConfirmDeleteUser(null);
      refreshAll();
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, "Failed to delete user")),
  });

  const deleteProjectMutation = useMutation({
    mutationFn: async (projectId: string) => {
      const { error } = await supabase.from("projects").delete().eq("id", projectId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Project deleted");
      setConfirmDeleteProject(null);
      refreshAll();
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, "Failed to delete project")),
  });

  const removeExtraLoginMutation = useMutation({
    mutationFn: async ({ projectId, clientId }: { projectId: string; clientId: string }) => {
      const { error } = await rawSupabase
        .from("project_clients")
        .delete()
        .eq("project_id", projectId)
        .eq("client_id", clientId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Portal login removed from project");
      refreshAll();
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, "Failed to remove login")),
  });

  const handleAddExtraLogin = async () => {
    const projectId = managingLoginsFor?.project_id;
    if (!projectId) return;
    if (!extraName.trim() || !extraEmail.trim() || !extraPassword.trim()) {
      toast.error("Please fill in name, email, and password.");
      return;
    }
    setAddingExtra(true);
    try {
      const newUserId = await createAuthUser({
        email: extraEmail,
        password: extraPassword,
        displayName: extraName,
        role: "client",
        companyId: company.id,
      });

      const { error: linkErr } = await rawSupabase.from("project_clients").insert({
        project_id: projectId,
        client_id: newUserId,
      });
      if (linkErr) throw linkErr;

      toast.success("Additional client login linked to project");
      setExtraName("");
      setExtraEmail("");
      setExtraPassword("");
      refreshAll();
    } catch (e: unknown) {
      toast.error(getErrorMessage(e, "Failed to add portal login"));
    } finally {
      setAddingExtra(false);
    }
  };

  const users = detailsQuery.data?.users ?? [];
  const projects = detailsQuery.data?.projects ?? [];

  const clientCount = users.filter((u) => u.role === "client").length;
  const adminCount = users.filter((u) => u.role === "company_admin").length;
  const teamCount = users.filter((u) => u.role === "staff" || u.role === "employee").length;

  const filteredUsers = users.filter((u) => {
    const matchesRole =
      roleFilter === "all" ||
      (roleFilter === "team" ? u.role === "staff" || u.role === "employee" : u.role === roleFilter);
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.display_name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.project_name?.toLowerCase().includes(q);
    return matchesRole && matchesSearch;
  });

  const filteredProjects = projects.filter((p) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.client_name?.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className={
        inline
          ? "bg-white border border-t-0 border-brand-primary rounded-b-2xl overflow-hidden flex flex-col shadow-xl animate-in fade-in slide-in-from-top-1 duration-200"
          : "fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4 md:p-6"
      }
    >
      <div
        className={
          inline
            ? "w-full flex flex-col max-h-[68vh] overflow-hidden"
            : "bg-white border border-border rounded-3xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl animate-in fade-in zoom-in-95 duration-200"
        }
      >
        {/* Header */}
        <header className="px-6 md:px-8 py-5 border-b border-border flex flex-wrap items-center justify-between gap-4 shrink-0 bg-surface">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className="size-11 rounded-2xl border border-border flex items-center justify-center shrink-0 bg-white"
              style={company.theme_color ? { backgroundColor: `${company.theme_color}18` } : undefined}
            >
              <Building2 className="size-5 text-brand-primary" style={company.theme_color ? { color: company.theme_color } : undefined} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-lg md:text-xl font-bold text-foreground truncate">{company.name}</h3>
                {company.slug && (
                  <span className="text-[10px] font-mono text-muted-foreground bg-white border border-border px-2 py-0.5 rounded">
                    {company.slug}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {users.length} total user{users.length !== 1 ? "s" : ""} · {adminCount} admin{adminCount !== 1 ? "s" : ""} · {clientCount} client{clientCount !== 1 ? "s" : ""} · {projects.length} project{projects.length !== 1 ? "s" : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onOpenInAdmin(company.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-white text-xs font-semibold text-foreground hover:bg-muted transition"
              title="Open this organization in Org Console"
            >
              <ExternalLink className="size-3.5 text-brand-primary" />
              Org Console
            </button>
            <button
              onClick={() => setShowCreateUser(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-brand text-white text-xs font-bold hover:opacity-95 transition shadow-glow-accent"
            >
              <Plus className="size-3.5" />
              Add User / Client
            </button>
            <button
              onClick={() => detailsQuery.refetch()}
              className="p-2 rounded-xl border border-border bg-white text-muted-foreground hover:bg-muted hover:text-foreground transition"
              title="Refresh"
            >
              <RefreshCw className={`size-4 ${detailsQuery.isFetching ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground transition"
              title="Close"
            >
              <X className="size-5" />
            </button>
          </div>
        </header>

        {/* Sub-tabs & Search */}
        <div className="px-6 md:px-8 pt-4 pb-3 border-b border-border bg-white flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setSubTab("users")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                subTab === "users"
                  ? "bg-brand-primary text-white"
                  : "bg-surface text-muted-foreground hover:text-foreground"
              }`}
            >
              <Users className="size-3.5" />
              Users & Clients ({users.length})
            </button>
            <button
              onClick={() => setSubTab("projects")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                subTab === "projects"
                  ? "bg-brand-primary text-white"
                  : "bg-surface text-muted-foreground hover:text-foreground"
              }`}
            >
              <FolderOpen className="size-3.5" />
              Projects ({projects.length})
            </button>

            {subTab === "users" && (
              <div className="flex items-center gap-1 ml-1 pl-3 border-l border-border flex-wrap">
                {[
                  { id: "all", label: `All (${users.length})` },
                  { id: "client", label: `Clients (${clientCount})` },
                  { id: "company_admin", label: `Admins (${adminCount})` },
                  { id: "team", label: `Team (${teamCount})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setRoleFilter(f.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                      roleFilter === f.id
                        ? "bg-muted text-brand-primary border border-brand-primary/30"
                        : "text-muted-foreground hover:text-foreground hover:bg-surface border border-transparent"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={subTab === "users" ? "Search user, email, or event…" : "Search project or client…"}
              className="w-full bg-surface border border-border rounded-xl pl-9 pr-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-brand-secondary"
            />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-2.5 scrollbar-hide bg-surface/50">
          {detailsQuery.data?.warning && (
            <div className="px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-900">
              Partial data notice: {detailsQuery.data.warning} — run the Super Admin SQL migration to unlock full project & media access.
            </div>
          )}
          {detailsQuery.isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-20 bg-white border border-border rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : detailsQuery.isError ? (
            <div className="py-12 text-center border border-red-200 bg-red-50 rounded-2xl text-sm text-red-700">
              {(detailsQuery.error as Error)?.message || "Failed to load company users."}
            </div>
          ) : subTab === "users" ? (
            filteredUsers.length === 0 ? (
              <div className="py-16 text-center border border-dashed border-border bg-white rounded-2xl">
                <Users className="size-8 text-muted-foreground/40 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">No users or clients match this view.</p>
                <button
                  onClick={() => setShowCreateUser(true)}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-brand text-xs font-bold text-white transition"
                >
                  <Plus className="size-3.5" /> Add First User / Client
                </button>
              </div>
            ) : (
              filteredUsers.map((u) => (
                <div
                  key={u.id}
                  className="bg-white border border-border hover:border-brand-secondary/40 rounded-2xl px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition"
                >
                  {/* User info */}
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="size-10 rounded-full bg-muted border border-brand-primary/20 flex items-center justify-center text-sm font-bold text-brand-primary shrink-0">
                      {(u.display_name || u.email || "?").charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-foreground truncate">
                          {u.display_name || u.email?.split("@")[0] || "—"}
                        </p>
                        {u.isSecondaryLogin && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200">
                            Extra Login
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Mail className="size-3 text-muted-foreground" />
                          {u.email}
                        </span>

                        {u.project_name && (
                          <span className="inline-flex items-center gap-1 text-brand-primary font-semibold">
                            <FolderOpen className="size-3 text-brand-secondary" />
                            {u.project_name}
                          </span>
                        )}

                        {u.project_id && (
                          <span className="inline-flex items-center gap-1">
                            <ImageIcon className="size-3 text-muted-foreground" />
                            {u.project_media_count} photos
                          </span>
                        )}

                        {u.project_target_photos_no !== null && (
                          <span className="text-muted-foreground">
                            Limit: <strong className="text-foreground">{u.project_target_photos_no}</strong>
                          </span>
                        )}

                        {u.project_shoot_date && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="size-3 text-muted-foreground" />
                            Shoot: {formatDate(u.project_shoot_date)}
                          </span>
                        )}

                        {(u.project_created_at || u.created_at) && (
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <Clock className="size-3" />
                            {formatDate(u.project_created_at || u.created_at)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <select
                      value={u.role}
                      disabled={u.id === currentUserId || quickRoleChange.isPending}
                      onChange={(e) => quickRoleChange.mutate({ userId: u.id, role: e.target.value })}
                      className={`text-[10px] font-bold uppercase tracking-widest border rounded-lg px-2.5 py-1.5 bg-white focus:outline-none cursor-pointer ${
                        ROLE_STYLES[u.role] ?? ROLE_STYLES.client
                      } ${u.id === currentUserId ? "opacity-50 cursor-not-allowed" : ""}`}
                    >
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value} className="bg-white text-foreground">
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    {u.project_id && (
                      <>
                        <Link
                          to="/workspace/$projectId"
                          params={{ projectId: u.project_id }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-surface text-[11px] font-semibold text-foreground hover:bg-muted transition"
                          title="Open Project Workspace"
                        >
                          <ExternalLink className="size-3 text-brand-primary" />
                          Workspace
                        </Link>
                        <Link
                          to="/export/$projectId"
                          params={{ projectId: u.project_id }}
                          className="p-1.5 rounded-lg border border-border bg-surface text-muted-foreground hover:bg-muted hover:text-foreground transition"
                          title="Export Project"
                        >
                          <Download className="size-3.5" />
                        </Link>
                      </>
                    )}

                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(
                          clientLoginUrl({
                            companyId: company.id,
                            email: u.email,
                            projectId: u.project_id,
                          })
                        );
                        toast.success(`Direct login link copied for ${u.display_name || u.email}`);
                      }}
                      className="p-1.5 rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-brand-primary hover:border-brand-primary/30 transition"
                      title="Copy Direct Login Link"
                    >
                      <Link2 className="size-3.5" />
                    </button>

                    {u.role === "client" && u.project_id && (
                      <button
                        onClick={() => setManagingLoginsFor(u)}
                        className="p-1.5 rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-brand-primary hover:border-brand-primary/30 transition"
                        title="Manage Additional Portal Logins"
                      >
                        <UserPlus className="size-3.5" />
                      </button>
                    )}

                    <button
                      onClick={() =>
                        setEditingUser({
                          id: u.id,
                          display_name: u.display_name || "",
                          email: u.email || "",
                          role: u.role,
                          company_id: u.company_id || company.id,
                          project_id: u.project_id,
                          project_name: u.project_name || "",
                          project_target_photos_no: u.project_target_photos_no,
                          project_shoot_date: u.project_shoot_date,
                          new_password: "",
                        })
                      }
                      className="p-1.5 rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-foreground transition"
                      title="Edit User, Password & Project"
                    >
                      <Edit3 className="size-3.5" />
                    </button>

                    {u.id !== currentUserId && (
                      <button
                        onClick={() => setConfirmDeleteUser(u)}
                        className="p-1.5 rounded-lg border border-border text-muted-foreground hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition"
                        title="Delete User"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )
          ) : filteredProjects.length === 0 ? (
            <div className="py-16 text-center border border-dashed border-border bg-white rounded-2xl">
              <FolderOpen className="size-8 text-muted-foreground/40 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">No projects in this organization.</p>
            </div>
          ) : (
            filteredProjects.map((p) => (
              <div
                key={p.id}
                className="bg-white border border-border hover:border-brand-secondary/40 rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-bold text-foreground truncate">{p.name}</p>
                    {p.client_name && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-surface border border-border text-muted-foreground">
                        Client: {p.client_name}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon className="size-3" />
                      {p.media_count} photos
                    </span>
                    {p.target_photos_no !== null && (
                      <span>
                        Limit: <strong className="text-foreground">{p.target_photos_no}</strong>
                      </span>
                    )}
                    {p.shoot_date && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="size-3" />
                        {formatDate(p.shoot_date)}
                      </span>
                    )}
                    {p.extra_login_count > 0 && (
                      <span className="text-brand-secondary font-medium">+{p.extra_login_count} extra login(s)</span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" />
                      {formatDate(p.created_at)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to="/workspace/$projectId"
                    params={{ projectId: p.id }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-brand text-white text-xs font-bold hover:opacity-95 transition"
                  >
                    <ExternalLink className="size-3" />
                    Open Workspace
                  </Link>
                  <Link
                    to="/export/$projectId"
                    params={{ projectId: p.id }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-surface text-xs font-semibold text-foreground hover:bg-muted transition"
                  >
                    <Download className="size-3" />
                    Export
                  </Link>
                  <button
                    onClick={() => setConfirmDeleteProject(p)}
                    className="p-1.5 rounded-lg border border-border text-muted-foreground hover:bg-red-50 hover:text-red-600 transition"
                    title="Delete Project"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Nested Modal: Add User / Client ── */}
      {showCreateUser && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="bg-white border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-base font-bold text-foreground">Add User / Client to {company.name}</h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {createdUserShare ? "Share the direct login link with the client." : "Create credentials with immediate access."}
                </p>
              </div>
              <button
                onClick={() => {
                  setCreatedUserShare(null);
                  setShowCreateUser(false);
                }}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            {createdUserShare ? (() => {
              const directLink = clientLoginUrl({
                companyId: company.id,
                email: createdUserShare.email,
                projectId: createdUserShare.projectId,
              });
              const handleGenerateReviewLink = async () => {
                if (!createdUserShare.projectId) return;
                setCreatingReviewLink(true);
                try {
                  const tokenRow = await createShareToken({
                    projectId: createdUserShare.projectId,
                    ownerId: currentUserId,
                    canCategorize: true,
                    expiresInDays: 30,
                  });
                  setCreatedUserShare((prev) =>
                    prev ? { ...prev, reviewLink: shareUrl(tokenRow.token) } : prev
                  );
                  toast.success("Instant review link generated!");
                } catch (err) {
                  toast.error(getErrorMessage(err, "Failed to generate review link"));
                } finally {
                  setCreatingReviewLink(false);
                }
              };

              return (
                <div className="space-y-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs">
                      <CheckCircle2 className="size-4" />
                      Profile Ready for {createdUserShare.name}
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground block">
                        Direct Login Link
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          readOnly
                          value={directLink}
                          onClick={(e) => e.currentTarget.select()}
                          className="flex-1 bg-white border border-border rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-foreground outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(directLink);
                            toast.success("Direct login link copied!");
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-brand-primary text-white text-[11px] font-bold hover:bg-primary-hover inline-flex items-center gap-1 shrink-0"
                        >
                          <Link2 className="size-3" /> Copy
                        </button>
                      </div>
                    </div>

                    <div className="bg-white border border-border rounded-lg p-2.5 text-xs space-y-1">
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">Email:</span>
                        <span className="font-mono text-foreground select-all">{createdUserShare.email}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">Password:</span>
                        <span className="font-mono text-foreground select-all">{createdUserShare.password}</span>
                      </div>
                    </div>

                    {createdUserShare.projectId && (
                      createdUserShare.reviewLink ? (
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-700 block">
                            Instant Review Link (No Login)
                          </span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              readOnly
                              value={createdUserShare.reviewLink}
                              onClick={(e) => e.currentTarget.select()}
                              className="flex-1 bg-white border border-emerald-300 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-foreground outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(createdUserShare.reviewLink!);
                                toast.success("Instant review link copied!");
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 text-[11px] font-bold hover:bg-emerald-100 shrink-0"
                            >
                              Copy
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={creatingReviewLink}
                          onClick={handleGenerateReviewLink}
                          className="w-full py-1.5 rounded-lg border border-border bg-white text-[11px] font-semibold text-foreground hover:bg-surface inline-flex items-center justify-center gap-1.5"
                        >
                          <Sparkles className="size-3 text-brand-gold" />
                          {creatingReviewLink ? "Generating…" : "Also Generate No-Login Review Link"}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          buildClientInviteMessage({
                            companyName: company.name,
                            projectName: createdUserShare.projectName,
                            loginLink: directLink,
                            email: createdUserShare.email,
                            password: createdUserShare.password,
                            reviewLink: createdUserShare.reviewLink,
                          })
                        );
                        toast.success("Full invite & credentials copied!");
                      }}
                      className="w-full py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 inline-flex items-center justify-center gap-1.5"
                    >
                      <Copy className="size-3.5" />
                      Copy Full Invite (Link + Credentials)
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCreatedUserShare(null)}
                      className="flex-1 py-2.5 rounded-xl border border-border text-xs font-bold text-foreground hover:bg-surface"
                    >
                      Add Another
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatedUserShare(null);
                        setShowCreateUser(false);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-gradient-brand text-white text-xs font-bold"
                    >
                      Done
                    </button>
                  </div>
                </div>
              );
            })() : (
              <>
            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Role</label>
                <div className="grid grid-cols-3 gap-1.5 mt-1">
                  {ROLE_OPTIONS.map((r) => (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => setNewRole(r.value)}
                      className={`py-2 px-2 rounded-lg border text-[11px] font-bold transition ${
                        newRole === r.value
                          ? "bg-brand-primary text-white border-brand-primary"
                          : "bg-surface text-muted-foreground border-border hover:text-foreground"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Full Name *</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Client or member name"
                  className="mt-1 w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-brand-secondary"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Email *</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="user@company.com"
                  className="mt-1 w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-brand-secondary"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Password *</label>
                  <button
                    type="button"
                    onClick={() => setNewPassword(generateRandomPassword())}
                    className="text-[10px] font-bold text-brand-secondary hover:underline uppercase"
                  >
                    Generate random
                  </button>
                </div>
                <div className="mt-1 flex items-center bg-surface border border-border rounded-xl px-3 focus-within:border-brand-secondary">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="flex-1 bg-transparent py-2 text-sm text-foreground outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? "Hide password" : "Show password"}
                    className="ml-2 text-muted-foreground hover:text-foreground transition shrink-0"
                  >
                    {showNewPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {newRole === "client" && (
                <div className="pt-2 border-t border-border space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-brand-primary">
                    Optional Linked Event / Project
                  </p>
                  <input
                    type="text"
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    placeholder="Event name (e.g. Wedding Reception)"
                    className="w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-brand-secondary"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={newTargetPhotos}
                      onChange={(e) => setNewTargetPhotos(e.target.value)}
                      placeholder="Photo limit (e.g. 50)"
                      className="w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-brand-secondary"
                    />
                    <DatePickerField
                      variant="default"
                      value={newShootDate}
                      onChange={setNewShootDate}
                      placeholder="Shoot date"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setCreatedUserShare(null);
                  setShowCreateUser(false);
                }}
                className="flex-1 py-2.5 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={createUserMutation.isPending || !newName.trim() || !newEmail.trim() || newPassword.length < 6}
                onClick={() => createUserMutation.mutate()}
                className="flex-1 py-2.5 rounded-xl bg-gradient-brand text-white text-xs font-bold hover:opacity-95 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {createUserMutation.isPending ? <Sparkles className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                {createUserMutation.isPending ? "Creating…" : "Create User"}
              </button>
            </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Nested Modal: Edit User / Client ── */}
      {editingUser && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="bg-white border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-base font-bold text-foreground">Edit User & Credentials</h4>
                <p className="text-xs text-muted-foreground mt-0.5">Super Admin full control over profile, role & project.</p>
              </div>
              <button onClick={() => setEditingUser(null)} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground">
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Role</label>
                <select
                  value={editingUser.role}
                  disabled={editingUser.id === currentUserId}
                  onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value })}
                  className="mt-1 w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-brand-secondary"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Organization</label>
                <select
                  value={editingUser.company_id}
                  onChange={(e) => setEditingUser({ ...editingUser, company_id: e.target.value })}
                  className="mt-1 w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-brand-secondary"
                >
                  <option value="">— Platform Level (No Company) —</option>
                  {allCompanies.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Display Name *</label>
                <input
                  type="text"
                  value={editingUser.display_name}
                  onChange={(e) => setEditingUser({ ...editingUser, display_name: e.target.value })}
                  className="mt-1 w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-brand-secondary"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Email *</label>
                <input
                  type="email"
                  value={editingUser.email}
                  onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                  className="mt-1 w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-brand-secondary"
                />
              </div>

              {editingUser.role === "client" && (
                <div className="pt-2 border-t border-border space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-brand-primary">
                    Client Event / Project Details
                  </p>
                  <input
                    type="text"
                    value={editingUser.project_name}
                    onChange={(e) => setEditingUser({ ...editingUser, project_name: e.target.value })}
                    placeholder="Event / Project Name"
                    className="w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-brand-secondary"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={editingUser.project_target_photos_no ?? ""}
                      onChange={(e) =>
                        setEditingUser({
                          ...editingUser,
                          project_target_photos_no: e.target.value === "" ? null : parseInt(e.target.value, 10),
                        })
                      }
                      placeholder="Photo Limit"
                      className="w-full bg-surface border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-brand-secondary"
                    />
                    <DatePickerField
                      variant="default"
                      value={editingUser.project_shoot_date ?? ""}
                      onChange={(val) =>
                        setEditingUser({ ...editingUser, project_shoot_date: val || null })
                      }
                      placeholder="Shoot date"
                    />
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-border">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    New Password (optional)
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditingUser({ ...editingUser, new_password: generateRandomPassword() })}
                    className="text-[10px] font-bold text-brand-secondary hover:underline uppercase"
                  >
                    Generate random
                  </button>
                </div>
                <div className="mt-1 flex items-center bg-surface border border-border rounded-xl px-3">
                  <Lock className="size-3.5 text-muted-foreground mr-2 shrink-0" />
                  <input
                    type={showEditPassword ? "text" : "password"}
                    value={editingUser.new_password}
                    onChange={(e) => setEditingUser({ ...editingUser, new_password: e.target.value })}
                    placeholder="Leave blank to keep existing"
                    className="w-full bg-transparent py-2 text-sm text-foreground outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((v) => !v)}
                    aria-label={showEditPassword ? "Hide password" : "Show password"}
                    className="ml-2 text-muted-foreground hover:text-foreground transition shrink-0"
                  >
                    {showEditPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="flex-1 py-2.5 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updateUserMutation.isPending || !editingUser.display_name.trim() || !editingUser.email.trim()}
                onClick={() => updateUserMutation.mutate(editingUser)}
                className="flex-1 py-2.5 rounded-xl bg-gradient-brand text-white text-xs font-bold hover:opacity-95 disabled:opacity-50"
              >
                {updateUserMutation.isPending ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Nested Modal: Manage Portal Logins ── */}
      {managingLoginsFor && managingLoginsFor.project_id && (() => {
        const extraLogins = users.filter(
          (u) => u.project_id === managingLoginsFor.project_id && u.id !== managingLoginsFor.id
        );
        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
            <div className="bg-white border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-base font-bold text-foreground">Manage Portal Logins</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Event: <span className="text-foreground font-semibold">{managingLoginsFor.project_name}</span>
                  </p>
                </div>
                <button
                  onClick={() => setManagingLoginsFor(null)}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="bg-surface border border-border rounded-xl p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Primary Login</p>
                  <p className="text-xs font-semibold text-foreground mt-1 truncate">{managingLoginsFor.display_name}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{managingLoginsFor.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      clientLoginUrl({
                        companyId: company.id,
                        email: managingLoginsFor.email,
                        projectId: managingLoginsFor.project_id,
                      })
                    );
                    toast.success("Primary direct login link copied!");
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-border bg-white text-[11px] font-semibold text-foreground hover:bg-muted inline-flex items-center gap-1 shrink-0"
                  title="Copy Direct Login Link"
                >
                  <Link2 className="size-3.5 text-brand-primary" /> Copy Link
                </button>
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  Additional Logins ({extraLogins.length})
                </p>
                {extraLogins.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No additional logins linked yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {extraLogins.map((l) => (
                      <div
                        key={l.id}
                        className="flex items-center justify-between bg-surface border border-border rounded-xl px-3 py-2 gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">{l.display_name}</p>
                          <p className="text-[11px] text-muted-foreground truncate">{l.email}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(
                                clientLoginUrl({
                                  companyId: company.id,
                                  email: l.email,
                                  projectId: managingLoginsFor.project_id,
                                })
                              );
                              toast.success(`Direct login link copied for ${l.display_name || l.email}`);
                            }}
                            className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-brand-primary transition"
                            title="Copy Direct Login Link"
                          >
                            <Link2 className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              removeExtraLoginMutation.mutate({
                                projectId: managingLoginsFor.project_id!,
                                clientId: l.id,
                              })
                            }
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                            title="Remove from project"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-surface border border-border rounded-xl p-3.5 space-y-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Add New Portal Login</p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={extraName}
                    onChange={(e) => setExtraName(e.target.value)}
                    placeholder="Name"
                    className="bg-white border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground"
                  />
                  <input
                    type="email"
                    value={extraEmail}
                    onChange={(e) => setExtraEmail(e.target.value)}
                    placeholder="Email"
                    className="bg-white border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground"
                  />
                </div>
                <div className="flex gap-2">
                  <div className="flex-1 flex items-center bg-white border border-border rounded-lg px-2.5">
                    <input
                      type={showExtraPassword ? "text" : "password"}
                      value={extraPassword}
                      onChange={(e) => setExtraPassword(e.target.value)}
                      placeholder="Password"
                      className="flex-1 bg-transparent py-1.5 text-xs text-foreground outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowExtraPassword((v) => !v)}
                      aria-label={showExtraPassword ? "Hide password" : "Show password"}
                      className="ml-1.5 text-muted-foreground hover:text-foreground transition shrink-0"
                    >
                      {showExtraPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExtraPassword(generateRandomPassword())}
                    className="px-2.5 rounded-lg border border-border bg-white text-[10px] font-bold text-foreground hover:bg-muted"
                  >
                    Gen
                  </button>
                </div>
                <button
                  type="button"
                  disabled={addingExtra || !extraName.trim() || !extraEmail.trim() || !extraPassword.trim()}
                  onClick={handleAddExtraLogin}
                  className="w-full py-2 rounded-lg bg-gradient-brand text-white text-xs font-bold hover:opacity-95 disabled:opacity-50"
                >
                  {addingExtra ? "Adding…" : "Add Portal Login"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Nested Modal: Confirm Delete User ── */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="bg-white border border-red-200 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4">
            <h4 className="text-base font-bold text-foreground">Delete User Account</h4>
            <p className="text-xs text-muted-foreground">
              Permanently delete <strong className="text-foreground">{confirmDeleteUser.display_name || confirmDeleteUser.email}</strong> ({ROLE_LABELS[confirmDeleteUser.role] ?? confirmDeleteUser.role})?
              This cannot be undone.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmDeleteUser(null)}
                className="flex-1 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground"
              >
                Cancel
              </button>
              <button
                disabled={deleteUserMutation.isPending}
                onClick={() => deleteUserMutation.mutate(confirmDeleteUser.id)}
                className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50"
              >
                {deleteUserMutation.isPending ? "Deleting…" : "Delete User"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Nested Modal: Confirm Delete Project ── */}
      {confirmDeleteProject && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="bg-white border border-red-200 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4">
            <h4 className="text-base font-bold text-foreground">Delete Project</h4>
            <p className="text-xs text-muted-foreground">
              Permanently delete project <strong className="text-foreground">{confirmDeleteProject.name}</strong> and its media records?
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmDeleteProject(null)}
                className="flex-1 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground"
              >
                Cancel
              </button>
              <button
                disabled={deleteProjectMutation.isPending}
                onClick={() => deleteProjectMutation.mutate(confirmDeleteProject.id)}
                className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50"
              >
                {deleteProjectMutation.isPending ? "Deleting…" : "Delete Project"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
