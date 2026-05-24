// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import {
  FolderTree, Plus, Edit3, Trash2, X, Users, ShieldAlert
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/departments")({
  head: () => ({
    meta: [{ title: "Departments — TenantHub" }],
  }),
  component: DepartmentsPageWrapper,
});

function DepartmentsPageWrapper() {
  return (
    <PermissionGuard allowedRoles={["company_admin", "super_admin"]} fallback={
      <div className="h-full flex items-center justify-center">
        <ShieldAlert className="size-8 text-destructive mr-3" />
        <p className="text-muted-foreground">Access denied.</p>
      </div>
    }>
      <DepartmentsPage />
    </PermissionGuard>
  );
}

function DepartmentsPage() {
  const { companyId } = useAuth();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", manager_id: "" });
  const [editingId, setEditingId] = useState<string | null>(null);

  const departmentsQuery = useQuery({
    queryKey: ["admin", "departments", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("departments")
        .select("*, manager:profiles!manager_id(id, display_name, email)")
        .eq("company_id", companyId!)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const managersQuery = useQuery({
    queryKey: ["admin", "managers", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, display_name, email, role")
        .eq("company_id", companyId!)
        .in("role", ["staff", "company_admin"])
        .order("display_name");
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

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
          company_id: companyId,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editingId ? "Department updated" : "Department created");
      qc.invalidateQueries({ queryKey: ["admin", "departments", companyId] });
      setShowForm(false); setForm({ name: "", manager_id: "" }); setEditingId(null);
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

  const departments = departmentsQuery.data ?? [];
  const managers = managersQuery.data ?? [];

  return (
    <div className="h-full overflow-y-auto">
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-8 py-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Departments</h1>
            <p className="text-sm text-muted-foreground">{departments.length} department{departments.length !== 1 ? "s" : ""} in your organization</p>
          </div>
          <button
            onClick={() => { setForm({ name: "", manager_id: "" }); setEditingId(null); setShowForm(true); }}
            className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-4 py-2 rounded-xl text-xs font-bold hover:opacity-90 transition"
          >
            <Plus className="size-4" /> New Department
          </button>
        </div>
      </div>

      <div className="px-8 py-6">
        {departmentsQuery.isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1,2,3].map(i => <div key={i} className="h-32 bg-panel border border-border rounded-2xl animate-pulse" />)}
          </div>
        ) : departments.length === 0 ? (
          <div className="py-20 text-center border border-dashed border-border rounded-2xl">
            <FolderTree className="size-10 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-sm font-semibold text-foreground">No departments yet</h3>
            <p className="text-xs text-muted-foreground mt-1 mb-5">Create your first department to organize your team.</p>
            <button
              onClick={() => { setForm({ name: "", manager_id: "" }); setEditingId(null); setShowForm(true); }}
              className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-5 py-2 rounded-xl text-sm font-bold hover:opacity-90 transition"
            >
              <Plus className="size-4" /> Create Department
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {departments.map((d: any) => (
              <div key={d.id} className="bg-panel border border-border rounded-2xl p-6 hover:border-accent/30 transition-colors group relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-accent/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="flex items-start justify-between mb-4">
                  <div className="size-11 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center">
                    <FolderTree className="size-5 text-accent" />
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => { setForm({ name: d.name, manager_id: d.manager_id ?? "" }); setEditingId(d.id); setShowForm(true); }}
                      className="size-8 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-panel-elevated transition-colors"
                    >
                      <Edit3 className="size-3.5" />
                    </button>
                    <button
                      onClick={() => { if (confirm(`Delete "${d.name}"? This cannot be undone.`)) deleteDept.mutate(d.id); }}
                      className="size-8 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
                <h3 className="text-sm font-bold text-foreground mb-1">{d.name}</h3>
                <div className="flex items-center gap-2">
                  <Users className="size-3.5 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    {d.manager ? (
                      <span>Led by <span className="text-foreground font-medium">{d.manager.display_name || d.manager.email}</span></span>
                    ) : (
                      "No manager assigned"
                    )}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Department Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-6">
          <div className="bg-background border border-border rounded-2xl w-full max-w-md p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-bold text-foreground">{editingId ? "Edit Department" : "New Department"}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{editingId ? "Update department details." : "Add a new team structure to your organization."}</p>
              </div>
              <button onClick={() => setShowForm(false)} className="size-8 rounded-lg hover:bg-panel flex items-center justify-center text-muted-foreground"><X className="size-4" /></button>
            </div>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Department Name *</label>
                <input
                  type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Engineering, Sales, HR"
                  className="w-full bg-panel border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent transition-colors"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Assign Manager <span className="normal-case font-normal">(optional)</span></label>
                <select
                  value={form.manager_id} onChange={(e) => setForm({ ...form, manager_id: e.target.value })}
                  className="w-full bg-panel border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-accent transition-colors"
                >
                  <option value="">— No manager —</option>
                  {managers.map((m: any) => (
                    <option key={m.id} value={m.id}>{m.display_name || m.email} ({m.role === "staff" ? "Manager" : "Admin"})</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowForm(false)} className="flex-1 py-2.5 text-sm font-semibold text-muted-foreground border border-border rounded-xl hover:text-foreground transition">Cancel</button>
                <button
                  disabled={!form.name.trim() || saveDept.isPending}
                  onClick={() => saveDept.mutate()}
                  className="flex-1 py-2.5 text-sm font-bold bg-accent text-accent-foreground rounded-xl hover:opacity-90 disabled:opacity-50 transition"
                >
                  {saveDept.isPending ? "Saving…" : editingId ? "Save Changes" : "Create Department"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
