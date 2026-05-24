// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  Building2, Users, FolderTree, ShieldAlert,
  Plus, Edit3, Trash2, X, Check, MoreVertical,
  Mail, Shield, UserCheck, UserX, RefreshCw, Search, CreditCard
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Organization Admin — TenantHub" },
      { name: "description", content: "Manage your organization, users, and departments." },
    ],
  }),
  component: AdminDashboardWrapper,
});

function AdminDashboardWrapper() {
  return (
    <PermissionGuard
      allowedRoles={["company_admin", "super_admin"]}
      fallback={
        <div className="h-full flex flex-col items-center justify-center text-center px-6">
          <ShieldAlert className="size-12 text-destructive mb-4" />
          <h1 className="text-2xl font-bold text-foreground">Access Denied</h1>
          <p className="text-muted-foreground mt-2 max-w-sm">
            Only Organization Administrators can access this area.
          </p>
        </div>
      }
    >
      <AdminDashboard />
    </PermissionGuard>
  );
}

function AdminDashboard() {
  const { companyId } = useAuth();
  const [activeTab, setActiveTab] = useState<"overview" | "users" | "departments">("overview");

  const orgQuery = useQuery({
    queryKey: ["admin", "org", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("*")
        .eq("id", companyId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const usersQuery = useQuery({
    queryKey: ["admin", "users", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, email, display_name, role, created_at")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const departmentsQuery = useQuery({
    queryKey: ["admin", "departments", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("departments")
        .select("*, manager:profiles!manager_id(id, display_name, email)")
        .eq("company_id", companyId)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const org = orgQuery.data;
  const users = usersQuery.data ?? [];
  const departments = departmentsQuery.data ?? [];

  const usersByRole = users.reduce<Record<string, number>>((acc, u) => {
    acc[u.role] = (acc[u.role] ?? 0) + 1;
    return acc;
  }, {});

  const tabs = [
    { id: "overview", label: "Overview", icon: Building2 },
    { id: "users", label: `Users (${users.length})`, icon: Users },
    { id: "departments", label: `Departments (${departments.length})`, icon: FolderTree },
  ] as const;

  return (
    <div className="h-full overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-8 py-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">{org?.name ?? "Organization"}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {org?.subscription_plan ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  {org.subscription_plan} Plan · Active
                </span>
              ) : "Manage your organization settings and team."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => usersQuery.refetch()}
              className="size-9 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:bg-panel transition-colors"
            >
              <RefreshCw className={`size-4 ${usersQuery.isFetching ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
        {/* Tabs */}
        <div className="flex gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === tab.id
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-panel hover:text-foreground"
              }`}
            >
              <tab.icon className="size-3.5" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-8 py-6">
        {activeTab === "overview" && <OverviewTab org={org} usersByRole={usersByRole} deptCount={departments.length} />}
        {activeTab === "users" && <UsersTab users={users} companyId={companyId} isLoading={usersQuery.isLoading} />}
        {activeTab === "departments" && <DepartmentsTab departments={departments} users={users} companyId={companyId} isLoading={departmentsQuery.isLoading} />}
      </div>
    </div>
  );
}

/* ── Overview Tab ── */
function OverviewTab({ org, usersByRole, deptCount }: { org: any; usersByRole: Record<string, number>; deptCount: number }) {
  const stats = [
    { label: "Administrators", value: (usersByRole["company_admin"] ?? 0), color: "bg-amber-500/10 text-amber-500", icon: Shield },
    { label: "Managers", value: (usersByRole["staff"] ?? 0), color: "bg-blue-500/10 text-blue-400", icon: UserCheck },
    { label: "Employees", value: (usersByRole["employee"] ?? 0) + (usersByRole["client"] ?? 0), color: "bg-emerald-500/10 text-emerald-500", icon: Users },
    { label: "Departments", value: deptCount, color: "bg-purple-500/10 text-purple-400", icon: FolderTree },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-panel border border-border rounded-2xl p-5 hover:border-accent/30 transition-colors">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{s.label}</p>
              <div className={`size-8 rounded-lg flex items-center justify-center ${s.color}`}>
                <s.icon className="size-4" />
              </div>
            </div>
            <p className="text-3xl font-bold text-foreground">{s.value}</p>
          </div>
        ))}
      </div>

      {org && (
        <div className="bg-panel border border-border rounded-2xl p-6">
          <h2 className="text-sm font-bold text-foreground mb-4">Organization Details</h2>
          <div className="grid grid-cols-2 gap-4">
            {[
              { label: "Name", value: org.name },
              { label: "Plan", value: org.subscription_plan || "Free" },
              { label: "Status", value: org.status || "Active" },
              { label: "Owner", value: org.owner_name || "—" },
              { label: "Email", value: org.email || "—" },
              { label: "Phone", value: org.phone || "—" },
            ].map((f) => (
              <div key={f.label} className="space-y-1">
                <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">{f.label}</p>
                <p className="text-sm text-foreground font-medium">{f.value}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 pt-6 border-t border-border">
            <button
              onClick={() => toast.info("Redirecting to Stripe Customer Portal...")}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold bg-accent text-accent-foreground rounded-lg hover:opacity-90 transition-opacity"
            >
              <CreditCard className="size-4" />
              Manage Subscription
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Users Tab ── */
function UsersTab({ users, companyId, isLoading }: { users: any[]; companyId: string | null; isLoading: boolean }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"staff" | "employee">("employee");

  const updateRole = useMutation({
    mutationFn: async ({ userId, newRole }: { userId: string; newRole: string }) => {
      const { error } = await supabase
        .from("profiles")
        .update({ role: newRole })
        .eq("id", userId)
        .eq("company_id", companyId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Role updated");
      qc.invalidateQueries({ queryKey: ["admin", "users", companyId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const roleColors: Record<string, string> = {
    super_admin: "bg-red-500/10 text-red-400 border-red-500/20",
    company_admin: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    staff: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    employee: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    client: "bg-slate-500/10 text-slate-400 border-slate-500/20",
  };

  const roleLabels: Record<string, string> = {
    super_admin: "Super Admin", company_admin: "Admin", staff: "Manager", employee: "Employee", client: "Client",
  };

  const filtered = users.filter((u) =>
    !search ||
    u.display_name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search users…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-panel border border-border rounded-xl pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-accent transition-colors"
          />
        </div>
        <button
          onClick={() => setShowInvite(true)}
          className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-4 py-2 rounded-xl text-xs font-bold hover:opacity-90 transition"
        >
          <Plus className="size-4" /> Invite User
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-16 bg-panel border border-border rounded-xl animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-border rounded-2xl">
          <Users className="size-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No users found.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((u) => (
            <div key={u.id} className="flex items-center justify-between bg-panel border border-border rounded-xl px-4 py-3 hover:border-accent/20 transition-colors">
              <div className="flex items-center gap-3">
                <div className="size-9 rounded-full bg-accent/10 border border-accent/20 flex items-center justify-center text-xs font-bold text-accent">
                  {(u.display_name || u.email || "?").charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">{u.display_name || u.email?.split("@")[0]}</p>
                  <p className="text-xs text-muted-foreground">{u.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={u.role}
                  onChange={(e) => updateRole.mutate({ userId: u.id, newRole: e.target.value })}
                  className={`text-[10px] font-bold uppercase tracking-widest border rounded-md px-2 py-1 bg-transparent focus:outline-none cursor-pointer ${roleColors[u.role] ?? roleColors.client}`}
                >
                  <option value="company_admin">Admin</option>
                  <option value="staff">Manager</option>
                  <option value="employee">Employee</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Invite Modal */}
      {showInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-6">
          <div className="bg-background border border-border rounded-2xl w-full max-w-md p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-foreground">Invite Team Member</h3>
              <button onClick={() => setShowInvite(false)} className="size-8 rounded-lg hover:bg-panel flex items-center justify-center text-muted-foreground">
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Email Address</label>
                <div className="flex items-center bg-panel border border-border rounded-xl px-3 focus-within:border-accent transition">
                  <Mail className="size-4 text-muted-foreground" />
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@company.com"
                    className="flex-1 bg-transparent outline-none px-2 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Role</label>
                <div className="grid grid-cols-2 gap-2">
                  {(["employee", "staff"] as const).map((r) => (
                    <button
                      key={r}
                      onClick={() => setInviteRole(r)}
                      className={`p-3 rounded-xl border text-xs font-bold uppercase tracking-widest transition-all ${
                        inviteRole === r
                          ? "bg-accent text-accent-foreground border-accent"
                          : "border-border text-muted-foreground hover:border-accent/50"
                      }`}
                    >
                      {r === "staff" ? "Manager" : "Employee"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-muted-foreground bg-panel border border-border rounded-xl p-3">
                📧 An invitation email will be sent. They'll be assigned to your organization automatically upon signup.
              </p>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowInvite(false)} className="flex-1 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground border border-border rounded-xl transition">
                  Cancel
                </button>
                <button
                  onClick={() => { toast.success("Invite sent (Supabase email invite TBD)"); setShowInvite(false); }}
                  className="flex-1 py-2.5 text-sm font-bold bg-accent text-accent-foreground rounded-xl hover:opacity-90 transition"
                >
                  Send Invite
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Departments Tab ── */
function DepartmentsTab({ departments, users, companyId, isLoading }: { departments: any[]; users: any[]; companyId: string | null; isLoading: boolean }) {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", manager_id: "" });
  const [editingId, setEditingId] = useState<string | null>(null);

  const managers = users.filter((u) => u.role === "staff" || u.role === "company_admin");

  const saveDept = useMutation({
    mutationFn: async () => {
      if (editingId) {
        const { error } = await supabase.from("departments").update({
          name: form.name,
          manager_id: form.manager_id || null,
        }).eq("id", editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("departments").insert({
          name: form.name,
          manager_id: form.manager_id || null,
          company_id: companyId!,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editingId ? "Department updated" : "Department created");
      qc.invalidateQueries({ queryKey: ["admin", "departments", companyId] });
      setShowForm(false);
      setForm({ name: "", manager_id: "" });
      setEditingId(null);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteDept = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("departments").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Department deleted");
      qc.invalidateQueries({ queryKey: ["admin", "departments", companyId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-foreground">{departments.length} Department{departments.length !== 1 ? "s" : ""}</h2>
        <button
          onClick={() => { setForm({ name: "", manager_id: "" }); setEditingId(null); setShowForm(true); }}
          className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-4 py-2 rounded-xl text-xs font-bold hover:opacity-90 transition"
        >
          <Plus className="size-4" /> New Department
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => <div key={i} className="h-28 bg-panel border border-border rounded-xl animate-pulse" />)}
        </div>
      ) : departments.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-border rounded-2xl">
          <FolderTree className="size-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No departments yet. Create your first one.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {departments.map((d) => (
            <div key={d.id} className="bg-panel border border-border rounded-xl p-5 hover:border-accent/30 transition-colors group">
              <div className="flex items-start justify-between mb-3">
                <div className="size-10 rounded-lg bg-accent/10 flex items-center justify-center">
                  <FolderTree className="size-5 text-accent" />
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => { setForm({ name: d.name, manager_id: d.manager_id ?? "" }); setEditingId(d.id); setShowForm(true); }}
                    className="size-7 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    <Edit3 className="size-3.5" />
                  </button>
                  <button
                    onClick={() => { if (confirm(`Delete "${d.name}"?`)) deleteDept.mutate(d.id); }}
                    className="size-7 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
              <h3 className="text-sm font-bold text-foreground">{d.name}</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Manager: {d.manager?.display_name || d.manager?.email || "Unassigned"}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Department Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-6">
          <div className="bg-background border border-border rounded-2xl w-full max-w-md p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold">{editingId ? "Edit Department" : "New Department"}</h3>
              <button onClick={() => setShowForm(false)} className="size-8 rounded-lg hover:bg-panel flex items-center justify-center text-muted-foreground">
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Department Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Engineering, HR, Sales"
                  className="w-full bg-panel border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent transition-colors"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Manager (optional)</label>
                <select
                  value={form.manager_id}
                  onChange={(e) => setForm({ ...form, manager_id: e.target.value })}
                  className="w-full bg-panel border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent transition-colors"
                >
                  <option value="">— No manager assigned —</option>
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>{m.display_name || m.email}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowForm(false)} className="flex-1 py-2.5 text-sm font-semibold text-muted-foreground border border-border rounded-xl hover:text-foreground transition">
                  Cancel
                </button>
                <button
                  disabled={!form.name.trim() || saveDept.isPending}
                  onClick={() => saveDept.mutate()}
                  className="flex-1 py-2.5 text-sm font-bold bg-accent text-accent-foreground rounded-xl hover:opacity-90 disabled:opacity-50 transition"
                >
                  {saveDept.isPending ? "Saving…" : editingId ? "Save Changes" : "Create"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
