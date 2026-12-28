import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Upload, LogOut, Shield,
  FileText, ChevronRight, Building2, FolderOpen, Users, BookOpen, User, Home
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

type NavItem = {
  to: string;
  icon: React.ElementType;
  label: string;
  sub?: string;
};

function getSidebarNav(role: string | null): { items: NavItem[]; label: string } {
  const mediaItems: NavItem[] = [
    { to: "/upload", icon: Upload, label: "Upload", sub: "New shoot" },
    { to: "/import", icon: FileText, label: "Bulk Import", sub: "CSV mapping" },
  ];

  switch (role) {
    case "super_admin":
      return {
        label: "Platform Control",
        items: [
          { to: "/", icon: Home, label: "Home", sub: "Landing page" },
          { to: "/super-admin", icon: Shield, label: "Tenants", sub: "Agencies" },
          { to: "/admin", icon: Building2, label: "Overview", sub: "Agency" },
          { to: "/admin/users", icon: Users, label: "Clients", sub: "Profiles" },
          { to: "/projects", icon: FolderOpen, label: "Projects", sub: "All shoots" },
          { to: "/albums", icon: BookOpen, label: "Final Albums", sub: "Flipbook & share" },
          ...mediaItems,
          { to: "/profile", icon: User, label: "Profile", sub: "My account" },
        ],
      };
    case "company_admin":
      return {
        label: "Agency Control",
        items: [
          { to: "/", icon: Home, label: "Home", sub: "Landing page" },
          { to: "/admin", icon: Building2, label: "Overview", sub: "Agency" },
          { to: "/admin/users", icon: Users, label: "Clients", sub: "Profiles" },
          { to: "/projects", icon: FolderOpen, label: "Projects", sub: "All shoots" },
          { to: "/albums", icon: BookOpen, label: "Final Albums", sub: "Flipbook & share" },
          ...mediaItems,
          { to: "/profile", icon: User, label: "Profile", sub: "My account" },
        ],
      };

    case "staff":
      return {
        label: "Manager Control",
        items: [
          { to: "/", icon: Home, label: "Home", sub: "Landing page" },
          { to: "/manager", icon: Shield, label: "Dashboard", sub: "Team approvals" },
          { to: "/projects", icon: FolderOpen, label: "Projects", sub: "All shoots" },
          { to: "/albums", icon: BookOpen, label: "Final Albums", sub: "Flipbook & share" },
          ...mediaItems,
          { to: "/profile", icon: User, label: "Profile", sub: "My account" },
        ],
      };
    case "employee":
      return {
        label: "Team Portal",
        items: [
          { to: "/", icon: Home, label: "Home", sub: "Landing page" },
          { to: "/employee", icon: Building2, label: "Dashboard", sub: "My overview" },
          { to: "/projects", icon: FolderOpen, label: "Projects", sub: "All shoots" },
          { to: "/albums", icon: BookOpen, label: "Final Albums", sub: "Flipbook & share" },
          { to: "/profile", icon: User, label: "Profile", sub: "My account" },
        ],
      };

    default: // client
      return {
        label: "Client Portal",
        items: [
          { to: "/", icon: Home, label: "Home", sub: "Landing page" },
          { to: "/projects", icon: FolderOpen, label: "My Projects", sub: "Select & sort" },
          { to: "/albums", icon: BookOpen, label: "Final Albums", sub: "Tap or scroll" },
          { to: "/profile", icon: User, label: "Profile", sub: "My account" },
        ],
      };
  }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { user, role, companyId, setActiveCompanyId, signOut } = useAuth();

  const { data: allCompanies = [] } = useQuery({
    queryKey: ["super-admin", "companies-switcher"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, name")
        .order("name");
      if (error) return [];
      return data ?? [];
    },
    enabled: role === "super_admin",
  });

  useEffect(() => {
    if (role === "super_admin" && allCompanies.length > 0) {
      const exists = allCompanies.some((c) => c.id === companyId);
      if (!companyId || !exists) {
        setActiveCompanyId(allCompanies[0].id);
      }
    }
  }, [role, allCompanies, companyId, setActiveCompanyId]);

  const { data: company } = useQuery({
    queryKey: ["company", companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data, error } = await supabase
        .from("companies")
        .select("name")
        .eq("id", companyId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const initial = (user?.user_metadata?.display_name || user?.email || "?")
    .charAt(0)
    .toUpperCase();

  const { items, label } = getSidebarNav(role);

  const roleBadge: Record<string, { text: string; color: string }> = {
    super_admin:   { text: "Super Admin",  color: "text-[#F4C66A] bg-[#D99A32]/20 border-[#D99A32]/40" },
    company_admin: { text: "Agency Admin", color: "text-amber-200 bg-amber-400/15 border-amber-300/35" },
    staff:         { text: "Manager",      color: "text-sky-200   bg-sky-400/15   border-sky-300/35"   },
    employee:      { text: "Employee",     color: "text-emerald-200 bg-emerald-400/15 border-emerald-300/35" },
    client:        { text: "Client",       color: "text-rose-100  bg-[#C2185B]/35 border-white/25"    },
  };
  const badge = roleBadge[role ?? "client"] ?? roleBadge.client;

  const formatBreadcrumb = (p: string) => {
    if (p.startsWith("/workspace/")) return "Sorting Studio";
    if (p.startsWith("/export/")) return "Export & Delivery";
    if (p === "/super-admin") return "Tenants & Agencies";
    if (p === "/admin") return "Agency Overview";
    if (p === "/admin/users") return "Clients & Team";
    if (p === "/admin/departments") return "Departments";
    if (p === "/projects") return "Projects";
    if (p === "/albums") return "Final Design Albums";
    if (p === "/upload") return "Upload Shoot";
    if (p === "/import") return "Bulk Import";
    if (p === "/profile") return "My Profile";
    return p.split("/").filter(Boolean).pop()?.replace(/-/g, " ") || "Dashboard";
  };

  return (
    <div className="flex h-screen w-full bg-background text-foreground overflow-hidden">
      {/* Burgundy Studio Navigation Sidebar */}
      <nav
        className="w-56 shrink-0 border-r border-white/15 flex flex-col py-4 gap-1 text-white"
        style={{ background: "linear-gradient(180deg, #800033 0%, #4A0422 55%, #250A19 100%)" }}
      >
        {/* Brand Navbar Logo */}
        <Link to="/" className="px-3.5 mb-3 block group">
          <div className="rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-white/20 flex items-center justify-between gap-2">
            <img src="/navbar_logo.svg" alt="SRsaathi" className="h-8 w-auto object-contain" />
            <span className="text-[8px] font-bold uppercase tracking-widest text-[#800033] bg-[#F1E8ED] px-1.5 py-0.5 rounded shrink-0">
              {role === "client" ? "Client" : "Studio"}
            </span>
          </div>
        </Link>

        {/* Nav Items */}
        <div className="flex-1 px-2.5 space-y-1 overflow-y-auto">
          {items.map((it) => {
            const active = it.to === "/"
              ? path === "/"
              : path === it.to || (
                  path.startsWith(it.to + "/") &&
                  !items.some(other => other.to !== it.to && other.to.startsWith(it.to + "/") && (path === other.to || path.startsWith(other.to + "/")))
                );
            return (
              <Link
                key={it.to}
                to={it.to}
                className={[
                  "flex items-center gap-3 px-3 py-2 rounded-xl transition-all group",
                  active
                    ? "bg-brand-secondary text-white shadow-sm ring-1 ring-white/20"
                    : "text-white/75 hover:bg-white/10 hover:text-white",
                ].join(" ")}
              >
                <it.icon className={`size-4 shrink-0 ${active ? "text-[#F4C66A]" : "text-white/75 group-hover:text-white"}`} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{it.label}</p>
                  {it.sub && (
                    <p className={`text-[9px] uppercase tracking-widest truncate ${active ? "text-white/85" : "text-white/55"}`}>
                      {it.sub}
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>

        {/* Super-Admin Active Organization Context */}
        {role === "super_admin" && allCompanies.length > 0 && (
          <div className="px-3 pb-3">
            <label className="block text-[9px] font-bold uppercase tracking-widest text-white/60 mb-1.5 px-1">
              Active Organization
            </label>
            <select
              value={companyId ?? ""}
              onChange={(e) => setActiveCompanyId(e.target.value || null)}
              className="w-full bg-[#250A19] border border-white/20 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-[#D99A32]"
            >
              {allCompanies.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#250A19] text-white">
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* User Profile */}
        <div className="px-3 pt-3 border-t border-white/15">
          <div className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/10 transition-colors group">
            <Link
              to="/profile"
              className="size-8 rounded-full bg-[#D99A32]/25 border border-[#D99A32]/50 flex items-center justify-center text-xs font-bold text-[#F4C66A] shrink-0"
            >
              {initial}
            </Link>
            <Link to="/profile" className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {user?.user_metadata?.display_name || user?.email?.split("@")[0] || "User"}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-widest border shrink-0 ${badge.color}`}>
                  {badge.text}
                </span>
                {company?.name && (
                  <span className="text-[10px] text-white/65 truncate font-medium">
                    {company.name}
                  </span>
                )}
              </div>
            </Link>
            <button
              onClick={() => signOut()}
              title="Sign out"
              className="size-7 rounded-lg flex items-center justify-center text-white/65 hover:text-white hover:bg-white/15 transition-colors"
            >
              <LogOut className="size-3.5" />
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-hidden flex flex-col bg-background">
        {/* Light Ivory Top bar */}
        <div className="h-12 border-b border-border flex items-center justify-between px-5 shrink-0 bg-surface">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link to="/" className="font-semibold text-brand-primary hover:text-brand-secondary transition-colors">SRsaathi</Link>
            <ChevronRight className="size-3 text-muted-foreground/60" />
            <span className="text-foreground font-semibold">
              {formatBreadcrumb(path)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {company?.name && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-border text-[11px] font-medium text-foreground">
                <Building2 className="size-3 text-brand-primary" />
                {company.name}
              </span>
            )}
            <Link
              to="/profile"
              className="px-2.5 py-1 rounded-lg border border-border bg-white flex items-center gap-1.5 text-[11px] font-medium text-foreground hover:bg-muted transition-colors"
            >
              <User className="size-3 text-brand-primary" />
              <span className="hidden sm:inline">Profile</span>
            </Link>
            <button
              onClick={() => signOut()}
              title="Sign out"
              className="px-2.5 py-1 rounded-lg border border-border bg-white flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <LogOut className="size-3" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-hidden">
          {children}
        </div>
      </main>
    </div>
  );
}
