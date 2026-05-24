// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  Clock,
  CheckCircle2,
  XCircle,
  FileText,
  Plus,
  X,
  Send,
  Plane,
  Receipt,
  KeyRound,
  MoreHorizontal,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/employee/requests")({
  head: () => ({
    meta: [{ title: "My Requests — TenantHub" }],
  }),
  component: EmployeeRequestsPage,
});

// ─── Constants ──────────────────────────────────────────────────────────────

type StatusKey = "pending" | "approved" | "rejected";
type FilterKey = "all" | StatusKey;

const REQUEST_TYPES = [
  {
    value: "leave",
    label: "Leave Request",
    description: "Annual, sick, or personal leave",
    icon: Plane,
  },
  {
    value: "expense",
    label: "Expense Report",
    description: "Reimbursement for work expenses",
    icon: Receipt,
  },
  {
    value: "access",
    label: "Access Request",
    description: "Tool or resource access",
    icon: KeyRound,
  },
  {
    value: "other",
    label: "Other",
    description: "General or custom request",
    icon: MoreHorizontal,
  },
] as const;

const STATUS_CONFIG: Record<
  StatusKey,
  { label: string; color: string; icon: React.ElementType }
> = {
  pending: {
    label: "Pending",
    color: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    icon: Clock,
  },
  approved: {
    label: "Approved",
    color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
    icon: CheckCircle2,
  },
  rejected: {
    label: "Rejected",
    color: "bg-red-500/10 text-red-400 border-red-500/20",
    icon: XCircle,
  },
};

const TYPE_ICON_MAP: Record<string, React.ElementType> = {
  leave: Plane,
  expense: Receipt,
  access: KeyRound,
  other: MoreHorizontal,
};

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

// ─── Page Component ──────────────────────────────────────────────────────────

function EmployeeRequestsPage() {
  const { companyId, user } = useAuth();
  const qc = useQueryClient();
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ type: "leave", description: "" });

  // Fetch all requests for this user
  const { data: requests = [], isLoading } = useQuery({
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

  // Submit new request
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
      setShowModal(false);
      setForm({ type: "leave", description: "" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Filtered list
  const filtered =
    activeFilter === "all"
      ? requests
      : requests.filter((r) => r.status === activeFilter);

  // Badge counts
  const counts = {
    all: requests.length,
    pending: requests.filter((r) => r.status === "pending").length,
    approved: requests.filter((r) => r.status === "approved").length,
    rejected: requests.filter((r) => r.status === "rejected").length,
  };

  return (
    <div className="h-full overflow-y-auto">
      {/* ── Header ── */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-8 py-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">My Requests</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Track and manage all your submitted requests.
            </p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-4 py-2.5 rounded-xl text-sm font-bold shadow-glow-accent hover:opacity-90 transition"
          >
            <Plus className="size-4" />
            New Request
          </button>
        </div>

        {/* ── Filter bar ── */}
        <div className="flex gap-1 mt-4">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setActiveFilter(f.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeFilter === f.key
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-panel hover:text-foreground"
              }`}
            >
              {f.label}
              <span
                className={`inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full text-[10px] font-bold px-1 ${
                  activeFilter === f.key
                    ? "bg-white/20 text-white"
                    : "bg-border text-muted-foreground"
                }`}
              >
                {counts[f.key]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Content ── */}
      <div className="px-8 py-6">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 bg-panel border border-border rounded-xl animate-pulse"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            filter={activeFilter}
            onNewRequest={() => setShowModal(true)}
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((r) => {
              const status =
                STATUS_CONFIG[r.status as StatusKey] ?? STATUS_CONFIG.pending;
              const StatusIcon = status.icon;
              const TypeIcon = TYPE_ICON_MAP[r.type] ?? FileText;

              return (
                <div
                  key={r.id}
                  className="bg-panel border border-border rounded-xl p-5 hover:border-accent/25 transition-colors group"
                >
                  <div className="flex items-start gap-4">
                    {/* Type icon */}
                    <div className="size-10 rounded-lg bg-accent/10 flex items-center justify-center shrink-0 group-hover:bg-accent/15 transition-colors">
                      <TypeIcon className="size-4.5 text-accent" />
                    </div>

                    {/* Body */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-foreground capitalize">
                          {r.type} Request
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[9px] font-bold uppercase tracking-widest ${status.color}`}
                        >
                          <StatusIcon className="size-2.5" />
                          {status.label}
                        </span>
                      </div>

                      {r.description ? (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {r.description}
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground/50 mt-1 italic">
                          No description provided.
                        </p>
                      )}

                      <p className="text-[10px] text-muted-foreground/60 mt-2">
                        Submitted{" "}
                        {formatDistanceToNow(new Date(r.created_at), {
                          addSuffix: true,
                        })}
                        {r.manager &&
                          ` · Reviewed by ${r.manager.display_name || r.manager.email}`}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── New Request Modal ── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-6">
          <div className="bg-background border border-border rounded-2xl w-full max-w-lg p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            {/* Modal header */}
            <div className="flex items-start justify-between mb-6">
              <div>
                <h3 className="text-lg font-bold text-foreground">
                  Submit a Request
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Your manager will be notified for review.
                </p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="size-8 rounded-lg hover:bg-panel flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-5">
              {/* Request type cards */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Request Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {REQUEST_TYPES.map((t) => {
                    const Icon = t.icon;
                    const isSelected = form.type === t.value;
                    return (
                      <button
                        key={t.value}
                        onClick={() => setForm({ ...form, type: t.value })}
                        className={`p-3.5 rounded-xl border text-left transition-all ${
                          isSelected
                            ? "bg-accent/10 border-accent text-accent"
                            : "border-border text-muted-foreground hover:border-accent/40 hover:bg-panel"
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <Icon
                            className={`size-3.5 ${isSelected ? "text-accent" : ""}`}
                          />
                          <p className="text-xs font-bold">{t.label}</p>
                        </div>
                        <p className="text-[9px] opacity-70 leading-snug">
                          {t.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Description textarea */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Details &amp; Reason{" "}
                  <span className="normal-case font-normal">(optional)</span>
                </label>
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Provide any additional details about your request…"
                  className="w-full bg-panel border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-accent transition-colors resize-none placeholder:text-muted-foreground/50"
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 text-sm font-semibold text-muted-foreground border border-border rounded-xl hover:text-foreground hover:border-border/80 transition"
                >
                  Cancel
                </button>
                <button
                  disabled={submitRequest.isPending}
                  onClick={() => submitRequest.mutate()}
                  className="flex-1 py-2.5 text-sm font-bold bg-accent text-accent-foreground rounded-xl hover:opacity-90 disabled:opacity-50 transition flex items-center justify-center gap-2"
                >
                  <Send className="size-3.5" />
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

// ─── Empty State ─────────────────────────────────────────────────────────────

function EmptyState({
  filter,
  onNewRequest,
}: {
  filter: FilterKey;
  onNewRequest: () => void;
}) {
  const isFiltered = filter !== "all";

  return (
    <div className="flex flex-col items-center justify-center py-28 border border-dashed border-border rounded-2xl text-center">
      <div className="size-14 rounded-2xl bg-panel border border-border flex items-center justify-center mb-4">
        <FileText className="size-6 text-muted-foreground" />
      </div>
      <p className="text-sm font-semibold text-foreground">
        {isFiltered ? `No ${filter} requests` : "No requests yet"}
      </p>
      <p className="text-xs text-muted-foreground mt-1 max-w-[260px]">
        {isFiltered
          ? `You don't have any ${filter} requests at the moment.`
          : "Submit your first request and your manager will be notified."}
      </p>
      {!isFiltered && (
        <button
          onClick={onNewRequest}
          className="mt-5 inline-flex items-center gap-2 bg-accent text-accent-foreground px-4 py-2 rounded-xl text-sm font-bold hover:opacity-90 transition"
        >
          <Plus className="size-4" />
          New Request
        </button>
      )}
    </div>
  );
}
