import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import {
  ArrowRight,
  BookOpen,
  Building2,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Mail,
  Save,
  Shield,
  Upload,
  User,
  Users,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "My Profile — SRsaathi" },
      { name: "description", content: "Manage your SRsaathi account and workspace shortcuts." },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user, role, companyId, signOut } = useAuth();
  const qc = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ["my-profile", user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("id, email, display_name, role, company_id, timezone, created_at")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const companyQuery = useQuery({
    queryKey: ["profile-company", companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data, error } = await supabase
        .from("companies")
        .select("id, name, company_type, subscription_plan")
        .eq("id", companyId)
        .maybeSingle();
      if (error) return null;
      return data;
    },
    enabled: !!companyId,
  });

  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const p = profileQuery.data;
    if (p) {
      setDisplayName(p.display_name || user?.user_metadata?.display_name || user?.email?.split("@")[0] || "");
      setTimezone(p.timezone || "Asia/Kolkata");
    }
  }, [profileQuery.data, user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    const trimmed = displayName.trim();
    if (!trimmed) {
      toast.error("Display name cannot be empty.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: trimmed, timezone: timezone.trim() || null })
        .eq("id", user.id);
      if (error) throw error;

      await supabase.auth.updateUser({ data: { display_name: trimmed } });
      await qc.invalidateQueries({ queryKey: ["my-profile", user.id] });
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const dashboardTo =
    role === "super_admin"
      ? "/super-admin"
      : role === "company_admin"
        ? "/admin"
        : role === "staff"
          ? "/manager"
          : role === "employee"
            ? "/employee"
            : "/projects";

  const initial = (displayName || user?.email || "?").charAt(0).toUpperCase();

  const shortcuts = [
    { to: dashboardTo, label: "Dashboard", sub: "Main workspace", icon: LayoutDashboard },
    { to: "/projects", label: "Projects", sub: "Shoots & sorting", icon: FolderOpen },
    { to: "/albums", label: "Final Albums", sub: "Flipbook & share", icon: BookOpen },
    ...(role === "super_admin" || role === "company_admin"
      ? [
          { to: "/admin/users", label: "Clients & Team", sub: "Profiles & links", icon: Users },
          { to: "/upload", label: "Upload Shoot", sub: "Add photos/videos", icon: Upload },
        ]
      : []),
    ...(role === "super_admin"
      ? [{ to: "/super-admin", label: "Tenants", sub: "All agencies", icon: Shield }]
      : []),
  ];

  return (
    <div className="h-full overflow-y-auto bg-background">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-brand-primary">Account</p>
            <h1 className="font-serif italic text-4xl text-foreground">My Profile</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="px-3.5 py-2 rounded-xl border border-border bg-surface text-xs font-semibold text-foreground hover:bg-muted transition"
            >
              Landing Page
            </Link>
            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition"
            >
              <LogOut className="size-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Identity Card */}
        <div className="rounded-2xl border border-border bg-surface p-6 flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="size-16 rounded-2xl bg-brand-primary border border-brand-primary/30 flex items-center justify-center text-2xl font-bold text-white shrink-0">
            {initial}
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-foreground truncate">
                {displayName || user?.email?.split("@")[0] || "User"}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-muted border border-brand-primary/25 text-[10px] font-bold uppercase tracking-wider text-brand-primary">
                {(role ?? "client").replace("_", " ")}
              </span>
            </div>
            <p className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
              <Mail className="size-3.5" /> {user?.email}
            </p>
            {companyQuery.data && (
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Building2 className="size-3.5 text-accent" />
                <span>{companyQuery.data.name}</span>
                {companyQuery.data.subscription_plan && (
                  <span className="px-1.5 py-0.5 rounded bg-background border border-border text-[10px] font-mono">
                    {companyQuery.data.subscription_plan}
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        {/* Edit Profile Form */}
        <form onSubmit={handleSave} className="rounded-2xl border border-border bg-panel p-6 space-y-4">
          <div className="flex items-center gap-2">
            <User className="size-4 text-accent" />
            <h3 className="text-sm font-bold text-foreground">Profile Details</h3>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Display Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
                className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Timezone</label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                placeholder="Asia/Kolkata"
                className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-brand text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 transition shadow-glow-accent"
            >
              <Save className="size-3.5" />
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>

        {/* Quick Workspace Links */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Your Available Pages
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {shortcuts.map((item) => (
              <Link
                key={item.to + item.label}
                to={item.to as any}
                className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-border bg-panel hover:border-accent/50 transition group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-9 rounded-xl bg-accent/10 border border-accent/25 flex items-center justify-center text-accent shrink-0">
                    <item.icon className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{item.label}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{item.sub}</p>
                  </div>
                </div>
                <ArrowRight className="size-3.5 text-muted-foreground group-hover:text-accent shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
