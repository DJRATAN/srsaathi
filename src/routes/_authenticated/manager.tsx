// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  CheckSquare, Clock, CheckCircle2, XCircle,
  Users, BarChart2, ShieldAlert, Filter, 
  ChevronDown, RefreshCw, MessageSquare
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/manager")({
  head: () => ({
    meta: [{ title: "Manager Dashboard — TenantHub" }],
  }),
  component: ManagerWrapper,
});

function ManagerWrapper() {
  return (
    <PermissionGuard
      allowedRoles={["staff", "company_admin", "super_admin"]}
      fallback={
        <div className="h-full flex flex-col items-center justify-center text-center px-6">
          <ShieldAlert className="size-12 text-destructive mb-4" />
          <h1 className="text-2xl font-bold text-foreground">Access Denied</h1>
          <p className="text-muted-foreground mt-2">This section requires Manager or Admin privileges.</p>
        </div>
      }
    >
      <ManagerDashboard />
    </PermissionGuard>
  );
}

const REQUEST_TYPES: Record<string, string> = {
  leave: "Leave Request",
  expense: "Expense Report",
  access: "Access Request",
  other: "General Request",
};

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  pending: { label: "Pending", color: "bg-amber-500/10 text-amber-500 border-amber-500/20", icon: Clock },
  approved: { label: "Approved", color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20", icon: CheckCircle2 },
  rejected: { label: "Rejected", color: "bg-red-500/10 text-red-400 border-red-500/20", icon: XCircle },
};

function ManagerDashboard() {
  const { companyId, user } = useAuth();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [activeTab, setActiveTab] = useState<"approvals" | "team">("approvals");

  const requestsQuery = useQuery({
    queryKey: ["manager", "requests", companyId, statusFilter],
    queryFn: async () => {
      let query = supabase
        .from("requests")
        .select(`
          *,
          user:profiles!user_id(id, display_name, email)
        `)
        .order("created_at", { ascending: false });

      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const teamQuery = useQuery({
    queryKey: ["manager", "team", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, display_name, email, role, created_at")
        .eq("company_id", companyId)
        .in("role", ["employee", "client"])
        .order("display_name");
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const updateRequest = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "approved" | "rejected" }) => {
      const { error } = await supabase
        .from("requests")
        .update({ status, manager_id: user?.id })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, { status }) => {
      toast.success(`Request ${status}`);
      qc.invalidateQueries({ queryKey: ["manager", "requests"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const requests = requestsQuery.data ?? [];
  const team = teamQuery.data ?? [];
  const pendingCount = requests.filter((r) => r.status === "pending").length;

  const tabs = [
    { id: "approvals", label: `Approvals`, badge: pendingCount, icon: CheckSquare },
    { id: "team", label: "Team", icon: Users },
  ] as const;

  return (
    <div className="h-full overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-8 py-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Team Management</h1>
            <p className="text-sm text-muted-foreground">
              {pendingCount > 0 ? (
                <span className="text-amber-500 font-medium">{pendingCount} request{pendingCount !== 1 ? "s" : ""} awaiting your review</span>
              ) : "All caught up — no pending approvals."}
            </p>
          </div>
          <button
            onClick={() => requestsQuery.refetch()}
            className="size-9 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:bg-panel transition-colors"
          >
            <RefreshCw className={`size-4 ${requestsQuery.isFetching ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-3 gap-3 mb-4">
          {Object.entries(STATUS_CONFIG).map(([key, cfg]) => {
            const count = requests.filter((r) => r.status === key).length;
            return (
              <button
                key={key}
                onClick={() => setStatusFilter(statusFilter === key ? "all" : key as any)}
                className={`flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${
                  statusFilter === key ? cfg.color + " border-current" : "bg-panel border-border hover:border-accent/30"
                }`}
              >
                <cfg.icon className="size-4 shrink-0" />
                <div>
                  <p className="text-lg font-bold leading-none">{count}</p>
                  <p className="text-[9px] font-bold uppercase tracking-widest opacity-70 mt-0.5">{cfg.label}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Tabs */}
        <div className="flex gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === tab.id ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-panel hover:text-foreground"
              }`}
            >
              <tab.icon className="size-3.5" />
              {tab.label}
              {"badge" in tab && tab.badge > 0 && (
                <span className="bg-amber-500 text-black text-[9px] font-black px-1.5 py-0.5 rounded-full">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="px-8 py-6">
        {activeTab === "approvals" && (
          <ApprovalsTab
            requests={requests}
            isLoading={requestsQuery.isLoading}
            onApprove={(id) => updateRequest.mutate({ id, status: "approved" })}
            onReject={(id) => updateRequest.mutate({ id, status: "rejected" })}
            isPending={updateRequest.isPending}
          />
        )}
        {activeTab === "team" && <TeamTab team={team} isLoading={teamQuery.isLoading} />}
      </div>
    </div>
  );
}

function ApprovalsTab({
  requests, isLoading, onApprove, onReject, isPending,
}: {
  requests: any[]; isLoading: boolean;
  onApprove: (id: string) => void; onReject: (id: string) => void;
  isPending: boolean;
}) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => <div key={i} className="h-24 bg-panel border border-border rounded-xl animate-pulse" />)}
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <div className="py-20 text-center border border-dashed border-border rounded-2xl">
        <CheckCircle2 className="size-8 text-emerald-500 mx-auto mb-3" />
        <p className="text-sm font-semibold text-foreground">All clear!</p>
        <p className="text-xs text-muted-foreground mt-1">No requests match the current filter.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {requests.map((r) => {
        const status = STATUS_CONFIG[r.status] ?? STATUS_CONFIG.pending;
        const StatusIcon = status.icon;
        return (
          <div key={r.id} className="bg-panel border border-border rounded-xl p-5 hover:border-accent/20 transition-colors">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <div className="size-9 rounded-full bg-accent/10 border border-accent/20 flex items-center justify-center text-xs font-bold text-accent shrink-0 mt-0.5">
                  {(r.user?.display_name || r.user?.email || "?").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-foreground">
                      {r.user?.display_name || r.user?.email?.split("@")[0] || "Unknown User"}
                    </span>
                    <span className="text-xs text-muted-foreground">·</span>
                    <span className="text-xs text-muted-foreground">{REQUEST_TYPES[r.type] ?? r.type}</span>
                  </div>
                  {r.description && (
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{r.description}</p>
                  )}
                  <p className="text-[10px] text-muted-foreground/60 mt-1.5">
                    {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10px] font-bold uppercase tracking-widest ${status.color}`}>
                  <StatusIcon className="size-3" />
                  {status.label}
                </span>
                {r.status === "pending" && (
                  <>
                    <button
                      disabled={isPending}
                      onClick={() => onApprove(r.id)}
                      className="h-8 px-3 rounded-lg bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 text-xs font-bold border border-emerald-500/20 transition disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      disabled={isPending}
                      onClick={() => onReject(r.id)}
                      className="h-8 px-3 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs font-bold border border-red-500/20 transition disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TeamTab({ team, isLoading }: { team: any[]; isLoading: boolean }) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {[1, 2, 3, 4].map((i) => <div key={i} className="h-20 bg-panel border border-border rounded-xl animate-pulse" />)}
      </div>
    );
  }
  if (team.length === 0) {
    return (
      <div className="py-20 text-center border border-dashed border-border rounded-2xl">
        <Users className="size-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">No team members assigned to you yet.</p>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {team.map((member) => (
        <div key={member.id} className="flex items-center gap-3 bg-panel border border-border rounded-xl p-4 hover:border-accent/20 transition-colors">
          <div className="size-10 rounded-full bg-accent/10 border border-accent/20 flex items-center justify-center text-sm font-bold text-accent">
            {(member.display_name || member.email || "?").charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">
              {member.display_name || member.email?.split("@")[0]}
            </p>
            <p className="text-xs text-muted-foreground truncate">{member.email}</p>
          </div>
          <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
            {member.role === "employee" ? "Employee" : "Client"}
          </span>
        </div>
      ))}
    </div>
  );
}
