import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard, Upload, Sparkles, LogOut, Shield, Settings,
  Users, FolderTree, CheckSquare, BarChart2, Bell, FolderOpen,
  FileText, Calendar, Home, ChevronDown, Building2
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
    { to: "/projects", icon: FolderOpen, label: "Projects", sub: "Media Workspace" },
    { to: "/upload", icon: Upload, label: "Upload", sub: "New shoot" },
    { to: "/import", icon: FileText, label: "Bulk Import", sub: "CSV mapping" },
  ];

  switch (role) {
    case "super_admin":
      return {
        label: "Platform Control",
        items: [
          { to: "/super-admin", icon: Shield, label: "Tenants", sub: "Organizations" },
          ...mediaItems,
        ],
      };
    case "company_admin":
      return {
        label: "Administration",
        items: [
          { to: "/admin", icon: Building2, label: "Overview", sub: "Organization" },
          { to: "/admin/users", icon: Users, label: "Users", sub: "Team Members" },
          { to: "/admin/departments", icon: FolderTree, label: "Departments", sub: "Structure" },
          { to: "/manager", icon: CheckSquare, label: "Approvals", sub: "Requests" },
          ...mediaItems,
        ],
      };
    case "staff":
      return {
        label: "Management",
        items: [
          { to: "/manager", icon: LayoutDashboard, label: "Dashboard", sub: "Overview" },
          ...mediaItems,
        ],
      };

    default: // employee / client
      return {
        label: "My Workspace",
        items: [
          { to: "/employee", icon: Home, label: "Dashboard", sub: "My Overview" },
          { to: "/projects", icon: FolderOpen, label: "Projects", sub: "Review Media" },
          { to: "/employee/requests", icon: FileText, label: "Requests", sub: "Leave & Expenses" },
          { to: "/employee/calendar", icon: Calendar, label: "Calendar", sub: "Events & Schedule" },
        ],
      };
  }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { user, role, signOut } = useAuth();

  const initial = (user?.user_metadata?.display_name || user?.email || "?")
    .charAt(0)
    .toUpperCase();

  const { items, label } = getSidebarNav(role);

  const roleBadge: Record<string, { text: string; color: string }> = {
    super_admin:   { text: "Super Admin",  color: "text-red-400    bg-red-500/10    border-red-500/20"    },
    company_admin: { text: "Admin",        color: "text-amber-400  bg-amber-500/10  border-amber-500/20"  },
    staff:         { text: "Manager",      color: "text-blue-400   bg-blue-500/10   border-blue-500/20"   },
    employee:      { text: "Employee",     color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
  };
  const badge = roleBadge[role ?? "employee"] ?? roleBadge.employee;

  return (
    <div className="flex h-screen w-full bg-background text-foreground overflow-hidden">
      {/* Sidebar */}
      <nav className="w-56 shrink-0 border-r border-border bg-sidebar flex flex-col py-5 gap-1">
        {/* Logo */}
        <div className="px-4 mb-5 flex items-center gap-2.5">
          <div className="size-8 rounded-lg bg-accent flex items-center justify-center shadow-glow-accent shrink-0">
            <Sparkles className="size-3.5 text-accent-foreground" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-foreground">TenantHub</p>
            <p className="text-[9px] uppercase tracking-widest text-muted-foreground">{label}</p>
          </div>
        </div>

        {/* Nav Items */}
        <div className="flex-1 px-2 space-y-0.5">
          {items.map((it) => {
            const active = it.to === "/" ? path === "/" : path === it.to || path.startsWith(it.to + "/");
            return (
              <Link
                key={it.to}
                to={it.to}
                className={[
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all group",
                  active
                    ? "bg-accent text-accent-foreground shadow-glow-accent"
                    : "text-muted-foreground hover:bg-panel hover:text-foreground",
                ].join(" ")}
              >
                <it.icon className="size-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{it.label}</p>
                  {it.sub && (
                    <p className={`text-[9px] uppercase tracking-widest truncate ${active ? "text-accent-foreground/70" : "text-muted-foreground/70"}`}>
                      {it.sub}
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>

        {/* User Profile */}
        <div className="px-3 pt-3 border-t border-border">
          <div className="flex items-center gap-3 p-2 rounded-xl hover:bg-panel transition-colors cursor-pointer group">
            <div className="size-8 rounded-full bg-accent/20 border border-accent/30 flex items-center justify-center text-xs font-bold text-accent shrink-0">
              {initial}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">
                {user?.user_metadata?.display_name || user?.email?.split("@")[0] || "User"}
              </p>
              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-widest border ${badge.color}`}>
                {badge.text}
              </span>
            </div>
            <button
              onClick={() => signOut()}
              title="Sign out"
              className="size-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors opacity-0 group-hover:opacity-100"
            >
              <LogOut className="size-3.5" />
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-hidden flex flex-col">
        {/* Top bar */}
        <div className="h-12 border-b border-border flex items-center justify-between px-6 shrink-0 bg-background/80 backdrop-blur-md">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>TenantHub</span>
            <ChevronDown className="size-3 rotate-[-90deg]" />
            <span className="text-foreground font-medium capitalize">
              {path.split("/").filter(Boolean).pop()?.replace(/-/g, " ") || "Dashboard"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button className="size-8 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:bg-panel hover:text-foreground transition-colors relative">
              <Bell className="size-4" />
              <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-accent" />
            </button>
            <button className="size-8 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:bg-panel hover:text-foreground transition-colors">
              <Settings className="size-4" />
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
