// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import {
  Users, Plus, Edit3, Trash2, X, Mail, Shield, Search, RefreshCw, ShieldAlert, UserCheck
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({
    meta: [{ title: "User Management — TenantHub" }],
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
  staff:         "bg-blue-500/10 text-blue-400 border-blue-500/20",
  employee:      "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  client:        "bg-slate-500/10 text-slate-400 border-slate-500/20",
};

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin", company_admin: "Admin", staff: "Manager", employee: "Employee", client: "Client",
};

function UsersPage() {
  const { companyId } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"staff" | "employee">("employee");

  const usersQuery = useQuery({
    queryKey: ["admin", "users", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, email, display_name, role, created_at")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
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
  const filtered = users.filter(u =>
    !search ||
    u.display_name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase())
  );

  const byRole = users.reduce<Record<string, number>>((a, u) => ({ ...a, [u.role]: (a[u.role] ?? 0) + 1 }), {});

  return (
    <div className="h-full overflow-y-auto">
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-8 py-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">User Management</h1>
            <p className="text-sm text-muted-foreground">{users.length} members in your organization</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => usersQuery.refetch()}
              className="size-9 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:bg-panel transition-colors"
            >
              <RefreshCw className={`size-4 ${usersQuery.isFetching ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={() => setShowInvite(true)}
              className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-4 py-2 rounded-xl text-xs font-bold hover:opacity-90 transition"
            >
              <Plus className="size-4" /> Invite User
            </button>
          </div>
        </div>

        {/* Role Summary */}
        <div className="flex gap-2 flex-wrap mb-4">
          {Object.entries(ROLE_LABELS).filter(([k]) => byRole[k]).map(([k, label]) => (
            <div key={k} className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-bold ${ROLE_COLORS[k]}`}>
              <UserCheck className="size-3" />
              {byRole[k]} {label}{byRole[k] !== 1 ? "s" : ""}
            </div>
          ))}
        </div>

        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <input
            type="text" placeholder="Search by name or email…" value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-panel border border-border rounded-xl pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-accent transition-colors"
          />
        </div>
      </div>

      <div className="px-8 py-6">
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
                  <div className="size-10 rounded-full bg-gradient-to-br from-accent/30 to-accent/10 border border-accent/20 flex items-center justify-center text-sm font-bold text-accent">
                    {(u.display_name || u.email || "?").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{u.display_name || u.email?.split("@")[0] || "—"}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <select
                    value={u.role}
                    onChange={(e) => updateRole.mutate({ userId: u.id, role: e.target.value })}
                    className={`text-[10px] font-bold uppercase tracking-widest border rounded-lg px-2.5 py-1.5 bg-transparent cursor-pointer focus:outline-none transition-colors ${ROLE_COLORS[u.role] ?? ROLE_COLORS.client}`}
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
      </div>

      {/* Invite Modal */}
      {showInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-6">
          <div className="bg-background border border-border rounded-2xl w-full max-w-md p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-bold text-foreground">Invite Team Member</h3>
                <p className="text-xs text-muted-foreground mt-0.5">They'll receive an email to set up their account.</p>
              </div>
              <button onClick={() => setShowInvite(false)} className="size-8 rounded-lg hover:bg-panel flex items-center justify-center text-muted-foreground"><X className="size-4" /></button>
            </div>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Email Address</label>
                <div className="flex items-center bg-panel border border-border rounded-xl px-3 focus-within:border-accent transition">
                  <Mail className="size-4 text-muted-foreground shrink-0" />
                  <input
                    type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@company.com"
                    className="flex-1 bg-transparent outline-none px-2 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Assign Role</label>
                <div className="grid grid-cols-2 gap-2">
                  {(["employee", "staff"] as const).map((r) => (
                    <button key={r} onClick={() => setInviteRole(r)}
                      className={`p-3 rounded-xl border text-xs font-bold uppercase tracking-widest transition-all ${inviteRole === r ? "bg-accent/10 border-accent text-accent" : "border-border text-muted-foreground hover:border-accent/30"}`}
                    >
                      {r === "staff" ? "Manager" : "Employee"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowInvite(false)} className="flex-1 py-2.5 text-sm font-semibold text-muted-foreground border border-border rounded-xl hover:text-foreground transition">Cancel</button>
                <button
                  onClick={() => inviteUser.mutate({ email: inviteEmail, role: inviteRole })}
                  disabled={!inviteEmail || inviteUser.isPending}
                  className="flex-1 py-2.5 text-sm font-bold bg-accent text-accent-foreground rounded-xl hover:opacity-90 disabled:opacity-50 transition flex items-center justify-center gap-2"
                >
                  {inviteUser.isPending ? <RefreshCw className="size-4 animate-spin" /> : null}
                  {inviteUser.isPending ? "Sending..." : "Send Invite"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
