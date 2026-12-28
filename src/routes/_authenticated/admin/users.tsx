// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { CreateProjectEventModal } from "@/components/projects/CreateProjectEventModal";
import { DatePickerField } from "@/components/ui/date-picker";
import { buildClientInviteMessage, clientLoginUrl } from "@/lib/share";
import {
  Users, Plus, Edit3, Trash2, X, Mail, Shield, Search, RefreshCw, ShieldAlert, UserCheck, Calendar, Lock, Image, Clock, UserPlus, Eye, EyeOff, Link2, Copy
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({
    meta: [{ title: "User Management — SRsaathi" }],
  }),
  component: UsersPageWrapper,
});

function UsersPageWrapper() {
  return (
    <PermissionGuard allowedRoles={["company_admin", "super_admin"]} fallback={
      <div className="h-full flex items-center justify-center">
        <ShieldAlert className="size-8 text-destructive mr-3" />
        <p className="text-muted-foreground">Access denied.</p>
      </div>
    }>
      <UsersPage />
    </PermissionGuard>
  );
}

const ROLE_COLORS: Record<string, string> = {
  super_admin:   "bg-red-500/10 text-red-400 border-red-500/20",
  company_admin: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  client:        "bg-slate-500/10 text-slate-400 border-slate-500/20",
};

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin", company_admin: "Admin", client: "Client",
};

const generateRandomPassword = () => {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";
  let pass = "";
  for (let i = 0; i < 12; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
};

function UsersPage() {
  const { companyId, user } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"company_admin" | "client">("client");

  const [editingUser, setEditingUser] = useState<{
    id: string;
    display_name: string;
    email: string;
    role: string;
    project_id: string | null;
    project_name: string;
    project_target_photos_no: number | null;
    project_shoot_date: string | null;
    new_password?: string;
  } | null>(null);

  const [managingProjectClients, setManagingProjectClients] = useState<{
    id: string;
    display_name: string;
    email: string;
    project_id: string;
    project_name: string;
  } | null>(null);

  const [newClientName, setNewClientName] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");
  const [newClientPassword, setNewClientPassword] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [showNewClientPassword, setShowNewClientPassword] = useState(false);
  const [addingLogin, setAddingLogin] = useState(false);
  const [lastAddedLogin, setLastAddedLogin] = useState<{
    name: string;
    email: string;
    password: string;
    projectId: string;
    projectName: string;
  } | null>(null);

  const handleCloseEditModal = () => {
    setEditingUser(null);
  };

  const handleCloseManageModal = () => {
    setManagingProjectClients(null);
    setNewClientName("");
    setNewClientEmail("");
    setNewClientPassword("");
    setLastAddedLogin(null);
  };

  const removeClientLogin = useMutation({
    mutationFn: async ({ projectId, clientId }: { projectId: string; clientId: string }) => {
      const { error: unlinkError } = await supabase
        .from("project_clients")
        .delete()
        .eq("project_id", projectId)
        .eq("client_id", clientId);
      if (unlinkError) throw unlinkError;
    },
    onSuccess: () => {
      toast.success("Additional client login removed");
      qc.invalidateQueries({ queryKey: ["admin", "users", companyId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const handleAddAdditionalLogin = async () => {
    const projId = managingProjectClients?.project_id;
    if (!projId) return;
    if (!newClientName.trim() || !newClientEmail.trim() || !newClientPassword.trim()) {
      toast.error("Please fill in all details for the additional login");
      return;
    }
    setAddingLogin(true);
    try {
      const normalizedEmail = newClientEmail.trim().toLowerCase();
      let newUserId = "";

      const { data: rpcUserId, error: rpcError } = await (supabase as any).rpc(
        "admin_create_user",
        {
          _email: normalizedEmail,
          _password: newClientPassword,
          _display_name: newClientName.trim(),
          _role: "client",
          _company_id: companyId,
        }
      );

      if (!rpcError && rpcUserId) {
        newUserId = rpcUserId as string;
      } else {
        const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "";
        const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
        const { createClient } = await import("@supabase/supabase-js");
        const tempClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
        });

        const { data: signUpData, error: signUpError } = await tempClient.auth.signUp({
          email: normalizedEmail,
          password: newClientPassword,
          options: {
            data: {
              display_name: newClientName.trim(),
              role: "client",
              company_id: companyId,
            },
          },
        });

        if (signUpError) throw signUpError;
        if (!signUpData.user) throw new Error(rpcError?.message || "Failed to create client user");
        newUserId = signUpData.user.id;
      }

      // Link to project
      const { error: linkError } = await supabase
        .from("project_clients")
        .insert({
          project_id: projId,
          client_id: newUserId,
        });
      if (linkError) throw linkError;

      toast.success("Additional client login added successfully!");
      qc.invalidateQueries({ queryKey: ["admin", "users", companyId] });
      setLastAddedLogin({
        name: newClientName.trim(),
        email: normalizedEmail,
        password: newClientPassword,
        projectId: projId,
        projectName: managingProjectClients?.project_name || "",
      });
      setNewClientName("");
      setNewClientEmail("");
      setNewClientPassword("");
    } catch (err: any) {
      toast.error(err.message || "Failed to add login");
    } finally {
      setAddingLogin(false);
    }
  };

  const usersQuery = useQuery({
    queryKey: ["admin", "users", companyId],
    queryFn: async () => {
      const { data: profiles, error: pError } = await supabase
        .from("profiles")
        .select("id, email, display_name, role, created_at")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false });
      if (pError) throw pError;

      const { data: projects, error: projError } = await supabase
        .from("projects")
        .select("id, name, client_name, assigned_client_id, target_photos_no, shoot_date, created_at")
        .eq("company_id", companyId!);
      
      if (projError) {
        console.error("Error fetching projects for users:", projError);
      }

      const { data: projectClients, error: pcError } = await supabase
        .from("project_clients")
        .select("project_id, client_id");
      if (pcError) {
        console.error("Error fetching project_clients:", pcError);
      }

      // Fetch media asset counts grouped by project
      const projectIds = (projects ?? []).map((p) => p.id);
      let mediaCounts: Record<string, number> = {};
      if (projectIds.length > 0) {
        const { data: media, error: mErr } = await supabase
          .from("media_assets")
          .select("project_id")
          .in("project_id", projectIds);
        
        if (mErr) {
          console.error("Error fetching media assets counts:", mErr);
        } else {
          media?.forEach((m: any) => {
            mediaCounts[m.project_id] = (mediaCounts[m.project_id] ?? 0) + 1;
          });
        }
      }

      return profiles.map((p) => {
        const primaryProject = projects?.find((proj) => proj.assigned_client_id === p.id);
        const linkedProjectId = primaryProject?.id || projectClients?.find((pc) => pc.client_id === p.id)?.project_id || null;
        const project = projects?.find((proj) => proj.id === linkedProjectId);
        const projId = project?.id || null;
        return {
          ...p,
          project_id: projId,
          project_name: project?.name || "",
          project_target_photos_no: project?.target_photos_no || null,
          project_shoot_date: project?.shoot_date || null,
          project_created_at: project?.created_at || null,
          project_media_count: projId ? (mediaCounts[projId] ?? 0) : 0,
        };
      });
    },
    enabled: !!companyId,
  });

  const updateRole = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      const { error } = await supabase.from("profiles").update({ role }).eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Role updated");
      qc.invalidateQueries({ queryKey: ["admin", "users", companyId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const updateUserMutation = useMutation({
    mutationFn: async (vars: {
      id: string;
      display_name: string;
      email: string;
      role: string;
      project_id: string | null;
      project_name: string;
      project_target_photos_no: number | null;
      project_shoot_date: string | null;
      new_password?: string;
    }) => {
      // 1. Update Auth and Profile credentials via secure RPC
      const { error: rpcError } = await supabase.rpc("admin_update_user_credentials", {
        _user_id: vars.id,
        _new_email: vars.email,
        _new_display_name: vars.display_name,
        _new_password: vars.new_password || null,
      });

      if (rpcError) {
        console.error("RPC admin_update_user_credentials failed, falling back to standard profile update", rpcError);
        const { error: profError } = await supabase
          .from("profiles")
          .update({
            display_name: vars.display_name,
            email: vars.email,
          })
          .eq("id", vars.id);
        if (profError) throw profError;
        if (vars.new_password) {
          throw new Error("Password cannot be updated. Please ensure the admin_update_user_credentials database function has been executed.");
        }
      }

      // 2. Update role
      const { error: roleError } = await supabase
        .from("profiles")
        .update({ role: vars.role })
        .eq("id", vars.id);
      if (roleError) throw roleError;

      // 3. Update or Insert associated project if role is client
      if (vars.role === "client") {
        if (vars.project_id) {
          const { error: projError } = await supabase
            .from("projects")
            .update({
              name: vars.project_name,
              client_name: vars.display_name,
              shoot_date: vars.project_shoot_date || null,
              target_photos_no: vars.project_target_photos_no || null,
            })
            .eq("id", vars.project_id);
          if (projError) throw projError;
        } else {
          const { error: insertError } = await supabase
            .from("projects")
            .insert({
              owner_id: user!.id,
              company_id: companyId,
              name: vars.project_name || "Event Project",
              client_name: vars.display_name,
              assigned_client_id: vars.id,
              shoot_date: vars.project_shoot_date || null,
              target_photos_no: vars.project_target_photos_no || null,
            });
          if (insertError) throw insertError;
        }
      }
    },
    onSuccess: () => {
      toast.success("User updated successfully");
      qc.invalidateQueries({ queryKey: ["admin", "users", companyId] });
      setEditingUser(null);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const inviteUser = useMutation({
    mutationFn: async ({ email, role }: { email: string; role: string }) => {
      // Simulate an API call / Edge function invocation
      return new Promise((resolve) => setTimeout(resolve, 1500));
    },
    onSuccess: () => {
      toast.success("Invite sent successfully!");
      setShowInvite(false);
      setInviteEmail("");
    },
    onError: () => {
      toast.error("Failed to send invite. Please try again.");
    },
  });

  const users = usersQuery.data ?? [];
  
  const formatShootDate = (dateString: string | null) => {
    if (!dateString) return "";
    try {
      const parts = dateString.split("-");
      if (parts.length === 3) {
        const date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        return date.toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
      }
      return dateString;
    } catch {
      return dateString;
    }
  };

  const formatCreatedDate = (dateString: string | null) => {
    if (!dateString) return "";
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return "";
      return date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return "";
    }
  };

  const filtered = users.filter(u =>
    !search ||
    u.display_name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase())
  );

  const byRole = users.reduce<Record<string, number>>((a, u) => ({ ...a, [u.role]: (a[u.role] ?? 0) + 1 }), {});

  return (
    <div className="space-y-6">
      {/* Role Summary & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex gap-2 flex-wrap">
          {Object.entries(ROLE_LABELS).filter(([k]) => byRole[k]).map(([k, label]) => (
            <div key={k} className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-bold ${ROLE_COLORS[k]}`}>
              <UserCheck className="size-3" />
              {byRole[k]} {label}{byRole[k] !== 1 ? "s" : ""}
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <input
              type="text" placeholder="Search by name or email…" value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-panel border border-border rounded-xl pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-accent transition-colors"
            />
          </div>
          <button
            onClick={() => setShowInvite(true)}
            className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-4 py-2 rounded-xl text-xs font-bold hover:opacity-90 transition shrink-0"
          >
            <Plus className="size-4" /> New Client / Event
          </button>
        </div>
      </div>

      <div>
        {usersQuery.isLoading ? (
          <div className="space-y-3">
            {[1,2,3,4,5].map(i => <div key={i} className="h-16 bg-panel border border-border rounded-xl animate-pulse" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-20 text-center border border-dashed border-border rounded-2xl">
            <Users className="size-8 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No users found.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((u) => (
              <div key={u.id} className="flex items-center justify-between bg-panel border border-border rounded-xl px-4 py-3.5 hover:border-accent/20 transition-colors group">
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-full bg-gradient-to-br from-accent/30 to-accent/10 border border-accent/20 flex items-center justify-center text-sm font-bold text-accent text-center shrink-0">
                    {(u.display_name || u.email || "?").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{u.display_name || u.email?.split("@")[0] || "—"}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Mail className="size-3.5" />
                        {u.email}
                      </span>
                      {u.role === "client" && (
                        <>
                          {u.project_name && (
                            <>
                              <span className="text-muted-foreground/30 text-[10px]">•</span>
                              <span className="flex items-center gap-1 text-accent font-medium">
                                <span className="font-bold text-[9px] uppercase tracking-wider bg-accent/10 px-1 py-0.5 rounded text-accent mr-0.5">Project</span>
                                {u.project_name}
                              </span>
                            </>
                          )}
                          <>
                            <span className="text-muted-foreground/30 text-[10px]">•</span>
                            <span className="flex items-center gap-1">
                              <Image className="size-3.5 text-muted-foreground" />
                              <span>{u.project_media_count ?? 0} photos</span>
                            </span>
                          </>
                          {u.project_target_photos_no !== null && (
                            <>
                              <span className="text-muted-foreground/30 text-[10px]">•</span>
                              <span className="flex items-center gap-1">
                                <span className="font-bold text-[9px] uppercase tracking-wider bg-panel-elevated px-1 py-0.5 rounded text-muted-foreground mr-0.5">Limit</span>
                                {u.project_target_photos_no} photos
                              </span>
                            </>
                          )}
                          {u.project_shoot_date && (
                            <>
                              <span className="text-muted-foreground/30 text-[10px]">•</span>
                              <span className="flex items-center gap-1">
                                <Calendar className="size-3.5" />
                                <span>Shoot: {formatShootDate(u.project_shoot_date)}</span>
                              </span>
                            </>
                          )}
                        </>
                      )}
                      {(u.project_created_at || u.created_at) && (
                        <>
                          <span className="text-muted-foreground/30 text-[10px]">•</span>
                          <span className="flex items-center gap-1" title="Creation Date">
                            <Clock className="size-3.5" />
                            <span>Created: {formatCreatedDate(u.project_created_at || u.created_at)}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <select
                    value={u.role}
                    disabled={u.id === user?.id}
                    onChange={(e) => updateRole.mutate({ userId: u.id, role: e.target.value })}
                    className={`text-[10px] font-bold uppercase tracking-widest border rounded-lg px-2.5 py-1.5 bg-transparent cursor-pointer focus:outline-none transition-colors ${ROLE_COLORS[u.role] ?? ROLE_COLORS.client} ${u.id === user?.id ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    <option value="company_admin">Admin</option>
                    <option value="client">Client</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const link = clientLoginUrl({
                        companyId,
                        email: u.email,
                        projectId: u.project_id,
                      });
                      navigator.clipboard.writeText(link);
                      toast.success(`Direct login link copied for ${u.display_name || u.email}`);
                    }}
                    className="p-1.5 text-muted-foreground hover:text-accent hover:bg-accent/10 rounded-lg transition-colors border border-transparent hover:border-accent/20 shrink-0"
                    title="Copy Direct Login Link"
                  >
                    <Link2 className="size-4" />
                  </button>
                  {u.role === "client" && u.project_id && (
                    <button
                      onClick={() => setManagingProjectClients({
                        id: u.id,
                        display_name: u.display_name || "",
                        email: u.email || "",
                        project_id: u.project_id,
                        project_name: u.project_name,
                      })}
                      className="p-1.5 text-muted-foreground hover:text-accent hover:bg-accent/10 rounded-lg transition-colors border border-transparent hover:border-accent/20 shrink-0"
                      title="Add/Manage Project Logins"
                    >
                      <UserPlus className="size-4" />
                    </button>
                  )}
                  <button
                    onClick={() => setEditingUser({
                      id: u.id,
                      display_name: u.display_name || "",
                      email: u.email || "",
                      role: u.role,
                      project_id: u.project_id || null,
                      project_name: u.project_name || "",
                      project_target_photos_no: u.project_target_photos_no || null,
                      project_shoot_date: u.project_shoot_date || null,
                      new_password: "",
                    })}
                    className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-panel-elevated rounded-lg transition-colors border border-transparent hover:border-border shrink-0"
                    title="Edit User Info"
                  >
                    <Edit3 className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Client & Event Modal */}
      <CreateProjectEventModal
        open={showInvite}
        onClose={() => setShowInvite(false)}
        initialCompanyId={companyId}
      />

      {/* Edit User Modal */}
      {editingUser && (() => {
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-6">
            <div className="bg-background border border-border rounded-2xl w-full max-w-md p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-lg font-bold text-foreground">Edit User Details</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Update credentials and associated metadata.</p>
                </div>
                <button onClick={handleCloseEditModal} className="size-8 rounded-lg hover:bg-panel flex items-center justify-center text-muted-foreground">
                  <X className="size-4" />
                </button>
              </div>
              
              <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Assign Role</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["company_admin", "client"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        disabled={editingUser.id === user?.id}
                        onClick={() => setEditingUser({ ...editingUser, role: r })}
                        className={`p-3 rounded-xl border text-xs font-bold uppercase tracking-widest transition-all ${editingUser.role === r ? "bg-accent/10 border-accent text-accent" : "border-border text-muted-foreground hover:border-accent/30"} ${editingUser.id === user?.id ? "opacity-50 cursor-not-allowed" : ""}`}
                      >
                        {r === "company_admin" ? "Admin" : "Client"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Client name*</label>
                  <input
                    type="text"
                    value={editingUser.display_name}
                    onChange={(e) => setEditingUser({ ...editingUser, display_name: e.target.value })}
                    placeholder="Client display name"
                    className="w-full bg-panel border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-accent transition"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Client Email*</label>
                  <div className="flex items-center bg-panel border border-border rounded-xl px-3 focus-within:border-accent transition">
                    <Mail className="size-4 text-muted-foreground shrink-0" />
                    <input
                      type="email"
                      value={editingUser.email}
                      onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                      placeholder="client@example.com"
                      className="flex-1 bg-transparent outline-none px-2 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {editingUser.role === "client" && (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Event Name (Project name)*</label>
                      <input
                        type="text"
                        value={editingUser.project_name}
                        onChange={(e) => setEditingUser({ ...editingUser, project_name: e.target.value })}
                        placeholder="e.g. Wedding Reception"
                        className="w-full bg-panel border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-accent transition"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Target Selection Limit (Photos count)</label>
                      <input
                        type="number"
                        value={editingUser.project_target_photos_no || ""}
                        onChange={(e) => {
                          const val = e.target.value === "" ? null : parseInt(e.target.value, 10);
                          setEditingUser({ ...editingUser, project_target_photos_no: val });
                        }}
                        placeholder="e.g. 50"
                        className="w-full bg-panel border border-border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-accent transition"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Shoot date</label>
                      <DatePickerField
                        value={editingUser.project_shoot_date || ""}
                        onChange={(val) => setEditingUser({ ...editingUser, project_shoot_date: val || null })}
                        placeholder="Select shoot date"
                      />
                    </div>
                  </>
                )}

                <div className="space-y-1.5 border-t border-border/50 pt-4">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Reset password or new password</label>
                    <button
                      type="button"
                      onClick={() => setEditingUser({ ...editingUser, new_password: generateRandomPassword() })}
                      className="text-[10px] font-bold text-accent hover:underline uppercase tracking-wider shrink-0"
                    >
                      Generate random
                    </button>
                  </div>
                  <div className="flex items-center bg-panel border border-border rounded-xl px-3 focus-within:border-accent transition">
                    <Lock className="size-4 text-muted-foreground shrink-0" />
                    <input
                      type={showEditPassword ? "text" : "password"}
                      value={editingUser.new_password || ""}
                      onChange={(e) => setEditingUser({ ...editingUser, new_password: e.target.value })}
                      placeholder="Enter new password"
                      className="flex-1 bg-transparent outline-none px-2 py-2.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPassword((v) => !v)}
                      aria-label={showEditPassword ? "Hide password" : "Show password"}
                      className="text-muted-foreground hover:text-foreground transition shrink-0 ml-1"
                    >
                      {showEditPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-4 border-t border-border/50">
                <button
                  type="button"
                  onClick={handleCloseEditModal}
                  className="flex-1 py-2.5 text-sm font-semibold text-muted-foreground border border-border rounded-xl hover:text-foreground transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => updateUserMutation.mutate(editingUser)}
                  disabled={
                    !editingUser.display_name ||
                    !editingUser.email ||
                    (editingUser.role === "client" && !editingUser.project_name) ||
                    updateUserMutation.isPending
                  }
                  className="flex-1 py-2.5 text-sm font-bold bg-accent text-accent-foreground rounded-xl hover:opacity-90 disabled:opacity-50 transition flex items-center justify-center gap-2"
                >
                  {updateUserMutation.isPending ? <RefreshCw className="size-4 animate-spin" /> : null}
                  {updateUserMutation.isPending ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Manage Project Clients Modal */}
      {managingProjectClients && (() => {
        const additionalLogins = users.filter(
          (u) => u.project_id === managingProjectClients.project_id && u.id !== managingProjectClients.id
        );

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-6">
            <div className="bg-background border border-border rounded-2xl w-full max-w-md p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-lg font-bold text-foreground">Manage Portal Logins</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Assign multiple email credentials to Event: <span className="text-foreground font-semibold">{managingProjectClients.project_name}</span></p>
                </div>
                <button onClick={handleCloseManageModal} className="size-8 rounded-lg hover:bg-panel flex items-center justify-center text-muted-foreground">
                  <X className="size-4" />
                </button>
              </div>

              <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
                {/* Primary Client info */}
                <div className="bg-panel border border-border rounded-xl p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Primary Client Login</p>
                    <p className="text-xs font-semibold text-foreground mt-1 truncate">{managingProjectClients.display_name}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{managingProjectClients.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        clientLoginUrl({
                          companyId,
                          email: managingProjectClients.email,
                          projectId: managingProjectClients.project_id,
                        })
                      );
                      toast.success("Primary direct login link copied!");
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-border text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:bg-panel-elevated inline-flex items-center gap-1 shrink-0"
                    title="Copy Direct Login Link"
                  >
                    <Link2 className="size-3.5" /> Copy Link
                  </button>
                </div>

                {/* Additional Logins List */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-foreground mb-2">Secondary/Additional Logins</h4>
                  {additionalLogins.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic py-2">No additional logins added yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                      {additionalLogins.map((login) => (
                        <div key={login.id} className="flex items-center justify-between bg-panel border border-border/80 rounded-xl px-3 py-2 text-xs gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground truncate">{login.display_name}</p>
                            <p className="text-[10px] text-muted-foreground truncate">{login.email}</p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(
                                  clientLoginUrl({
                                    companyId,
                                    email: login.email,
                                    projectId: managingProjectClients.project_id,
                                  })
                                );
                                toast.success(`Direct login link copied for ${login.display_name || login.email}`);
                              }}
                              className="p-1 text-muted-foreground hover:text-accent hover:bg-accent/10 rounded transition-colors"
                              title="Copy Direct Login Link"
                            >
                              <Link2 className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeClientLogin.mutate({ projectId: managingProjectClients.project_id, clientId: login.id })}
                              disabled={removeClientLogin.isPending}
                              className="p-1 text-destructive hover:bg-destructive/10 rounded transition-colors"
                              title="Remove Access"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {lastAddedLogin && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-2 text-xs">
                    <p className="font-bold text-emerald-800">
                      Login Ready for {lastAddedLogin.name}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            clientLoginUrl({
                              companyId,
                              email: lastAddedLogin.email,
                              projectId: lastAddedLogin.projectId,
                            })
                          );
                          toast.success("Direct login link copied!");
                        }}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <Link2 className="size-3.5" /> Copy Direct Link
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const loginLink = clientLoginUrl({
                            companyId,
                            email: lastAddedLogin.email,
                            projectId: lastAddedLogin.projectId,
                          });
                          navigator.clipboard.writeText(
                            buildClientInviteMessage({
                              projectName: lastAddedLogin.projectName,
                              loginLink,
                              email: lastAddedLogin.email,
                              password: lastAddedLogin.password,
                            })
                          );
                          toast.success("Direct link & credentials copied!");
                        }}
                        className="flex-1 py-1.5 rounded-lg border border-emerald-600/30 bg-white text-emerald-800 hover:bg-emerald-100 font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <Copy className="size-3.5" /> Copy Credentials
                      </button>
                    </div>
                  </div>
                )}

                {/* Add New Login Form */}
                <div className="bg-panel-elevated/30 border border-border/40 rounded-xl p-4 space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Add New Login</p>
                  
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newClientName}
                      onChange={(e) => setNewClientName(e.target.value)}
                      placeholder="Name"
                      className="bg-panel border border-border/80 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-accent"
                    />
                    <input
                      type="email"
                      value={newClientEmail}
                      onChange={(e) => setNewClientEmail(e.target.value)}
                      placeholder="Email"
                      className="bg-panel border border-border/80 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-accent"
                    />
                  </div>
                  
                  <div className="flex gap-2">
                    <div className="flex-1 flex items-center bg-panel border border-border/80 rounded-lg px-2.5 focus-within:border-accent">
                      <Lock className="size-3.5 text-muted-foreground mr-1 shrink-0" />
                      <input
                        type={showNewClientPassword ? "text" : "password"}
                        value={newClientPassword}
                        onChange={(e) => setNewClientPassword(e.target.value)}
                        placeholder="Password"
                        className="w-full bg-transparent py-1.5 text-xs outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewClientPassword((v) => !v)}
                        aria-label={showNewClientPassword ? "Hide password" : "Show password"}
                        className="text-muted-foreground hover:text-foreground transition shrink-0 ml-1"
                      >
                        {showNewClientPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNewClientPassword(generateRandomPassword())}
                      className="px-2.5 text-[10px] border border-border rounded-lg text-muted-foreground hover:text-foreground font-semibold uppercase tracking-wider text-center"
                    >
                      Gen
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddAdditionalLogin}
                    disabled={!newClientName || !newClientEmail || !newClientPassword || addingLogin}
                    className="w-full py-2 bg-accent text-accent-foreground text-xs font-bold rounded-lg hover:opacity-90 disabled:opacity-50 transition flex items-center justify-center gap-1.5"
                  >
                    {addingLogin ? <RefreshCw className="size-3 animate-spin" /> : <Plus className="size-3" />}
                    {addingLogin ? "Adding Login..." : "Add Additional Login"}
                  </button>
                </div>

                <div className="pt-2 border-t border-border/50">
                  <button
                    type="button"
                    onClick={handleCloseManageModal}
                    className="w-full py-2.5 text-sm font-semibold text-muted-foreground border border-border rounded-xl hover:text-foreground transition"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
