import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import previewBride from "@/assets/preview-bride.jpg";
import coverCoastal from "@/assets/cover-coastal.jpg";
import coverMiller from "@/assets/cover-miller.jpg";
import coverSterling from "@/assets/cover-sterling.jpg";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  ChevronDown,
  FileText,
  Film,
  Flame,
  FolderOpen,
  Heart,
  LayoutDashboard,
  LayoutGrid,
  Layers,
  LogOut,
  Menu,
  Radio,
  Shield,
  Smartphone,
  Sparkles,
  Star,
  Upload,
  User,
  Users,
  X,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SRsaathi — Editorial Photo Selection & Client Delivery Studio" },
      {
        name: "description",
        content:
          "Multi-tenant B2B photo agency platform for raw shoot uploads, client darkroom sorting, custom folders, and shareable final design albums.",
      },
    ],
  }),
  component: LandingPage,
});

type NavItem = {
  to: string;
  label: string;
  sub: string;
  icon: React.ElementType;
};

function getDashboardRoute(role: string | null): { to: string; label: string } {
  switch (role) {
    case "super_admin":
      return { to: "/super-admin", label: "Super Admin" };
    case "company_admin":
      return { to: "/admin", label: "Agency Dashboard" };
    case "staff":
      return { to: "/manager", label: "Manager Dashboard" };
    case "employee":
      return { to: "/employee", label: "My Dashboard" };
    default:
      return { to: "/projects", label: "My Projects" };
  }
}

function getAllNavItems(role: string | null): NavItem[] {
  switch (role) {
    case "super_admin":
      return [
        { to: "/super-admin", label: "Tenants Dashboard", sub: "All agencies", icon: Shield },
        { to: "/admin", label: "Agency Overview", sub: "Active studio", icon: Building2 },
        { to: "/admin/users", label: "Clients & Team", sub: "Manage profiles", icon: Users },
        { to: "/admin/departments", label: "Departments", sub: "Studio groups", icon: Layers },
        { to: "/projects", label: "Projects", sub: "Shoots & sorting", icon: FolderOpen },
        { to: "/albums", label: "Final Albums", sub: "Flipbook & share", icon: BookOpen },
        { to: "/upload", label: "Upload Shoot", sub: "Photos & videos", icon: Upload },
        { to: "/import", label: "Bulk Import", sub: "CSV mapping", icon: FileText },
        { to: "/profile", label: "My Profile", sub: "Account details", icon: User },
      ];
    case "company_admin":
      return [
        { to: "/admin", label: "Agency Dashboard", sub: "Studio overview", icon: Building2 },
        { to: "/admin/users", label: "Clients & Team", sub: "Manage profiles", icon: Users },
        { to: "/admin/departments", label: "Departments", sub: "Studio groups", icon: Layers },
        { to: "/projects", label: "Projects", sub: "Shoots & sorting", icon: FolderOpen },
        { to: "/albums", label: "Final Albums", sub: "Flipbook & share", icon: BookOpen },
        { to: "/upload", label: "Upload Shoot", sub: "Photos & videos", icon: Upload },
        { to: "/import", label: "Bulk Import", sub: "CSV mapping", icon: FileText },
        { to: "/profile", label: "My Profile", sub: "Account details", icon: User },
      ];
    case "staff":
      return [
        { to: "/manager", label: "Manager Dashboard", sub: "Team approvals", icon: LayoutDashboard },
        { to: "/projects", label: "Projects", sub: "Shoots & sorting", icon: FolderOpen },
        { to: "/albums", label: "Final Albums", sub: "Flipbook & share", icon: BookOpen },
        { to: "/upload", label: "Upload Shoot", sub: "Photos & videos", icon: Upload },
        { to: "/import", label: "Bulk Import", sub: "CSV mapping", icon: FileText },
        { to: "/profile", label: "My Profile", sub: "Account details", icon: User },
      ];
    case "employee":
      return [
        { to: "/employee", label: "Employee Dashboard", sub: "Overview", icon: LayoutDashboard },
        { to: "/employee/calendar", label: "Calendar", sub: "Schedule", icon: Layers },
        { to: "/employee/requests", label: "Requests", sub: "Leave & approvals", icon: FileText },
        { to: "/projects", label: "Projects", sub: "Shoots & sorting", icon: FolderOpen },
        { to: "/albums", label: "Final Albums", sub: "Flipbook & share", icon: BookOpen },
        { to: "/profile", label: "My Profile", sub: "Account details", icon: User },
      ];
    default: // client
      return [
        { to: "/projects", label: "My Projects", sub: "Sort shoots", icon: FolderOpen },
        { to: "/albums", label: "Final Albums", sub: "Tap or scroll", icon: BookOpen },
        { to: "/profile", label: "My Profile", sub: "Account details", icon: User },
      ];
  }
}

const ROLE_LABELS: Record<string, { text: string; cls: string }> = {
  super_admin: { text: "Super Admin", cls: "text-red-300 bg-red-500/15 border-red-500/30" },
  company_admin: { text: "Agency Admin", cls: "text-amber-300 bg-amber-500/15 border-amber-500/30" },
  staff: { text: "Manager", cls: "text-blue-300 bg-blue-500/15 border-blue-500/30" },
  employee: { text: "Employee", cls: "text-emerald-300 bg-emerald-500/15 border-emerald-500/30" },
  client: { text: "Client", cls: "text-sky-300 bg-sky-500/15 border-sky-500/30" },
};

function LandingPage() {
  const { user, role, companyId, loading, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);

  const companyQuery = useQuery({
    queryKey: ["landing-company", companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data, error } = await supabase
        .from("companies")
        .select("name")
        .eq("id", companyId)
        .maybeSingle();
      if (error) return null;
      return data;
    },
    enabled: !!user && !!companyId,
  });

  const dashboard = getDashboardRoute(role);
  const navItems = getAllNavItems(role);
  const roleBadge = ROLE_LABELS[role ?? "client"] ?? ROLE_LABELS.client;
  const displayName =
    user?.user_metadata?.display_name || user?.email?.split("@")[0] || "Studio Member";
  const initial = displayName.charAt(0).toUpperCase();

  // Top channel rail: Dashboard, Projects, Albums, Profile (or first 4 concise items)
  const railChannels = user
    ? [
        { to: dashboard.to, label: "Dashboard", code: "01", icon: LayoutDashboard },
        { to: "/projects", label: "Projects", code: "02", icon: FolderOpen },
        { to: "/albums", label: "Albums", code: "03", icon: BookOpen },
        { to: "/profile", label: "Profile", code: "04", icon: User },
      ]
    : [];

  const guestChannels = [
    { href: "#features", label: "Systems", code: "01" },
    { href: "#workflow", label: "Pipeline", code: "02" },
    { href: "#albums", label: "Albums", code: "03" },
    { href: "#about", label: "About Us", code: "04" },
    { href: "#portals", label: "Portals", code: "05" },
  ];

  const guestPortalModules = [
    { to: "/login", label: "Super Admin", sub: "Multi-tenant control", icon: Shield },
    { to: "/login", label: "Agency Overview", sub: "Studio & shoots", icon: Building2 },
    { to: "/login", label: "Clients & Team", sub: "Credentials & links", icon: Users },
    { to: "/login", label: "Darkroom Sort", sub: "Web & Android app", icon: FolderOpen },
    { to: "/login", label: "Final Albums", sub: "Tap & scroll delivery", icon: BookOpen },
    { to: "/login", label: "My Profile", sub: "Account settings", icon: User },
  ];

  return (
    <div id="top" className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Industrial Camera-Deck Navbar — Light Ivory Chassis with Burgundy Telemetry & Magenta Controls */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-xl border-b border-border shadow-[0_8px_30px_-14px_rgba(37,10,25,0.16)]">
        {/* Top Micro-Telemetry Strip (Deep Plum & Gold) */}
        <div className="border-b border-[#4B2639] bg-[#250A19]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-7 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.18em] text-white/70">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[#F4C66A] font-semibold shrink-0">
                <span className="relative flex size-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#D99A32] opacity-75" />
                  <span className="relative inline-flex rounded-full size-1.5 bg-[#D99A32]" />
                </span>
                SYS // ONLINE
              </span>
              <span className="hidden sm:inline text-white/25">|</span>
              <span className="hidden sm:inline truncate text-white/85">
                {user && companyQuery.data?.name
                  ? `STUDIO: ${companyQuery.data.name}`
                  : "SRSAATHI PHOTOGRAPHY & DARKROOM PLATFORM"}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden md:inline-flex items-center gap-1 text-white/70">
                <Radio className="size-3 text-[#C2185B]" />
                WEB + ANDROID SYNC
              </span>
              <span className="hidden md:inline text-white/25">|</span>
              <span className={user ? "text-[#F4C66A] font-semibold" : "text-white/80"}>
                {user ? `MODE: ${roleBadge.text}` : "MODE: GUEST"}
              </span>
            </div>
          </div>
        </div>

        {/* Main Machined Chassis Rail */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-stretch justify-between gap-2 sm:gap-3 bg-white">
          {/* Bay 1: Brand Housing with updated navbar_logo.svg */}
          <Link
            to="/"
            className="relative flex items-center gap-3 pr-4 sm:pr-5 border-r border-border shrink-0 group"
          >
            <div className="relative px-2 py-1 bg-white border border-border flex items-center justify-center">
              <span className="absolute top-0 left-0 size-1.5 border-t-2 border-l-2 border-brand-primary" />
              <span className="absolute top-0 right-0 size-1.5 border-t-2 border-r-2 border-brand-primary" />
              <span className="absolute bottom-0 left-0 size-1.5 border-b-2 border-l-2 border-brand-primary" />
              <span className="absolute bottom-0 right-0 size-1.5 border-b-2 border-r-2 border-brand-primary" />
              <img src="/navbar_logo.svg" alt="SRsaathi" className="h-9 sm:h-10 w-auto object-contain" />
            </div>
            <div className="hidden xl:block leading-none">
              <span className="inline-block px-1.5 py-0.5 bg-muted border border-border font-mono text-[9px] font-bold text-brand-primary tracking-widest">
                PRO STUDIO
              </span>
              <p className="font-mono text-[9px] tracking-[0.2em] uppercase text-muted-foreground mt-1">
                CAM.OPS // 01
              </p>
            </div>
          </Link>

          {/* Bay 2: Indexed Channel Grid + Command Deck Switch */}
          <div className="hidden lg:flex items-stretch flex-1 min-w-0 justify-center px-2">
            <div className="flex items-stretch border-x border-border divide-x divide-border bg-surface">
              {user
                ? railChannels.map((ch) => (
                    <Link
                      key={ch.to}
                      to={ch.to as any}
                      className="relative px-4 xl:px-5 flex flex-col justify-center gap-0.5 hover:bg-muted/70 transition-colors group"
                    >
                      <span className="font-mono text-[9px] tracking-[0.2em] text-muted-foreground group-hover:text-brand-secondary transition-colors">
                        [{ch.code}]
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-foreground flex items-center gap-1.5">
                        <ch.icon className="size-3.5 text-brand-primary" />
                        {ch.label}
                      </span>
                      <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-brand-secondary scale-x-0 group-hover:scale-x-100 transition-transform origin-left" />
                    </Link>
                  ))
                : guestChannels.map((ch) => (
                    <a
                      key={ch.href}
                      href={ch.href}
                      className="relative px-3.5 xl:px-4 flex flex-col justify-center gap-0.5 hover:bg-muted/70 transition-colors group"
                    >
                      <span className="font-mono text-[9px] tracking-[0.2em] text-muted-foreground group-hover:text-brand-secondary transition-colors">
                        [{ch.code}]
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-foreground">
                        {ch.label}
                      </span>
                      <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-brand-secondary scale-x-0 group-hover:scale-x-100 transition-transform origin-left" />
                    </a>
                  ))}

              {/* Command Deck Switch */}
              <button
                type="button"
                onClick={() => {
                  setDeckOpen((v) => !v);
                  setProfileMenuOpen(false);
                }}
                className={`relative px-4 flex flex-col justify-center gap-0.5 transition-colors group ${
                  deckOpen ? "bg-brand-primary text-white" : "hover:bg-muted/70"
                }`}
              >
                <span className={`font-mono text-[9px] tracking-[0.2em] flex items-center gap-1 ${deckOpen ? "text-[#F4C66A]" : "text-brand-gold"}`}>
                  [DECK]
                </span>
                <span className={`text-[11px] font-bold uppercase tracking-[0.12em] flex items-center gap-1.5 ${deckOpen ? "text-white" : "text-foreground"}`}>
                  <LayoutGrid className={`size-3.5 ${deckOpen ? "text-[#F4C66A]" : "text-brand-gold"}`} />
                  All Modules
                  <ChevronDown
                    className={`size-3 transition-transform ${deckOpen ? "rotate-180" : ""}`}
                  />
                </span>
                {deckOpen && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-brand-gold" />}
              </button>
            </div>
          </div>

          {/* Bay 3: Operator Console & Trigger Switch */}
          <div className="flex items-center gap-2 pl-2 sm:pl-4 border-l border-border shrink-0">
            {loading ? (
              <div className="h-9 w-28 bg-surface border border-border animate-pulse" />
            ) : user ? (
              <>
                <Link
                  to={dashboard.to as any}
                  className="hidden sm:inline-flex items-center gap-1.5 h-10 px-4 bg-gradient-brand text-white font-mono text-[11px] font-bold uppercase tracking-[0.14em] hover:opacity-95 transition shadow-glow-accent"
                >
                  <LayoutDashboard className="size-3.5" />
                  Dashboard
                  <ArrowUpRight className="size-3.5" />
                </Link>

                {/* Operator Unit Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen((v) => !v);
                      setDeckOpen(false);
                    }}
                    className={`h-10 px-2.5 sm:px-3 border flex items-center gap-2.5 transition-colors ${
                      profileMenuOpen
                        ? "border-brand-primary bg-muted"
                        : "border-border bg-surface hover:border-brand-primary/40"
                    }`}
                  >
                    <span className="size-6 bg-brand-primary flex items-center justify-center font-mono text-xs font-bold text-white">
                      {initial}
                    </span>
                    <span className="hidden md:block text-left max-w-[115px] leading-none">
                      <span className="block text-[11px] font-bold text-foreground truncate">
                        {displayName}
                      </span>
                      <span className="block font-mono text-[9px] uppercase tracking-wider text-brand-primary mt-0.5 truncate">
                        {roleBadge.text}
                      </span>
                    </span>
                    <ChevronDown
                      className={`size-3.5 text-muted-foreground transition-transform ${
                        profileMenuOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {profileMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setProfileMenuOpen(false)}
                      />
                      <div className="absolute right-0 mt-2 w-80 border border-border bg-white shadow-elevated z-50">
                        <div className="p-3.5 border-b border-[#4B2639] bg-gradient-dark text-white">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-white/65">
                              OPERATOR CONSOLE
                            </span>
                            <span className="px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider border border-[#D99A32]/40 bg-[#D99A32]/20 text-[#F4C66A]">
                              {roleBadge.text}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <div className="size-9 bg-brand-secondary border border-white/25 flex items-center justify-center font-mono text-sm font-bold text-white shrink-0">
                              {initial}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold text-white truncate">
                                {displayName}
                              </p>
                              <p className="font-mono text-[10px] text-white/70 truncate">
                                {user.email}
                              </p>
                            </div>
                          </div>
                          {companyQuery.data?.name && (
                            <div className="mt-2.5 px-2.5 py-1.5 bg-white/10 border border-white/15 flex items-center gap-2 text-[11px] font-mono text-white/90">
                              <Building2 className="size-3.5 text-[#F4C66A] shrink-0" />
                              <span className="truncate">{companyQuery.data.name}</span>
                            </div>
                          )}
                        </div>

                        <div className="p-1.5 max-h-80 overflow-y-auto divide-y divide-border bg-white">
                          {navItems.map((item, idx) => (
                            <Link
                              key={item.to}
                              to={item.to as any}
                              onClick={() => setProfileMenuOpen(false)}
                              className="flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-surface transition-colors group"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="font-mono text-[9px] text-muted-foreground w-5">
                                  0{idx + 1}
                                </span>
                                <item.icon className="size-3.5 text-brand-primary shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-foreground truncate">
                                    {item.label}
                                  </p>
                                  <p className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground truncate">
                                    {item.sub}
                                  </p>
                                </div>
                              </div>
                              <ArrowUpRight className="size-3.5 text-muted-foreground group-hover:text-brand-secondary shrink-0" />
                            </Link>
                          ))}
                        </div>

                        <div className="p-2 border-t border-border bg-surface">
                          <button
                            type="button"
                            onClick={async () => {
                              setProfileMenuOpen(false);
                              await signOut();
                            }}
                            className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-brand-primary/30 bg-muted font-mono text-[11px] font-bold uppercase tracking-wider text-brand-primary hover:bg-brand-primary hover:text-white transition-colors"
                          >
                            <LogOut className="size-3.5" />
                            Disconnect Session
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="h-10 px-3.5 border border-border bg-surface inline-flex items-center font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-foreground hover:border-brand-primary/50 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/login"
                  className="hidden sm:inline-flex items-center gap-1.5 h-10 px-4 bg-gradient-brand text-white font-mono text-[11px] font-bold uppercase tracking-[0.14em] hover:opacity-95 transition shadow-glow-accent"
                >
                  Enter Studio <ArrowUpRight className="size-3.5" />
                </Link>
              </>
            )}

            {/* Mobile Deck Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden h-10 px-2.5 border border-border bg-surface text-foreground hover:border-brand-primary inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest"
              aria-label="Toggle industrial menu"
            >
              {mobileMenuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
              <span className="hidden xs:inline">MENU</span>
            </button>
          </div>
        </div>

        {/* Expandable Desktop Industrial Command Deck */}
        {deckOpen && (
          <div className="hidden lg:block border-t border-[#4B2639] bg-[#250A19] text-white">
            <div className="max-w-7xl mx-auto px-6 py-5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#F4C66A] font-bold">
                  SYSTEM MODULE MATRIX // {user ? `${navItems.length} ACTIVE ROUTES` : "PORTAL DIRECTORY"}
                </span>
                <button
                  type="button"
                  onClick={() => setDeckOpen(false)}
                  className="font-mono text-[10px] uppercase tracking-widest text-white/70 hover:text-white inline-flex items-center gap-1"
                >
                  CLOSE [ESC] <X className="size-3" />
                </button>
              </div>
              <div className="grid grid-cols-3 xl:grid-cols-5 gap-px bg-[#4B2639] border border-[#4B2639]">
                {(user ? navItems : guestPortalModules).map((item, idx) => (
                  <Link
                    key={item.label + idx}
                    to={item.to as any}
                    onClick={() => setDeckOpen(false)}
                    className="bg-[#160A12] hover:bg-[#361326] p-3.5 flex items-start justify-between gap-2 transition-colors group"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="font-mono text-[9px] text-white/50 group-hover:text-[#F4C66A]">
                          [{String(idx + 1).padStart(2, "0")}]
                        </span>
                        <item.icon className="size-3.5 text-[#C2185B]" />
                      </div>
                      <p className="text-xs font-bold uppercase tracking-wider text-white truncate">
                        {item.label}
                      </p>
                      <p className="font-mono text-[10px] text-white/60 truncate mt-0.5">
                        {item.sub}
                      </p>
                    </div>
                    <ArrowUpRight className="size-3.5 text-white/45 group-hover:text-[#F4C66A] shrink-0 mt-0.5" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Mobile Industrial Nav Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-border bg-surface px-4 py-4 space-y-3">
            {user ? (
              <>
                <div className="flex items-center justify-between p-3 border border-border bg-white">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-foreground truncate">
                      {displayName}
                    </p>
                    <p className="font-mono text-[10px] text-muted-foreground truncate">
                      {user.email}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 font-mono text-[9px] font-bold uppercase border border-brand-primary/30 bg-muted text-brand-primary shrink-0">
                    {roleBadge.text}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-px bg-border border border-border">
                  {navItems.map((item, idx) => (
                    <Link
                      key={item.to}
                      to={item.to as any}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 px-3 py-3 bg-white hover:bg-muted text-xs font-bold uppercase tracking-wider text-foreground"
                    >
                      <span className="font-mono text-[9px] text-muted-foreground">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <item.icon className="size-3.5 text-brand-primary shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-px bg-border border border-border">
                  {guestChannels.map((ch) => (
                    <a
                      key={ch.href}
                      href={ch.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="px-3 py-3 bg-white font-mono text-xs uppercase tracking-wider text-foreground flex items-center gap-2"
                    >
                      <span className="text-[10px] text-brand-secondary">[{ch.code}]</span>
                      {ch.label}
                    </a>
                  ))}
                </div>
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-center gap-2 w-full py-3 bg-gradient-brand text-white font-mono text-xs font-bold uppercase tracking-widest"
                >
                  Enter SRsaathi Studio <ArrowUpRight className="size-4" />
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Hero Section (Light Ivory & White with Darkroom Plum Showcase Card) */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-surface via-white to-white">
        <div className="absolute -top-40 right-0 size-[34rem] rounded-full bg-brand-secondary/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 -left-24 size-80 rounded-full bg-brand-gold/12 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-24 grid lg:grid-cols-[1.05fr_0.95fr] gap-12 items-center relative z-10">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-brand-primary/25 bg-muted text-brand-primary text-[11px] font-semibold uppercase tracking-widest">
              <Sparkles className="size-3.5 text-brand-gold" />
              Wedding &amp; Event Photography Platform
            </div>

            <h1 className="font-serif italic text-5xl sm:text-6xl lg:text-7xl leading-[1.02] text-foreground text-balance">
              Sort thousands of raw frames into final memories.
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground max-w-xl leading-relaxed">
              SRsaathi gives photography agencies a dedicated studio workspace and darkroom gallery
              to manage clients, upload raw shoots, let families sort photos with one tap on web or
              mobile, and share interactive Final Design Albums.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {user ? (
                <>
                  <Link
                    to={dashboard.to as any}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-brand text-white text-sm font-semibold hover:opacity-95 transition shadow-glow-accent"
                  >
                    Go to {dashboard.label}
                    <ArrowRight className="size-4" />
                  </Link>
                  <Link
                    to="/projects"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-border bg-white text-sm font-semibold text-foreground hover:bg-surface transition"
                  >
                    <FolderOpen className="size-4 text-brand-primary" />
                    Browse Projects
                  </Link>
                  <Link
                    to="/profile"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-brand-gold/40 bg-surface text-sm font-semibold text-foreground hover:bg-muted transition"
                  >
                    <User className="size-4 text-brand-gold" />
                    Profile
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-brand text-white text-sm font-semibold hover:opacity-95 transition shadow-glow-accent"
                  >
                    Sign In to Studio
                    <ArrowRight className="size-4" />
                  </Link>
                  <a
                    href="#workflow"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-border bg-white text-sm font-semibold text-foreground hover:bg-surface transition"
                  >
                    See How It Works
                  </a>
                </>
              )}
            </div>

            <div className="grid grid-cols-3 gap-4 pt-6 border-t border-border max-w-lg tabular-nums">
              <div>
                <p className="text-xl font-bold text-brand-primary">6+ Folders</p>
                <p className="text-xs text-muted-foreground mt-0.5">Custom &amp; smart categories</p>
              </div>
              <div>
                <p className="text-xl font-bold text-brand-primary">Move-Only</p>
                <p className="text-xs text-muted-foreground mt-0.5">Clients never lose files</p>
              </div>
              <div>
                <p className="text-xl font-bold text-brand-primary">Web + App</p>
                <p className="text-xs text-muted-foreground mt-0.5">Synced live on Supabase</p>
              </div>
            </div>
          </div>

          {/* Darkroom Plum Preview Card (makes wedding photographs stand out) */}
          <div className="rounded-3xl border border-[#4B2639] bg-[#250A19] p-4 shadow-elevated space-y-4 text-[#FAF7F5]">
            <div className="flex items-center justify-between px-2 pt-1">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-[#C2185B]" />
                <span className="size-2.5 rounded-full bg-[#D99A32]" />
                <span className="size-2.5 rounded-full bg-emerald-400" />
                <span className="ml-2 font-mono text-[11px] text-[#C8B4BF]">
                  IMG_9665.JPG · Unsorted -&gt; Final Select
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-[#D99A32]/20 border border-[#D99A32]/40 text-[10px] font-bold uppercase tracking-wider text-[#F4C66A]">
                Target 350
              </span>
            </div>

            <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#160A12] border border-[#4B2639] relative">
              <img
                src={previewBride}
                alt="SRsaathi wedding selection darkroom preview"
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-[#160A12]/90 backdrop-blur-md border border-[#4B2639] p-2.5 grid grid-cols-3 gap-1.5">
                {[
                  { label: "Final Select", icon: Star, cls: "text-rose-200 border-[#C2185B]/60 bg-[#C2185B]/30" },
                  { label: "Must Edit", icon: Flame, cls: "text-amber-200 border-amber-400/50 bg-amber-500/20" },
                  { label: "Shortlist", icon: Heart, cls: "text-yellow-200 border-yellow-400/50 bg-yellow-500/20" },
                  { label: "Reject", icon: X, cls: "text-red-200 border-red-400/50 bg-red-500/20" },
                  { label: "Reel Clip", icon: Film, cls: "text-sky-200 border-sky-400/50 bg-sky-500/20" },
                  { label: "Album Photo", icon: BookOpen, cls: "text-emerald-200 border-emerald-400/50 bg-emerald-500/20" },
                ].map((btn) => (
                  <div
                    key={btn.label}
                    className={`px-2 py-1.5 rounded-lg border text-[10px] font-bold flex items-center justify-center gap-1 ${btn.cls}`}
                  >
                    <btn.icon className="size-3 shrink-0" />
                    <span className="truncate">{btn.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-widest text-accent">
            Built for Camera Agencies
          </p>
          <h2 className="font-serif italic text-4xl sm:text-5xl text-foreground">
            Every role gets the exact workspace it needs.
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: Building2,
              title: "Multi-Tenant Agencies",
              desc: "Super Admin registers camera studios, tracks plans, and inspects every agency's clients and admins in one view.",
            },
            {
              icon: Users,
              title: "Client Profiles & Direct Links",
              desc: "Create client profiles with target selection counts and share pre-filled studio login links in one click.",
            },
            {
              icon: FolderOpen,
              title: "Move-Only Client Sorting",
              desc: "Clients categorize into Unsorted, Sorted, Final Select, Must Edit, Shortlist, Reel Clip, Album Photo, or custom folders without deleting files.",
            },
            {
              icon: Smartphone,
              title: "Synced Android App",
              desc: "Clients sort directly from their phone using the SRsaathi app backed by the same studio shoots and albums.",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="rounded-2xl border border-border bg-panel p-6 space-y-3 hover:border-accent/40 transition-colors"
            >
              <div className="size-10 rounded-xl bg-accent/15 border border-accent/25 flex items-center justify-center text-accent">
                <f.icon className="size-5" />
              </div>
              <h3 className="text-base font-bold text-foreground">{f.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="border-y border-border bg-panel/45">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-10">
          <div className="max-w-2xl space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-widest text-gold">Workflow</p>
            <h2 className="font-serif italic text-4xl text-foreground">
              From raw SD card dump to approved album.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                step: "01",
                title: "Create Event & Upload Shoot",
                body: "Agency admin creates a shoot with client login credentials, target photo count, and uploads thousands of raw photos or videos.",
              },
              {
                step: "02",
                title: "Client Sorts on Web or Mobile",
                body: "Clients filter Unsorted or Sorted frames from the left folder rail and tap one of the 6 category tiles or custom event folders.",
              },
              {
                step: "03",
                title: "Export ZIP & Share Final Album",
                body: "Studio exports sorted folders cleanly for editing and publishes a Tap Flipbook or Scroll Lookbook link for the family.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-border bg-panel p-6 space-y-3"
              >
                <span className="font-mono text-xs font-bold text-accent">{item.step}</span>
                <h3 className="text-lg font-bold text-foreground">{item.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final Albums Spotlight */}
      <section id="albums" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-widest text-accent">
              Final Design Albums
            </p>
            <h2 className="font-serif italic text-4xl text-foreground">
              Tap Flipbook &amp; Scroll Lookbook delivery.
            </h2>
          </div>
          <Link
            to={user ? "/albums" : "/login"}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-panel text-xs font-semibold hover:border-accent/50 transition"
          >
            <BookOpen className="size-4 text-accent" />
            {user ? "Open Final Albums" : "Sign In to View Albums"}
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {[
            { img: coverCoastal, title: "Coastal Vows", tag: "Tap Flipbook" },
            { img: coverMiller, title: "The Miller Reception", tag: "Scroll Lookbook" },
            { img: coverSterling, title: "Sterling Wedding", tag: "Client Share Link" },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-2xl border border-border bg-panel overflow-hidden group"
            >
              <div className="aspect-[16/10] overflow-hidden bg-stage">
                <img
                  src={card.img}
                  alt={card.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
              <div className="p-4 flex items-center justify-between">
                <h3 className="font-serif italic text-xl text-foreground">{card.title}</h3>
                <span className="px-2.5 py-1 rounded-full bg-background border border-border text-[10px] font-semibold text-muted-foreground">
                  {card.tag}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* About Us */}
      <section id="about" className="border-t border-border bg-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20 grid lg:grid-cols-[1.15fr_0.85fr] gap-10 items-start">
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-brand-primary">
              <span className="size-1.5 bg-brand-gold" />
              ABOUT US // SRSAATHI STUDIO INFRASTRUCTURE
            </div>
            <h2 className="font-serif italic text-4xl sm:text-5xl text-foreground leading-tight">
              Built for wedding &amp; event photography studios tired of chaotic drives.
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-2xl">
              SRsaathi ("Your Studio Companion") was engineered specifically for photography
              agencies, post-production teams, and their clients. Instead of sending raw folders
              over messy links or losing track of WhatsApp screenshots and file numbers, SRsaathi
              gives every camera agency an isolated multi-tenant workspace where thousands of raw
              images and reels stay structured from shoot day to final album print.
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
              With move-only client sorting across web and the synced Android app, families pick
              their Final Select, Must Edit, Shortlist, Reel Clip, and Album Photo frames in minutes
              without ever deleting an original file—while studio editors export organized ZIP
              folders and publish interactive Final Design Albums in a single click.
            </p>
          </div>

          <div className="border border-border bg-white divide-y divide-border shadow-sm">
            <div className="p-4 flex items-center justify-between bg-[#250A19] text-white">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/75">
                STUDIO SPECIFICATION
              </span>
              <span className="font-mono text-[10px] font-bold text-[#F4C66A]">SRSAATHI // CORE</span>
            </div>
            {[
              {
                k: "WHO IT IS FOR",
                v: "Wedding Studios, Camera Agencies, Editors & Event Clients",
              },
              {
                k: "CORE MISSION",
                v: "Replace manual drive sorting with 1-tap darkroom selection & album delivery",
              },
              {
                k: "SAFETY MODEL",
                v: "Move-only client sorting — full delete & archive control stays with Agency Admin",
              },
              {
                k: "PLATFORMS",
                v: "Web Studio (Super Admin, Agency, Client) + Native Android Client App",
              },
            ].map((row) => (
              <div key={row.k} className="p-4 space-y-1">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-brand-primary font-bold">
                  {row.k}
                </p>
                <p className="text-xs sm:text-sm text-foreground leading-relaxed">{row.v}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Portals Directory */}
      <section id="portals" className="border-t border-border bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-8">
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-widest text-brand-primary">
              Workspace Directory
            </p>
            <h2 className="font-serif italic text-3xl sm:text-4xl text-foreground">
              All SRsaathi portals in one place.
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(user
              ? navItems
              : [
                  { to: "/login", label: "Super Admin Control", sub: "Manage all studios & tenants", icon: Shield },
                  { to: "/login", label: "Agency Admin Overview", sub: "Events, team & shoots", icon: Building2 },
                  { to: "/login", label: "Clients & Profiles", sub: "Credentials & invite links", icon: Users },
                  { to: "/login", label: "Projects & Darkroom", sub: "Sort raw photos & videos", icon: FolderOpen },
                  { to: "/login", label: "Final Design Albums", sub: "Tap & scroll album links", icon: BookOpen },
                  { to: "/login", label: "My Profile", sub: "Account & organization info", icon: User },
                ]
            ).map((item) => (
              <Link
                key={item.label}
                to={item.to as any}
                className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-border bg-surface hover:border-brand-secondary/50 hover:bg-muted/60 transition-all group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-10 rounded-xl bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center text-brand-primary shrink-0">
                    <item.icon className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground truncate">{item.label}</p>
                    <p className="text-xs text-muted-foreground truncate">{item.sub}</p>
                  </div>
                </div>
                <ArrowRight className="size-4 text-muted-foreground group-hover:text-brand-secondary shrink-0 transition-colors" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Burgundy Studio Footer with updated footer_logo.svg */}
      <footer className="mt-auto border-t border-[#4B2639] bg-gradient-dark text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/75">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-white px-3 py-1.5 shadow-sm">
              <img src="/footer_logo.svg" alt="SRsaathi" className="h-8 w-auto object-contain" />
            </div>
            <span>· Editorial Photo Selection &amp; Client Delivery</span>
          </div>
          <div className="flex items-center gap-5 font-medium">
            <Link to="/" className="hover:text-[#F4C66A] transition-colors">
              Home
            </Link>
            <a href="#about" className="hover:text-[#F4C66A] transition-colors">
              About Us
            </a>
            {user ? (
              <>
                <Link to={dashboard.to as any} className="hover:text-[#F4C66A] transition-colors">
                  Dashboard
                </Link>
                <Link to="/profile" className="hover:text-[#F4C66A] transition-colors">
                  Profile
                </Link>
              </>
            ) : (
              <Link to="/login" className="hover:text-[#F4C66A] transition-colors">
                Sign In
              </Link>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
