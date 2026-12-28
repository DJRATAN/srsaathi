import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { CompanyUsersModal } from "@/components/super-admin/CompanyUsersModal";
import {
  Building2,
  Plus,
  Users,
  ShieldAlert,
  Sparkles,
  Search,
  RefreshCw,
  Edit3,
  ShieldOff,
  ShieldCheck,
  Trash2,
  X,
  Check,
  BarChart3,
  CreditCard,
  Activity,
  Palette,
  TrendingUp,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

export const Route = createFileRoute("/_authenticated/super-admin/")({
  head: () => ({
    meta: [
      { title: "Platform Administration — Super Admin" },
      { name: "description", content: "Global control for tenant organizations." },
    ],
  }),
  component: SuperAdminDashboardWrapper,
});

/* ─────────────────────────────────────────────────────────
   Types
───────────────────────────────────────────────────────── */
type SubscriptionPlan = "BASIC" | "PRO" | "PREMIUM";
type CompanyStatus = "ACTIVE" | "SUSPENDED";

interface Profile {
  id: string;
  email: string;
  display_name: string | null;
  role: string;
}

interface Company {
  id: string;
  name: string;
  slug: string | null;
  company_type: string | null;
  subscription_plan: SubscriptionPlan | null;
  status: CompanyStatus | null;
  owner_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  theme_color: string | null;
  logo_url: string | null;
  created_at: string;
  profiles: Profile[];
}

interface Subscription {
  id: string;
  company_id: string;
  plan: string | null;
  status: string | null;
  stripe_customer_id: string | null;
  created_at: string;
  companies: { name: string } | null;
}

const PLAN_META: Record<string, { label: string; color: string; bg: string }> = {
  BASIC: { label: "Basic", color: "text-slate-700", bg: "bg-muted border-border" },
  PRO: { label: "Pro", color: "text-brand-primary", bg: "bg-rose-50 border-brand-primary/25" },
  PREMIUM: { label: "Premium", color: "text-[#9A6712]", bg: "bg-amber-50 border-brand-gold/40" },
};

/* ─────────────────────────────────────────────────────────
   Wrapper with PermissionGuard
───────────────────────────────────────────────────────── */
function SuperAdminDashboardWrapper() {
  return (
    <PermissionGuard
      allowedRoles={["super_admin"]}
      fallback={
        <div className="h-full flex flex-col items-center justify-center text-center px-6">
          <ShieldAlert className="size-12 text-red-600 mb-4" />
          <h1 className="text-3xl font-bold text-foreground">Access Denied</h1>
          <p className="text-muted-foreground mt-2 max-w-sm">
            You do not have the required clearance to access the platform command center.
          </p>
        </div>
      }
    >
      <SuperAdminDashboard />
    </PermissionGuard>
  );
}

/* ─────────────────────────────────────────────────────────
   Main Dashboard
───────────────────────────────────────────────────────── */
function SuperAdminDashboard() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user, setActiveCompanyId } = useAuth();
  const [activeTab, setActiveTab] = useState<"tenants" | "analytics" | "subscriptions">("tenants");
  const [isCreating, setIsCreating] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [managingUsersCompany, setManagingUsersCompany] = useState<Company | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const emptyForm = {
    name: "", slug: "", email: "", phone: "", address: "",
    theme_color: "#0ea5e9", admin_name: "", admin_email: "", admin_password: "",
  };
  const [formData, setFormData] = useState(emptyForm);

  /* ── Queries ── */
  const companiesQuery = useQuery<Company[]>({
    queryKey: ["super-admin", "companies"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select(`
          id, name, slug, company_type, subscription_plan, status,
          owner_name, email, phone, address, theme_color, logo_url, created_at,
          profiles(id, email, display_name, role)
        `)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Company[];
    },
  });

  const subscriptionsQuery = useQuery<Subscription[]>({
    queryKey: ["super-admin", "subscriptions"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("subscriptions")
        .select("*, companies(name)")
        .order("created_at", { ascending: false });
      if (error) return [] as Subscription[];
      return (data ?? []) as Subscription[];
    },
  });


  const allCompanies = companiesQuery.data ?? [];
  const filteredCompanies = allCompanies.filter(
    (c) =>
      !search ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.slug?.toLowerCase().includes(search.toLowerCase()) ||
      c.email?.toLowerCase().includes(search.toLowerCase())
  );

  /* ── Mutations ── */
  const createCompany = useMutation({
    mutationFn: async (payload: typeof formData) => {
      const { data, error } = await supabase.rpc("provision_company", {
        p_name: payload.name,
        p_slug: payload.slug,
        p_email: payload.email,
        p_phone: payload.phone,
        p_address: payload.address,
        p_theme_color: payload.theme_color,
        p_admin_name: payload.admin_name,
        p_admin_email: payload.admin_email,
        p_admin_password: payload.admin_password,
      });
      if (error) throw error;
      const d = data as any;
      if (d?.error) throw new Error(d.error);
      return data;
    },
    onSuccess: () => {
      toast.success("Organization & Administrator provisioned successfully!");
      setIsCreating(false);
      setFormData(emptyForm);
      qc.invalidateQueries({ queryKey: ["super-admin", "companies"] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to provision organization"),
  });

  const updateCompany = useMutation({
    mutationFn: async (payload: Partial<Company> & { id: string }) => {
      const { error } = await supabase
        .from("companies")
        .update({
          name: payload.name,
          slug: payload.slug,
          email: payload.email,
          phone: payload.phone,
          address: payload.address,
          theme_color: payload.theme_color,
          owner_name: payload.owner_name,
          subscription_plan: payload.subscription_plan,
          status: payload.status,
        })
        .eq("id", payload.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Changes saved successfully!");
      setEditingCompany(null);
      qc.invalidateQueries({ queryKey: ["super-admin", "companies"] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to update company"),
  });

  const deleteCompany = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("companies").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Organization permanently deleted.");
      setConfirmDeleteId(null);
      qc.invalidateQueries({ queryKey: ["super-admin", "companies"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const changePlan = useMutation({
    mutationFn: async ({ companyId, plan }: { companyId: string; plan: string }) => {
      const { error } = await supabase
        .from("companies")
        .update({ subscription_plan: plan })
        .eq("id", companyId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Subscription plan updated!");
      qc.invalidateQueries({ queryKey: ["super-admin", "companies"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const tabs = [
    { id: "tenants" as const, label: "Tenants", icon: Building2 },
    { id: "analytics" as const, label: "Analytics", icon: BarChart3 },
    { id: "subscriptions" as const, label: "Subscriptions", icon: CreditCard },
  ];

  return (
    <div className="h-full overflow-hidden bg-surface text-foreground flex flex-col">
      {/* ── Header ── */}
      <header className="px-8 py-5 border-b border-border bg-white flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            <span className="size-8 rounded-lg bg-muted border border-border flex items-center justify-center">
              <ShieldAlert className="size-4 text-brand-primary" />
            </span>
            Platform Administration
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5 ml-11">
            Global control for {allCompanies.length} tenant organization{allCompanies.length !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              qc.invalidateQueries({ queryKey: ["super-admin", "companies"] });
              qc.invalidateQueries({ queryKey: ["super-admin", "subscriptions"] });
            }}
            className="p-2.5 rounded-lg border border-border bg-surface hover:bg-muted text-muted-foreground hover:text-foreground transition"
          >
            <RefreshCw className={`size-4 ${companiesQuery.isFetching ? "animate-spin" : ""}`} />
          </button>
          {activeTab === "tenants" && (
            <button
              onClick={() => setIsCreating(true)}
              className="inline-flex items-center gap-2 bg-gradient-brand text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:opacity-95 shadow-glow-accent transition"
            >
              <Plus className="size-4" /> New Organization
            </button>
          )}
        </div>
      </header>

      {/* ── Tab Bar ── */}
      <div className="px-8 pt-4 pb-0 border-b border-border bg-white shrink-0">
        <div className="flex gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors ${
                activeTab === tab.id
                  ? "text-brand-primary border-brand-primary bg-surface"
                  : "text-muted-foreground border-transparent hover:text-foreground hover:border-border"
              }`}
            >
              <tab.icon className="size-3.5" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Tab Content ── */}
      <div className="flex-1 overflow-y-auto scrollbar-hide">
        {activeTab === "tenants" && (
          <TenantsTab
            companies={filteredCompanies}
            allCompanies={allCompanies.map((c) => ({ id: c.id, name: c.name }))}
            currentUserId={user?.id ?? ""}
            expandedCompanyId={managingUsersCompany?.id ?? null}
            isLoading={companiesQuery.isLoading}
            search={search}
            onSearch={setSearch}
            onToggleUsers={(c) =>
              setManagingUsersCompany((prev) => (prev?.id === c.id ? null : c))
            }
            onCloseUsers={() => setManagingUsersCompany(null)}
            onOpenInAdmin={(companyId) => {
              setActiveCompanyId(companyId);
              setManagingUsersCompany(null);
              navigate({ to: "/admin/users" });
            }}
            onDataChanged={() => {
              qc.invalidateQueries({ queryKey: ["super-admin", "companies"] });
            }}
            onEdit={setEditingCompany}
            onToggleStatus={(c) =>
              updateCompany.mutate({
                ...c,
                status: c.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED",
              })
            }
            onDelete={(id) => setConfirmDeleteId(id)}
          />
        )}
        {activeTab === "analytics" && (
          <AnalyticsTab companies={allCompanies} subscriptions={subscriptionsQuery.data ?? []} />
        )}
        {activeTab === "subscriptions" && (
          <SubscriptionsTab
            companies={allCompanies}
            subscriptions={subscriptionsQuery.data ?? []}
            isLoading={subscriptionsQuery.isLoading}
            onChangePlan={(companyId, plan) => changePlan.mutate({ companyId, plan })}
            isPending={changePlan.isPending}
          />
        )}
      </div>

      {/* ── Create / Edit Modal ── */}
      {(isCreating || editingCompany) && (
        <CompanyFormModal
          mode={editingCompany ? "edit" : "create"}
          company={editingCompany}
          formData={formData}
          onFormChange={setFormData}
          onCompanyChange={setEditingCompany}
          isPending={createCompany.isPending || updateCompany.isPending}
          onClose={() => {
            setIsCreating(false);
            setEditingCompany(null);
          }}
          onSubmit={() => {
            if (editingCompany) {
              updateCompany.mutate(editingCompany);
            } else {
              createCompany.mutate(formData);
            }
          }}
        />
      )}

      {/* ── Confirm Delete Modal ── */}
      {confirmDeleteId && (
        <ConfirmDeleteModal
          company={allCompanies.find((c) => c.id === confirmDeleteId)}
          isPending={deleteCompany.isPending}
          onConfirm={() => deleteCompany.mutate(confirmDeleteId)}
          onCancel={() => setConfirmDeleteId(null)}
        />
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   TENANTS TAB
───────────────────────────────────────────────────────── */
function TenantsTab({
  companies,
  allCompanies,
  currentUserId,
  expandedCompanyId,
  isLoading,
  search,
  onSearch,
  onToggleUsers,
  onCloseUsers,
  onOpenInAdmin,
  onDataChanged,
  onEdit,
  onToggleStatus,
  onDelete,
}: {
  companies: Company[];
  allCompanies: { id: string; name: string }[];
  currentUserId: string;
  expandedCompanyId: string | null;
  isLoading: boolean;
  search: string;
  onSearch: (v: string) => void;
  onToggleUsers: (c: Company) => void;
  onCloseUsers: () => void;
  onOpenInAdmin: (companyId: string) => void;
  onDataChanged: () => void;
  onEdit: (c: Company) => void;
  onToggleStatus: (c: Company) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="p-8 space-y-6">
      {/* Search */}
      <div className="relative max-w-lg">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
        <input
          type="text"
          placeholder="Search by name, slug, or email…"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          className="w-full bg-white border border-border rounded-xl pl-11 pr-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-brand-secondary transition"
        />
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-border rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : companies.length === 0 ? (
        <div className="py-24 text-center border border-dashed border-border bg-white rounded-2xl">
          <Building2 className="size-10 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-muted-foreground italic">No organizations found.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {companies.map((c) => {
            const profilesList = c.profiles ?? [];
            const uCount = profilesList.length;
            const clientProfiles = profilesList.filter((p) => p.role === "client");
            const adminProfiles = profilesList.filter((p) => p.role === "company_admin");
            const isExpanded = expandedCompanyId === c.id;
            const isSuspended = c.status === "SUSPENDED";
            const planMeta = PLAN_META[c.subscription_plan ?? "BASIC"] ?? PLAN_META.BASIC;

            return (
              <div key={c.id} className="space-y-0">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onToggleUsers(c)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onToggleUsers(c);
                    }
                  }}
                  className={`group bg-white border rounded-2xl p-5 flex items-center justify-between transition-all cursor-pointer shadow-xs ${
                    isExpanded
                      ? "border-brand-primary rounded-b-none"
                      : "border-border hover:border-brand-secondary/50 hover:shadow-sm"
                  }`}
                >
                  {/* Left: logo + info */}
                  <div className="flex items-center gap-5 min-w-0">
                    <div
                      className="size-14 rounded-2xl border border-border flex items-center justify-center shrink-0 overflow-hidden bg-surface"
                      style={c.theme_color ? { backgroundColor: `${c.theme_color}18` } : undefined}
                    >
                      {c.logo_url ? (
                        <img src={c.logo_url} alt="" className="size-full object-cover" />
                      ) : (
                        <Building2 className="size-6 text-brand-primary" style={c.theme_color ? { color: c.theme_color } : undefined} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-base font-bold text-foreground truncate group-hover:text-brand-primary transition-colors">{c.name}</h4>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${planMeta.bg} ${planMeta.color}`}>
                          {c.subscription_plan ?? "BASIC"}
                        </span>
                        {isSuspended && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-50 text-red-700 border border-red-200">
                            Suspended
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-1 flex-wrap">
                        {c.slug && (
                          <span className="text-[11px] font-mono text-muted-foreground bg-surface border border-border px-1.5 py-0.5 rounded">
                            {c.slug}
                          </span>
                        )}
                        {c.email && (
                          <span className="text-[11px] text-muted-foreground truncate max-w-[200px]">{c.email}</span>
                        )}
                        {c.owner_name && (
                          <span className="text-[11px] text-muted-foreground">
                            Owner: <span className="text-foreground font-medium">{c.owner_name}</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          {adminProfiles.length} Admin{adminProfiles.length !== 1 ? "s" : ""} · {clientProfiles.length} Client{clientProfiles.length !== 1 ? "s" : ""}
                        </span>
                        {clientProfiles.slice(0, 3).map((cp) => (
                          <span
                            key={cp.id}
                            className="px-2 py-0.5 rounded-md bg-surface border border-border text-[11px] text-foreground truncate max-w-[160px]"
                          >
                            {cp.display_name || cp.email}
                          </span>
                        ))}
                        {clientProfiles.length > 3 && (
                          <span className="px-2 py-0.5 rounded-md bg-muted border border-brand-primary/20 text-[11px] font-semibold text-brand-primary">
                            +{clientProfiles.length - 3} more
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: stats + actions */}
                  <div className="flex items-center gap-5 shrink-0 ml-4">
                    {/* User count (expand indicator) */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleUsers(c);
                      }}
                      title="Click to show all admins & clients in this company"
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition cursor-pointer group/users ${
                        isExpanded
                          ? "border-brand-primary bg-brand-primary text-white"
                          : "border-border bg-surface hover:border-brand-secondary/50 hover:bg-muted text-foreground"
                      }`}
                    >
                      <Users className={`size-3.5 ${isExpanded ? "text-[#F4C66A]" : "text-brand-primary"}`} />
                      <span className="font-bold text-xs tabular-nums">{uCount}</span>
                      <span className="text-[10px] uppercase tracking-wider font-bold hidden sm:inline">
                        {isExpanded ? "Hide" : "Clients & Admins"}
                      </span>
                      {isExpanded ? (
                        <ChevronDown className="size-3.5" />
                      ) : (
                        <ChevronRight className="size-3.5 opacity-60" />
                      )}
                    </button>

                    {/* Status dot */}
                    <div className="hidden md:flex flex-col items-center text-center">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`size-2 rounded-full ${
                            isSuspended
                              ? "bg-red-500"
                              : "bg-emerald-500"
                          }`}
                        />
                        <span className="text-xs font-bold text-foreground uppercase tracking-tighter">
                          {c.status ?? "ACTIVE"}
                        </span>
                      </div>
                      <span className="text-[10px] uppercase tracking-tighter text-muted-foreground font-bold">Status</span>
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      {/* Edit */}
                      <button
                        type="button"
                        onClick={() => onEdit(c)}
                        title="Edit organization"
                        className="p-2 rounded-lg border border-border text-muted-foreground hover:bg-surface hover:text-foreground transition"
                      >
                        <Edit3 className="size-4" />
                      </button>
                      {/* Suspend / Activate */}
                      <button
                        type="button"
                        onClick={() => onToggleStatus(c)}
                        title={isSuspended ? "Activate" : "Suspend"}
                        className={`p-2 rounded-lg border border-border transition ${
                          isSuspended
                            ? "text-emerald-600 hover:bg-emerald-50"
                            : "text-muted-foreground hover:bg-amber-50 hover:text-amber-700"
                        }`}
                      >
                        {isSuspended ? <ShieldCheck className="size-4" /> : <ShieldOff className="size-4" />}
                      </button>
                      {/* Delete */}
                      <button
                        type="button"
                        onClick={() => onDelete(c.id)}
                        title="Delete organization"
                        className="p-2 rounded-lg border border-border text-muted-foreground hover:bg-red-50 hover:text-red-600 transition"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <CompanyUsersModal
                    inline
                    company={c}
                    allCompanies={allCompanies}
                    currentUserId={currentUserId}
                    onClose={onCloseUsers}
                    onOpenInAdmin={onOpenInAdmin}
                    onDataChanged={onDataChanged}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   ANALYTICS TAB
───────────────────────────────────────────────────────── */
function AnalyticsTab({
  companies,
  subscriptions,
}: {
  companies: Company[];
  subscriptions: Subscription[];
}) {
  const totalUsers = companies.reduce((acc, c) => acc + (c.profiles?.length ?? 0), 0);
  const activeSubscriptions = subscriptions.filter((s) => s.status === "ACTIVE" || s.status === "active").length;
  const pendingRequests = companies.filter((c) => !c.owner_name || !c.email).length;

  const stats = [
    {
      label: "Total Tenants",
      value: companies.length,
      icon: Building2,
      color: "text-brand-primary",
      bg: "bg-muted",
    },
    {
      label: "Platform Users",
      value: totalUsers,
      icon: Users,
      color: "text-brand-secondary",
      bg: "bg-rose-50",
    },
    {
      label: "Active Subscriptions",
      value: activeSubscriptions,
      icon: Activity,
      color: "text-emerald-700",
      bg: "bg-emerald-50",
    },
    {
      label: "Pending Requests",
      value: pendingRequests,
      icon: TrendingUp,
      color: "text-[#9A6712]",
      bg: "bg-amber-50",
    },
  ];

  const chartData = companies
    .slice()
    .sort((a, b) => (b.profiles?.length ?? 0) - (a.profiles?.length ?? 0))
    .slice(0, 12)
    .map((c) => ({
      name: c.name.length > 14 ? c.name.slice(0, 14) + "…" : c.name,
      users: c.profiles?.length ?? 0,
      plan: c.subscription_plan ?? "BASIC",
    }));

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white border border-border rounded-xl px-4 py-3 shadow-elevated">
          <p className="text-xs font-bold text-foreground mb-1">{label}</p>
          <p className="text-xs text-muted-foreground">
            <span className="text-brand-primary font-bold">{payload[0].value}</span> users
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="p-8 space-y-8">
      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        {stats.map((s) => (
          <div
            key={s.label}
            className="bg-white border border-border rounded-2xl p-6 shadow-xs transition-colors"
          >
            <div className="flex items-center justify-between mb-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{s.label}</p>
              <div className={`size-9 rounded-xl flex items-center justify-center ${s.bg}`}>
                <s.icon className={`size-4 ${s.color}`} />
              </div>
            </div>
            <p className="text-4xl font-black text-foreground tabular-nums">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Bar chart */}
      <div className="bg-white border border-border rounded-2xl p-6 shadow-xs">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-sm font-bold text-foreground">User Count by Tenant</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Top {Math.min(companies.length, 12)} organizations by users</p>
          </div>
          <div className="size-8 rounded-lg bg-surface border border-border flex items-center justify-center">
            <BarChart3 className="size-4 text-brand-primary" />
          </div>
        </div>
        {chartData.length === 0 ? (
          <div className="h-56 flex items-center justify-center">
            <p className="text-muted-foreground italic text-sm">No data available</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData} margin={{ top: 0, right: 0, bottom: 0, left: -20 }}>
              <XAxis
                dataKey="name"
                tick={{ fill: "#64748B", fontSize: 10, fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: "#64748B", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(128,0,51,0.04)" }} />
              <Bar dataKey="users" fill="#800033" radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Plan distribution */}
      <div className="bg-white border border-border rounded-2xl p-6 shadow-xs">
        <h3 className="text-sm font-bold text-foreground mb-5">Subscription Plan Distribution</h3>
        <div className="grid grid-cols-3 gap-4">
          {(["BASIC", "PRO", "PREMIUM"] as const).map((plan) => {
            const count = companies.filter((c) => (c.subscription_plan ?? "BASIC") === plan).length;
            const pct = companies.length > 0 ? Math.round((count / companies.length) * 100) : 0;
            const meta = PLAN_META[plan];
            return (
              <div key={plan} className={`rounded-2xl border p-5 ${meta.bg}`}>
                <p className={`text-[10px] font-bold uppercase tracking-widest mb-2 ${meta.color}`}>{plan}</p>
                <p className={`text-3xl font-black tabular-nums ${meta.color}`}>{count}</p>
                <p className="text-xs text-muted-foreground mt-1">{pct}% of total</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   SUBSCRIPTIONS TAB
───────────────────────────────────────────────────────── */
function SubscriptionsTab({
  companies,
  subscriptions,
  isLoading,
  onChangePlan,
  isPending,
}: {
  companies: Company[];
  subscriptions: Subscription[];
  isLoading: boolean;
  onChangePlan: (companyId: string, plan: string) => void;
  isPending: boolean;
}) {
  const [changingPlanFor, setChangingPlanFor] = useState<string | null>(null);

  const subMap = subscriptions.reduce<Record<string, Subscription>>((acc, s) => {
    if (s.company_id) acc[s.company_id] = s;
    return acc;
  }, {});

  return (
    <div className="p-8 space-y-4">
      <p className="text-xs text-muted-foreground uppercase tracking-widest font-bold">
        {companies.length} organization{companies.length !== 1 ? "s" : ""} · Click plan to change
      </p>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-white border border-border rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : companies.length === 0 ? (
        <div className="py-24 text-center border border-dashed border-border bg-white rounded-2xl">
          <CreditCard className="size-10 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-muted-foreground italic">No organizations yet.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border bg-surface">
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Organization</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Current Plan</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Stripe Customer</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Sub Status</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Change Plan</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c, i) => {
                const sub = subMap[c.id];
                const currentPlan = (c.subscription_plan ?? "BASIC") as string;
                const meta = PLAN_META[currentPlan] ?? PLAN_META.BASIC;
                const isChanging = changingPlanFor === c.id;

                return (
                  <tr
                    key={c.id}
                    className={`border-b border-border last:border-0 transition-colors hover:bg-muted/40 ${
                      i % 2 === 0 ? "bg-white" : "bg-surface/50"
                    }`}
                  >
                    {/* Org name */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div
                          className="size-9 rounded-xl border border-border flex items-center justify-center shrink-0 bg-surface"
                          style={c.theme_color ? { backgroundColor: `${c.theme_color}18` } : undefined}
                        >
                          <Building2 className="size-4 text-brand-primary" style={c.theme_color ? { color: c.theme_color } : undefined} />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">{c.name}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">{c.slug ?? "—"}</p>
                        </div>
                      </div>
                    </td>

                    {/* Plan badge */}
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest border ${meta.bg} ${meta.color}`}>
                        {currentPlan}
                      </span>
                    </td>

                    {/* Stripe customer */}
                    <td className="px-6 py-4">
                      {sub?.stripe_customer_id ? (
                        <code className="text-[11px] text-foreground bg-surface border border-border px-2 py-1 rounded font-mono">
                          {sub.stripe_customer_id}
                        </code>
                      ) : (
                        <span className="text-[11px] text-muted-foreground italic">Not set</span>
                      )}
                    </td>

                    {/* Sub status */}
                    <td className="px-6 py-4">
                      {sub ? (
                        <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest ${
                          sub.status === "active" || sub.status === "ACTIVE" ? "text-emerald-700" : "text-muted-foreground"
                        }`}>
                          <span className={`size-1.5 rounded-full ${
                            sub.status === "active" || sub.status === "ACTIVE" ? "bg-emerald-500" : "bg-slate-400"
                          }`} />
                          {sub.status ?? "—"}
                        </span>
                      ) : (
                        <span className="text-[11px] text-muted-foreground italic">No subscription</span>
                      )}
                    </td>

                    {/* Change plan inline */}
                    <td className="px-6 py-4">
                      {isChanging ? (
                        <div className="flex items-center gap-1.5">
                          {(["BASIC", "PRO", "PREMIUM"] as const).map((plan) => (
                            <button
                              key={plan}
                              disabled={isPending}
                              onClick={() => {
                                onChangePlan(c.id, plan);
                                setChangingPlanFor(null);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest border transition-all ${
                                currentPlan === plan
                                  ? `${PLAN_META[plan].bg} ${PLAN_META[plan].color} opacity-50 cursor-default`
                                  : `${PLAN_META[plan].bg} ${PLAN_META[plan].color} hover:opacity-80`
                              }`}
                            >
                              {plan}
                            </button>
                          ))}
                          <button
                            onClick={() => setChangingPlanFor(null)}
                            className="p-1 rounded text-muted-foreground hover:text-foreground transition"
                          >
                            <X className="size-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setChangingPlanFor(c.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground hover:bg-surface hover:text-foreground transition"
                        >
                          <Edit3 className="size-3" /> Change
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   COMPANY FORM MODAL (Create / Edit)
───────────────────────────────────────────────────────── */
interface CompanyFormModalProps {
  mode: "create" | "edit";
  company: Company | null;
  formData: {
    name: string; slug: string; email: string; phone: string; address: string;
    theme_color: string; admin_name: string; admin_email: string; admin_password: string;
  };
  onFormChange: (v: any) => void;
  onCompanyChange: (v: any) => void;
  isPending: boolean;
  onClose: () => void;
  onSubmit: () => void;
}

function CompanyFormModal({
  mode, company, formData, onFormChange, onCompanyChange,
  isPending, onClose, onSubmit,
}: CompanyFormModalProps) {
  const isEdit = mode === "edit";
  const [workEmailEdited, setWorkEmailEdited] = useState(false);

  const field = (key: string) =>
    isEdit ? (company as any)?.[key] ?? "" : (formData as any)[key] ?? "";

  const setField = (key: string, value: string) => {
    if (isEdit) {
      onCompanyChange({ ...company, [key]: value });
    } else if (key === "email" && !workEmailEdited) {
      onFormChange({ ...formData, email: value, admin_email: value });
    } else {
      onFormChange({ ...formData, [key]: value });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-6">
      <div className="bg-white border border-border rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        {/* Modal header */}
        <header className="px-8 py-6 border-b border-border bg-surface flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-xl font-bold text-foreground">
              {isEdit ? `Edit ${company?.name}` : "Provision New Organization"}
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              {isEdit
                ? "Update organization details and settings."
                : "Create a new isolated tenant workspace with an administrator."}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-muted transition">
            <X className="size-5 text-muted-foreground" />
          </button>
        </header>

        {/* Form */}
        <form
          onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
          className="flex-1 overflow-y-auto p-8 space-y-8 scrollbar-hide"
        >
          {/* Organization profile */}
          <fieldset className="space-y-4">
            <legend className="text-[10px] uppercase tracking-[0.2em] font-black text-muted-foreground border-b border-border pb-2 w-full">
              Organization Profile
            </legend>
            <div className="grid grid-cols-2 gap-4">
              <FormField
                label="Organization Name"
                type="text"
                required
                placeholder="e.g. Acme Corp"
                value={field("name")}
                onChange={(v) => setField("name", v)}
              />
              <FormField
                label="Slug / Code"
                type="text"
                placeholder="acme-corp"
                value={field("slug")}
                onChange={(v) => setField("slug", v)}
              />
            </div>
          </fieldset>

          {/* Contact info */}
          <fieldset className="space-y-4">
            <legend className="text-[10px] uppercase tracking-[0.2em] font-black text-muted-foreground border-b border-border pb-2 w-full">
              Contact Information
            </legend>
            <div className="grid grid-cols-2 gap-4">
              <FormField
                label="Email"
                type="email"
                placeholder="contact@company.com"
                value={field("email")}
                onChange={(v) => setField("email", v)}
              />
              <FormField
                label="Phone"
                type="text"
                placeholder="+91 98765 43210"
                value={field("phone")}
                onChange={(v) => setField("phone", v)}
              />
            </div>
            <FormField
              label="Address"
              type="text"
              placeholder="123 Business Park, City"
              value={field("address")}
              onChange={(v) => setField("address", v)}
            />
            {/* Theme color */}
            <div className="flex items-center justify-between p-4 bg-surface rounded-2xl border border-border">
              <div className="flex items-center gap-3">
                <Palette className="size-4 text-brand-primary" />
                <span className="text-[11px] font-bold uppercase tracking-widest text-foreground">Theme Color</span>
                <span className="text-[11px] text-muted-foreground font-mono">{field("theme_color")}</span>
              </div>
              <input
                type="color"
                value={field("theme_color") || "#800033"}
                onChange={(e) => setField("theme_color", e.target.value)}
                className="size-10 bg-transparent border-none cursor-pointer rounded-lg"
              />
            </div>
          </fieldset>

          {/* Owner (edit mode) */}
          {isEdit && (
            <fieldset className="space-y-4">
              <legend className="text-[10px] uppercase tracking-[0.2em] font-black text-muted-foreground border-b border-border pb-2 w-full">
                Owner Details
              </legend>
              <FormField
                label="Owner Name"
                type="text"
                placeholder="Jane Smith"
                value={field("owner_name")}
                onChange={(v) => setField("owner_name", v)}
              />
            </fieldset>
          )}

          {/* Administrator (create mode) */}
          {!isEdit && (
            <fieldset className="space-y-4">
              <legend className="text-[10px] uppercase tracking-[0.2em] font-black text-muted-foreground border-b border-border pb-2 w-full">
                Primary Administrator
              </legend>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  label="Full Name"
                  type="text"
                  required
                  placeholder="John Doe"
                  value={formData.admin_name}
                  onChange={(v) => onFormChange({ ...formData, admin_name: v })}
                />
                <FormField
                  label="Work Email"
                  type="email"
                  required
                  placeholder="admin@company.com"
                  value={formData.admin_email}
                  onChange={(v) => {
                    setWorkEmailEdited(v.trim() !== "");
                    onFormChange({ ...formData, admin_email: v });
                  }}
                />
              </div>
              <FormField
                label="Initial Password"
                type="password"
                required
                placeholder="••••••••"
                value={formData.admin_password}
                onChange={(v) => onFormChange({ ...formData, admin_password: v })}
              />
            </fieldset>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 text-sm font-bold text-muted-foreground hover:text-foreground transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 bg-gradient-brand text-white px-8 py-2.5 rounded-xl text-sm font-bold hover:opacity-95 transition disabled:opacity-50 shadow-glow-accent"
            >
              {isPending ? (
                <><Sparkles className="size-4 animate-spin" /> Processing…</>
              ) : isEdit ? (
                <><Check className="size-4" /> Save Changes</>
              ) : (
                <><Plus className="size-4" /> Provision Organization</>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   CONFIRM DELETE MODAL
───────────────────────────────────────────────────────── */
function ConfirmDeleteModal({
  company,
  isPending,
  onConfirm,
  onCancel,
}: {
  company: Company | undefined;
  isPending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-6">
      <div className="bg-white border border-red-200 rounded-3xl w-full max-w-md p-8 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center gap-4 mb-6">
          <div className="size-12 rounded-2xl bg-red-50 flex items-center justify-center">
            <Trash2 className="size-6 text-red-600" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-foreground">Delete Organization</h3>
            <p className="text-sm text-muted-foreground mt-0.5">This action cannot be undone.</p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground mb-8">
          You are about to permanently delete{" "}
          <span className="font-bold text-foreground">{company?.name}</span> and all associated data.
          Are you absolutely sure?
        </p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 py-3 text-sm font-bold text-muted-foreground border border-border rounded-xl hover:text-foreground transition"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="flex-1 py-3 text-sm font-bold bg-red-600 text-white rounded-xl hover:bg-red-700 disabled:opacity-50 transition"
          >
            {isPending ? "Deleting…" : "Yes, Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   REUSABLE FORM FIELD
───────────────────────────────────────────────────────── */
function FormField({
  label,
  type,
  placeholder,
  value,
  onChange,
  required = false,
}: {
  label: string;
  type: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="space-y-1.5">
      <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">
        {label}
        {required && <span className="text-red-600 ml-0.5">*</span>}
      </label>
      <div className="relative">
        <input
          type={isPassword && showPassword ? "text" : type}
          required={required}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full bg-surface border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-brand-secondary transition ${isPassword ? "pr-10" : ""}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition"
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
    </div>
  );
}
