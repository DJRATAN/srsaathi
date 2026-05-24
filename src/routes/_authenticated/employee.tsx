// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  Clock, CheckCircle2, XCircle, FileText,
  Plus, X, Calendar, Send, Bell, Home
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { formatDistanceToNow, format } from "date-fns";

export const Route = createFileRoute("/_authenticated/employee")({
  head: () => ({
    meta: [{ title: "My Dashboard — TenantHub" }],
  }),
  component: EmployeeDashboard,
});

const REQUEST_TYPES = [
  { value: "leave", label: "Leave Request", description: "Annual, sick, or personal leave" },
  { value: "expense", label: "Expense Report", description: "Reimbursement for work expenses" },
  { value: "access", label: "Access Request", description: "Tool or resource access" },
  { value: "other", label: "Other", description: "General or custom request" },
];

const STATUS_CONFIG = {
  pending:  { label: "Pending",  color: "bg-amber-500/10 text-amber-500 border-amber-500/20",   icon: Clock },
  approved: { label: "Approved", color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20", icon: CheckCircle2 },
  rejected: { label: "Rejected", color: "bg-red-500/10 text-red-400 border-red-500/20",     icon: XCircle },
} as const;

function EmployeeDashboard() {
  const { companyId, user } = useAuth();
  const qc = useQueryClient();
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [form, setForm] = useState({ type: "leave", description: "" });
  const [activeTab, setActiveTab] = useState<"overview" | "requests" | "announcements">("overview");

  // My requests
  const myRequestsQuery = useQuery({
    queryKey: ["employee", "my-requests", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("requests")
        .select("*, manager:profiles!manager_id(display_name, email)")
        .eq("user_id", user?.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  // Announcements
  const announcementsQuery = useQuery({
    queryKey: ["employee", "announcements", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_announcements")
        .select("*, author:profiles!author_id(display_name)")
        .eq("company_id", companyId!)
        .order("is_pinned", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const announcements = announcementsQuery.data ?? [];

  const submitRequest = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("requests").insert({
        user_id: user?.id,
        company_id: companyId,
        type: form.type,
        description: form.description,
        status: "pending",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Request submitted! Your manager will review it soon.");
      qc.invalidateQueries({ queryKey: ["employee", "my-requests"] });
      setShowRequestForm(false);
      setForm({ type: "leave", description: "" });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const requests = myRequestsQuery.data ?? [];
  const pending = requests.filter((r) => r.status === "pending").length;
  const approved = requests.filter((r) => r.status === "approved").length;

  const tabs = [
    { id: "overview", label: "Overview", icon: Home },
    { id: "requests", label: `My Requests (${requests.length})`, icon: FileText },
    { id: "announcements", label: `Announcements`, icon: Bell },
  ] as const;

  return (
    <div className="h-full overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-8 py-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Welcome back, {user?.user_metadata?.display_name || user?.email?.split("@")[0] || "there"}!
            </h1>
            <p className="text-sm text-muted-foreground">
              {pending > 0
                ? <span className="text-amber-500">{pending} request{pending !== 1 ? "s" : ""} pending review</span>
                : "Here's your workspace overview."}
            </p>
          </div>
          <button
            onClick={() => setShowRequestForm(true)}
            className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-4 py-2 rounded-xl text-sm font-bold shadow-glow-accent hover:opacity-90 transition"
          >
            <Send className="size-4" /> New Request
          </button>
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
            </button>
          ))}
        </div>
      </div>

      <div className="px-8 py-6">
        {activeTab === "overview" && (
          <OverviewTab requests={requests} announcements={announcements} />
        )}
        {activeTab === "requests" && (
          <RequestsTab requests={requests} isLoading={myRequestsQuery.isLoading} />
        )}
        {activeTab === "announcements" && (
          <AnnouncementsTab announcements={announcements} isLoading={announcementsQuery.isLoading} />
        )}
      </div>

      {/* New Request Modal */}
      {showRequestForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-6">
          <div className="bg-background border border-border rounded-2xl w-full max-w-lg p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-bold text-foreground">Submit a Request</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Your manager will be notified for review.</p>
              </div>
              <button onClick={() => setShowRequestForm(false)} className="size-8 rounded-lg hover:bg-panel flex items-center justify-center text-muted-foreground">
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-5">
              {/* Request Type */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Request Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {REQUEST_TYPES.map((t) => (
                    <button
                      key={t.value}
                      onClick={() => setForm({ ...form, type: t.value })}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        form.type === t.value
                          ? "bg-accent/10 border-accent text-accent"
                          : "border-border text-muted-foreground hover:border-accent/40"
                      }`}
                    >
                      <p className="text-xs font-bold">{t.label}</p>
                      <p className="text-[9px] opacity-70 mt-0.5">{t.description}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Description */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Details & Reason <span className="normal-case font-normal">(optional)</span>
                </label>
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Provide any additional details about your request…"
                  className="w-full bg-panel border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-accent transition-colors resize-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowRequestForm(false)}
                  className="flex-1 py-2.5 text-sm font-semibold text-muted-foreground border border-border rounded-xl hover:text-foreground transition"
                >
                  Cancel
                </button>
                <button
                  disabled={submitRequest.isPending}
                  onClick={() => submitRequest.mutate()}
                  className="flex-1 py-2.5 text-sm font-bold bg-accent text-accent-foreground rounded-xl hover:opacity-90 disabled:opacity-50 transition flex items-center justify-center gap-2"
                >
                  <Send className="size-4" />
                  {submitRequest.isPending ? "Submitting…" : "Submit Request"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function OverviewTab({ requests, announcements }: { requests: any[]; announcements: any[] }) {
  const pending = requests.filter((r) => r.status === "pending");
  const recent = requests.slice(0, 3);

  const stats = [
    { label: "Total Requests",  value: requests.length,  color: "bg-accent/10 text-accent",            icon: FileText },
    { label: "Pending Review",  value: pending.length,   color: "bg-amber-500/10 text-amber-500",      icon: Clock },
    { label: "Approved",        value: requests.filter((r) => r.status === "approved").length, color: "bg-emerald-500/10 text-emerald-500", icon: CheckCircle2 },
  ];

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-panel border border-border rounded-xl p-5">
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent requests */}
        <div className="bg-panel border border-border rounded-xl p-6">
          <h2 className="text-sm font-bold text-foreground mb-4">Recent Requests</h2>
          {recent.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-border rounded-xl">
              <FileText className="size-6 text-muted-foreground mx-auto mb-2" />
              <p className="text-xs text-muted-foreground">No requests yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recent.map((r) => {
                const s = STATUS_CONFIG[r.status as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.pending;
                return (
                  <div key={r.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                    <div>
                      <p className="text-xs font-semibold text-foreground capitalize">{r.type} Request</p>
                      <p className="text-[10px] text-muted-foreground">{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</p>
                    </div>
                    <span className={`text-[9px] font-bold uppercase tracking-widest px-2 py-1 rounded-lg border ${s.color}`}>
                      {s.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Latest announcements */}
        <div className="bg-panel border border-border rounded-xl p-6">
          <h2 className="text-sm font-bold text-foreground mb-4">Latest Announcements</h2>
          <div className="space-y-3">
            {announcements.slice(0, 3).map((a) => (
              <div key={a.id} className="p-3 bg-background border border-border rounded-xl">
                <div className="flex items-center gap-2 mb-1">
                  <Bell className="size-3 text-accent" />
                  <p className="text-xs font-bold text-foreground">{a.title}</p>
                </div>
                <p className="text-[10px] text-muted-foreground line-clamp-2">{a.content}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function RequestsTab({ requests, isLoading }: { requests: any[]; isLoading: boolean }) {
  if (isLoading) {
    return <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-20 bg-panel border border-border rounded-xl animate-pulse" />)}</div>;
  }
  if (requests.length === 0) {
    return (
      <div className="py-20 text-center border border-dashed border-border rounded-2xl">
        <FileText className="size-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-sm font-semibold text-foreground">No requests yet</p>
        <p className="text-xs text-muted-foreground mt-1">Submit a request using the button above.</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {requests.map((r) => {
        const s = STATUS_CONFIG[r.status as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.pending;
        const StatusIcon = s.icon;
        return (
          <div key={r.id} className="bg-panel border border-border rounded-xl p-5 hover:border-accent/20 transition-colors">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground capitalize">{r.type} Request</span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[9px] font-bold uppercase tracking-widest ${s.color}`}>
                    <StatusIcon className="size-2.5" /> {s.label}
                  </span>
                </div>
                {r.description && <p className="text-xs text-muted-foreground mt-1">{r.description}</p>}
                <p className="text-[10px] text-muted-foreground/60 mt-2">
                  Submitted {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                  {r.manager && ` · Reviewed by ${r.manager.display_name || r.manager.email}`}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AnnouncementsTab({ announcements, isLoading }: { announcements: any[]; isLoading?: boolean }) {
  if (isLoading) {
    return <div className="space-y-4">{[1, 2].map((i) => <div key={i} className="h-24 bg-panel border border-border rounded-xl animate-pulse" />)}</div>;
  }
  if (announcements.length === 0) {
    return (
      <div className="py-20 text-center border border-dashed border-border rounded-2xl">
        <Bell className="size-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-sm font-semibold text-foreground">No announcements yet</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {announcements.map((a) => (
        <div key={a.id} className="bg-panel border border-border rounded-xl p-6 hover:border-accent/20 transition-colors">
          <div className="flex items-start gap-4">
            <div className="size-10 rounded-lg bg-accent/10 flex items-center justify-center shrink-0">
              <Bell className="size-5 text-accent" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-foreground">
                  {a.is_pinned && <span className="text-accent mr-2">📌</span>}
                  {a.title}
                </h3>
                <span className="text-[10px] text-muted-foreground">{formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}</span>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">{a.content}</p>
              {a.author?.display_name && (
                <p className="text-[10px] text-muted-foreground mt-3 pt-3 border-t border-border">
                  Posted by {a.author.display_name}
                </p>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
